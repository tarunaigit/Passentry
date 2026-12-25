import mongoose from "mongoose";
import { BookingGroup } from "../models/BookingGroup.js";
import { Order } from "../models/Order.js";
import { Offer } from "../models/Offer.js";
import { Ticket } from "../models/Ticket.js";
import { User } from "../models/User.js";
import { generateTicketCode, signQrPayload } from "../utils/crypto.js";
import { createPaymentOrder } from "../utils/razorpay.js";
import { expireOrder, reserveSeat } from "./payments.js";
import {
  problem,
  quote,
  checkParticipants,
  completeDiscount,
} from "./offers.js";

export async function book(
  { eventId, groupId, expectedPaise, demoCycleId },
  userId,
) {
  const result = await mongoose.connection.transaction(async (session) => {
    const group =
      groupId &&
      (await BookingGroup.findOne({
        _id: groupId,
        eventId,
        organizer: userId,
        state: "inviting",
      }).session(session));
    if (
      groupId &&
      (!group ||
        group.members.some((member) => member.response !== "confirmed"))
    ) {
      throw problem("Every invited student must confirm before checkout.");
    }
    const ids = [
      userId,
      ...(group ? group.members.map((member) => member.student) : []),
    ];
    const quantity = ids.length;
    if (
      group &&
      (await User.countDocuments({
        _id: { $in: ids },
        role: "student",
      }).session(session)) !== quantity
    ) {
      throw problem("Check your participant list before continuing.");
    }

    // All checkouts for an event write the same document, including individual bookings.
    const before = await reserveSeat(eventId, session, quantity);
    if (!before || before.demoCycleId !== demoCycleId)
      throw problem("Registration has closed or there are too few seats.");
    await checkParticipants(eventId, ids, session);
    const { pricing, groupEnabled, available } = await quote(
      before,
      quantity,
      session,
    );
    if (!groupEnabled || !available)
      throw problem("This offer or group size is no longer available.");
    if (expectedPaise !== undefined && expectedPaise !== pricing.totalPaise) {
      throw problem(
        "The price has changed. Review the new total and try again.",
      );
    }
    const free = pricing.totalPaise === 0;
    if (!free && pricing.totalPaise < 100)
      throw problem(
        "The discounted total is below ₹1. Contact festival support.",
      );
    if (pricing.discount) {
      await Offer.updateOne(
        { _id: pricing.discount.offerId },
        {
          $inc: {
            [pricing.discount.demoWindow
              ? "demoWindow.reservations"
              : "reservations"]: quantity,
          },
        },
        { session },
      );
    }
    const order = new Order({
      userId,
      eventId,
      demoCycleId,
      groupId,
      pricing,
      amount: pricing.totalPaise / 100,
      status: free ? "paid" : "pending_hold",
      holdExpiresAt: free ? null : new Date(Date.now() + 600000),
    });
    await order.save({ session });
    if (group) {
      group.state = free ? "booked" : "checkout";
      group.orderId = order._id;
      await group.save({ session });
    }
    const tickets = await Ticket.insertMany(
      ids.map((holder) => {
        const ticketCode = generateTicketCode();
        return {
          userId: holder,
          eventId,
          demoCycleId,
          orderId: order._id,
          ticketCode,
          ...(free &&
            signQrPayload({ ticketCode, userId: holder, eventId: before._id })),
          status: free ? "valid" : "pending_hold",
          isFreePass: free,
        };
      }),
      { session },
    );
    if (free) await completeDiscount(order, session);
    before.bookedCount += quantity;
    if (before.bookedCount >= before.capacity) before.status = "Sold out";
    return { order, ticket: tickets[0], reservation: before };
  });
  if (result.order.status === "paid") return result;

  // Gateway I/O belongs outside MongoDB's retriable callback.
  try {
    const gatewayId = await createPaymentOrder(result.order.pricing.totalPaise);
    if (!gatewayId) throw Error("Missing gateway order.");
    result.order = await Order.findOneAndUpdate(
      {
        _id: result.order._id,
        status: "pending_hold",
        holdExpiresAt: { $gt: new Date() },
      },
      { razorpayOrderId: gatewayId },
      { returnDocument: "after" },
    );
    if (!result.order) throw problem("The reservation has ended.");
    return result;
  } catch (error) {
    if (result.order) await expireOrder(result.order._id, true);
    throw error;
  }
}
