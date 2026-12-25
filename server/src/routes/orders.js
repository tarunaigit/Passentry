import { asyncHandler, validId } from "../middleware/http.js";
import { book } from "../services/booking.js";
import { quote, problem } from "../services/offers.js";
import { expireOrder, settlePayment } from "../services/payments.js";
import { Router } from "express";
import { Event } from "../models/Event.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { requireAuth, requireRole, optionalAuth } from "../middleware/auth.js";
import { verifyRazorpaySignature } from "../utils/crypto.js";
import { fetchPayment } from "../utils/razorpay.js";

const router = Router();
router.param("id", validId);
router.post(
  "/quote",
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (req.user?.role === "staff") return res.sendStatus(403);
    const event = await Event.findOne({
      _id: req.body.eventId,
      status: { $nin: ["Draft", "Cancelled"] },
    });
    if (!event) throw problem("Event not found.", 404);
    const preview = await quote(event, req.body.quantity);
    // Keep the displayed dates in sync with the event used to price this pass.
    const {
      _id,
      startsAt,
      endsAt,
      registrationDeadline,
      demoCycleId,
      status,
      bookedCount,
      seatsLeft,
    } = event;
    res.json({
      ...preview,
      schedule: {
        _id,
        startsAt,
        endsAt,
        registrationDeadline: registrationDeadline ?? null,
        demoCycleId,
        status,
        bookedCount,
        seatsLeft,
      },
    });
  }),
);

router.use(requireAuth, requireRole("student"));

export async function expireHolds() {
  const condition = { holdExpiresAt: { $lte: new Date(), $ne: null } };
  for await (const order of Order.find({
    status: "pending_hold",
    ...condition,
  }).cursor()) {
    await expireOrder(order._id);
  }
}

function holdResponse(order, event) {
  return {
    mode: "paid_hold",
    order,
    event,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID,
  };
}

router.post(
  "/create",
  asyncHandler(async (req, res) => {
    await expireHolds();
    const booking = { eventId: req.body.eventId, userId: req.user._id };
    const event = await Event.findById(booking.eventId);
    if (!event) return res.status(404).json({ error: "Event not found." });
    if (event.status === "Cancelled")
      throw problem("This event has been cancelled.");
    if (
      req.body.demoCycleId &&
      req.body.demoCycleId !== (event.demoCycleId || "initial")
    )
      throw problem("Festival dates changed. Refresh before booking.");
    const existing = await Ticket.findOne({
      ...booking,
      status: { $in: ["valid", "used"] },
    });
    if (existing)
      return res
        .status(409)
        .json({
          error: "You already have a ticket for this event.",
          ticket: existing,
        });
    const held = await Order.findOne({
      ...booking,
      status: "pending_hold",
      bookingStatus: { $ne: "Cancelled" },
    });
    if (held) {
      if (String(held.groupId || "") !== (req.body.groupId || ""))
        throw problem("Complete your existing checkout in My Passes.");
      if (
        req.body.expectedPaise !== undefined &&
        req.body.expectedPaise !==
          (held.pricing?.totalPaise ?? Math.round(held.amount * 100))
      ) {
        throw problem(
          "You have a different price on hold. Refresh to review the reserved total.",
        );
      }
      if (!held.razorpayOrderId)
        throw problem("Your payment is being prepared. Try again shortly.");
      return res.json(holdResponse(held, event));
    }
    const result = await book(
      { ...req.body, demoCycleId: event.demoCycleId },
      req.user._id,
    );
    if (result.order.status === "paid") {
      return res
        .status(201)
        .json({
          mode: "free_issued",
          order: result.order,
          ticket: result.ticket,
          event: result.reservation,
        });
    }
    res.status(201).json(holdResponse(result.order, result.reservation));
  }),
);

router.post(
  "/:id/release",
  asyncHandler(async (req, res) => {
    const order = await Order.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!order) throw problem("Order not found.", 404);
    await expireOrder(order._id, true);
    res.json({ released: true });
  }),
);

router.post("/verify", async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    const order = await Order.findOne({
      razorpayOrderId,
      userId: req.user._id,
    });
    if (!order) return res.status(404).json({ error: "Order not found." });
    if (
      !verifyRazorpaySignature(
        order.razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      )
    ) {
      return res
        .status(400)
        .json({
          code: "PAYMENT_VERIFICATION_FAILED",
          error: "Payment signature verification failed.",
        });
    }
    const payment = await fetchPayment(razorpayPaymentId);
    if (
      payment.order_id !== order.razorpayOrderId ||
      payment.status !== "captured"
    )
      return res
        .status(409)
        .json({ error: "Payment capture has not been confirmed." });
    const result = await settlePayment(payment);
    if (result.order.demoSnapshot)
      return res
        .status(409)
        .json({ error: "This festival has ended. Check Order History." });
    if (result.order.bookingStatus === "Cancelled") {
      return res
        .status(409)
        .json({
          error: "Event cancelled. See Order History for payment details.",
        });
    }
    if (!result.ticket)
      return res
        .status(409)
        .json({
          error: "Payment received. The organiser will reconcile this order.",
        });
    return res.json({
      verified: true,
      order: result.order,
      ticket: result.ticket,
    });
  } catch {
    return res
      .status(500)
      .json({
        error:
          "Could not verify payment. Please check your tickets before retrying.",
      });
  }
});

router.get(
  "/my",
  asyncHandler(async (req, res) => {
    const orders = await Order.find({ userId: req.user._id })
      .populate("eventId")
      .sort({ createdAt: -1 })
      .lean();
    // Group members see their own cancellation without the organizer's payment identifiers.
    const ids = await Ticket.distinct("orderId", {
      userId: req.user._id,
      status: "cancelled",
    });
    const shared = await Order.find({
      _id: { $in: ids },
      userId: { $ne: req.user._id },
      bookingStatus: "Cancelled",
    })
      .select("eventId status createdAt bookingStatus amount")
      .populate("eventId")
      .lean();
    for (const row of shared) orders.push({ ...row, groupMember: true });
    orders.sort((a, b) => b.createdAt - a.createdAt);
    for (const order of orders)
      if (order.demoSnapshot) order.eventId = order.demoSnapshot;
    res.json({ orders });
  }),
);

export default router;
