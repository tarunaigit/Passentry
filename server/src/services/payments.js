import { BookingGroup } from "../models/BookingGroup.js";
import { Offer } from "../models/Offer.js";
import { completeDiscount } from "./offers.js";
import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { generateTicketCode, signQrPayload } from "../utils/crypto.js";

export async function releaseReservation(order, session) {
  const quantity = order.pricing?.quantity ?? 1;
  await Ticket.updateMany(
    { orderId: order._id, status: "pending_hold" },
    { status: "cancelled" },
    { session },
  );
  await Event.updateOne(
    { _id: order.eventId },
    [
      {
        $set: {
          bookedCount: { $max: [0, { $subtract: ["$bookedCount", quantity] }] },
          status: {
            $cond: [{ $eq: ["$status", "Sold out"] }, "Published", "$status"],
          },
        },
      },
    ],
    { session, updatePipeline: true },
  );
  if (order.pricing?.discount) {
    await Offer.updateOne(
      { _id: order.pricing.discount.offerId },
      {
        $inc: {
          [order.pricing.discount.demoWindow
            ? "demoWindow.reservations"
            : "reservations"]: -quantity,
        },
      },
      { session },
    );
  }
}

async function releaseHold(order, session) {
  await releaseReservation(order, session);
  if (order.groupId) {
    await BookingGroup.updateOne(
      { _id: order.groupId, orderId: order._id, state: "checkout" },
      { $set: { state: "inviting" }, $unset: { orderId: 1 } },
      { session },
    );
  }
  order.status = "failed";
  order.holdExpiresAt = null;
  await order.save({ session });
}

export async function expireOrder(id, failed = false) {
  await mongoose.connection.transaction(async (session) => {
    const filter = {
      _id: id,
      status: "pending_hold",
      bookingStatus: { $ne: "Cancelled" },
    };
    if (!failed) filter.holdExpiresAt = { $lte: new Date() };
    const order = await Order.findOne(filter).session(session);
    if (order) await releaseHold(order, session);
  });
}

// Return the pre-update event so pricing sees availability before this booking.
export function reserveSeat(eventId, session, quantity = 1) {
  return Event.findOneAndUpdate(
    {
      _id: eventId,
      status: "Published",
      endsAt: { $gt: new Date() },
      $or: [
        { registrationDeadline: null },
        { registrationDeadline: { $gt: new Date() } },
      ],
      $expr: { $lte: [{ $add: ["$bookedCount", quantity] }, "$capacity"] },
    },
    [
      { $set: { bookedCount: { $add: ["$bookedCount", quantity] } } },
      {
        $set: {
          status: {
            $cond: [
              { $gte: ["$bookedCount", "$capacity"] },
              "Sold out",
              "Published",
            ],
          },
        },
      },
    ],
    { session, updatePipeline: true, returnDocument: "before" },
  );
}

export async function settlePayment(payment) {
  if (!payment?.order_id || !payment.id || payment.status !== "captured")
    throw Error("Invalid capture.");
  const outcome = await mongoose.connection.transaction(async (session) => {
    const order = await Order.findOne({
      razorpayOrderId: payment.order_id,
    }).session(session);
    if (
      !order ||
      payment.currency !== "INR" ||
      payment.amount !==
        (order.pricing?.totalPaise ?? Math.round(order.amount * 100))
    ) {
      throw Error("Capture does not match the order.");
    }
    if (order.razorpayPaymentId && order.razorpayPaymentId !== payment.id)
      throw Error("Payment ID conflict.");
    if (["refunded", "refund_failed", "refund_pending"].includes(order.status))
      return { order };
    const event = await Event.findById(order.eventId).session(session);
    const archived =
      order.demoSnapshot || order.demoCycleId !== event?.demoCycleId;
    if (
      archived ||
      event?.status === "Cancelled" ||
      order.bookingStatus === "Cancelled"
    ) {
      // A late capture stays in its original cycle and cannot issue a pass.
      if (!order.razorpayPaymentId) {
        order.set({
          status: "paid_unissued",
          razorpayPaymentId: payment.id,
          holdExpiresAt: null,
        });
        if (!archived) order.bookingStatus = "Cancelled";
        await order.save({ session });
      }
      return { order };
    }
    let ticket = await Ticket.findOne({
      orderId: order._id,
      userId: order.userId,
    }).session(session);
    if (order.status === "paid") return { order, ticket };
    if (order.status === "pending_hold" && order.holdExpiresAt <= new Date())
      await releaseHold(order, session);
    const held = order.status === "pending_hold";
    order.razorpayPaymentId = payment.id;
    order.holdExpiresAt = null;
    if (!held && (order.groupId || order.pricing?.discount)) {
      // Never reinstate a released discount or a group whose consent may have changed.
      order.status = "paid_unissued";
    } else if (held) {
      // A hold reserves the participant and seat but has no scannable QR.
      const passes = await Ticket.find({
        orderId: order._id,
        status: "pending_hold",
      }).session(session);
      if (!ticket || passes.length !== (order.pricing?.quantity ?? 1))
        throw Error("Incomplete ticket reservation.");
      const issued = await Ticket.bulkWrite(
        passes.map((pass) => {
          const signed = signQrPayload(pass);
          if (pass._id.equals(ticket._id)) ticket.set(signed);
          return {
            updateOne: {
              filter: { _id: pass._id, status: "pending_hold" },
              update: { $set: { ...signed, status: "valid" } },
            },
          };
        }),
        { session },
      );
      if (issued.modifiedCount !== passes.length)
        throw Error("Ticket reservation changed.");
      await completeDiscount(order, session);
      if (order.groupId) {
        const updated = await BookingGroup.updateOne(
          { _id: order.groupId, state: "checkout", orderId: order._id },
          { state: "booked" },
          { session },
        );
        if (!updated.modifiedCount) throw Error("Missing group reservation.");
      }
      ticket.status = "valid";
      order.status = "paid";
    } else {
      // Preserve recovery of ordinary single-seat payments after their holds expire.
      const duplicate = await Ticket.exists({
        eventId: order.eventId,
        userId: order.userId,
        status: { $in: ["pending_hold", "valid", "used"] },
      }).session(session);
      if (duplicate || !(await reserveSeat(order.eventId, session))) {
        order.status = "paid_unissued";
      } else {
        if (!ticket) {
          const ticketCode = generateTicketCode();
          ticket = new Ticket({
            demoCycleId: order.demoCycleId,
            orderId: order._id,
            eventId: order.eventId,
            userId: order.userId,
            ticketCode,
          });
        }
        ticket.set(signQrPayload(ticket));
        ticket.status = "valid";
        await ticket.save({ session });
        order.status = "paid";
      }
    }
    await order.save({ session });
    return { order, ticket: order.status === "paid" ? ticket : null };
  });
  return outcome;
}
