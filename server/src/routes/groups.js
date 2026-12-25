import mongoose from "mongoose";
import { Order } from "../models/Order.js";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { asyncHandler, validId } from "../middleware/http.js";
import { BookingGroup } from "../models/BookingGroup.js";
import { Event } from "../models/Event.js";
import { User } from "../models/User.js";
import { problem, checkParticipants, quote } from "../services/offers.js";

const router = Router();
router.use(requireAuth, requireRole("student"));
router.param("id", validId);

// Only match exact supplied identifiers. A non-unique roll number is ambiguous.
async function resolveStudents(identifiers, organizer) {
  const emails = [],
    rolls = [];
  for (const value of identifiers) {
    if (value.includes("@")) emails.push(value.toLowerCase());
    else rolls.push(value);
  }
  const students = await User.find({
    role: "student",
    $or: [{ email: { $in: emails } }, { rollNumber: { $in: rolls } }],
  })
    .collation({ locale: "en", strength: 2 })
    .select("email rollNumber")
    .lean();
  const seen = new Set([String(organizer)]);
  return identifiers.map((identifier) => {
    const key = identifier.includes("@") ? "email" : "rollNumber";
    const matches = students.filter(
      (s) => s[key]?.toLowerCase() === identifier.toLowerCase(),
    );
    if (matches.length !== 1)
      throw problem(
        "Use a registered college email or a unique student ID.",
        400,
      );
    const student = matches[0]._id;
    if (seen.has(String(student)))
      throw problem("Each student can only be added once.", 400);
    seen.add(String(student));
    return { student, identifier };
  });
}

router.post(
  "/lookup",
  asyncHandler(async (req, res) => {
    await resolveStudents([req.body.identifier], req.user._id);
    res.json({ eligible: true });
  }),
);

router.post(
  "/",
  rateLimit({
    windowMs: 60000,
    limit: 10,
    keyGenerator: (req) => String(req.user._id),
    message: { error: "Please wait before sending more invitations." },
  }),
  asyncHandler(async (req, res) => {
    const { eventId, participants } = req.body;
    const event = await Event.findOne({ _id: eventId, status: "Published" });
    if (!event) throw problem("Registration is closed.");
    if (
      req.body.demoCycleId &&
      req.body.demoCycleId !== (event.demoCycleId || "initial")
    )
      throw problem(
        "Festival dates changed. Refresh before inviting students.",
      );
    const preview = await quote(event, participants.length + 1);
    if (!preview.groupEnabled || !preview.available)
      throw problem("This group size is unavailable.");
    const organizer = req.user._id;
    const members = await resolveStudents(participants, organizer);
    await checkParticipants(eventId, [
      organizer,
      ...members.map((m) => m.student),
    ]);
    // Serialize invitation creation with event cancellation.
    const group = await mongoose.connection.transaction(async (session) => {
      const open = await Event.findOneAndUpdate(
        {
          _id: eventId,
          status: "Published",
          demoCycleId: event.demoCycleId ?? null,
        },
        { $inc: { __v: 1 } },
        { session, timestamps: false },
      );
      if (!open) throw problem("Registration is closed.");
      return new BookingGroup({
        organizer,
        eventId,
        members,
        demoCycleId: event.demoCycleId,
      }).save({ session });
    });
    res.status(201).json({ groupId: group._id });
  }),
);

router.get(
  "/my",
  asyncHandler(async (req, res) => {
    const me = req.user._id;
    const inbox = req.query.view === "invitations";
    const groups = await BookingGroup.find(
      inbox
        ? {
            state: { $in: ["inviting", "checkout"] },
            members: {
              $elemMatch: {
                student: me,
                response: { $in: ["pending", "confirmed"] },
              },
            },
          }
        : req.query.view === "unread"
          ? {
              state: "inviting",
              members: {
                $elemMatch: { student: me, response: "pending", readAt: null },
              },
            }
          : {
              state: { $in: ["inviting", "checkout", "booked"] },
              $or: [{ organizer: me }, { "members.student": me }],
            },
    )
      .sort({ createdAt: -1 })
      .populate("organizer", "name")
      .populate("eventId", "title startsAt endsAt status venue")
      .populate(
        "orderId",
        "status pricing razorpayPaymentId razorpayOrderId createdAt holdExpiresAt",
      );
    // Derive notices from the student's bookings and invitations, including unissued payments.
    const [orders, invitations] = await Promise.all([
      Order.distinct("eventId", { userId: me, bookingStatus: "Cancelled" }),
      BookingGroup.distinct("eventId", {
        state: "cancelled",
        cancelledByEvent: true,
        $or: [
          { organizer: me },
          {
            members: {
              $elemMatch: { student: me, response: { $ne: "declined" } },
            },
          },
        ],
      }),
    ]);
    const cancellations = await Event.find({
      _id: { $in: [...orders, ...invitations] },
      status: "Cancelled",
      cancelledAt: { $exists: true },
    })
      .select("title cancellationReason cancelledAt")
      .sort({ cancelledAt: -1 })
      .lean();
    res.json({
      cancellations,
      groups: groups
        .filter(
          (g) =>
            g.eventId &&
            g.organizer &&
            ((g.state !== "inviting" && !inbox) ||
              (g.eventId.endsAt > new Date() &&
                !["Cancelled", "Completed"].includes(g.eventId.status))),
        )
        .map((g) => {
          const owner = me.equals(g.organizer._id);
          const member = g.members.find((m) => me.equals(m.student));
          return {
            _id: g._id,
            event: g.demoSnapshot || g.eventId,
            owner,
            organizer: g.organizer.name,
            state: g.state,
            quantity: g.members.length + 1,
            order: owner ? g.orderId : undefined,
            members: owner
              ? g.members.map((m) => ({
                  identifier: m.identifier,
                  response: m.response,
                }))
              : undefined,
            unread:
              g.state === "inviting" &&
              member?.response === "pending" &&
              !member.readAt,
            response: member?.response,
          };
        }),
    });
  }),
);

router.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    await BookingGroup.updateOne(
      {
        _id: req.params.id,
        state: "inviting",
        members: {
          $elemMatch: {
            student: req.user._id,
            response: "pending",
            readAt: null,
          },
        },
      },
      { $set: { "members.$.readAt": new Date() } },
    );
    res.sendStatus(204);
  }),
);

router.post(
  "/:id/respond",
  asyncHandler(async (req, res) => {
    const { withdraw, accept } = req.body;
    const invitation = await BookingGroup.findOne({
      _id: req.params.id,
      state: "inviting",
      "members.student": req.user._id,
    }).select("eventId");
    if (
      !invitation ||
      !(await Event.exists({
        _id: invitation.eventId,
        status: "Published",
        endsAt: { $gt: new Date() },
      }))
    ) {
      throw problem("This invitation is no longer available.");
    }
    const member = { student: req.user._id };
    if (withdraw) member.response = "confirmed";
    const group = await BookingGroup.findOneAndUpdate(
      {
        _id: req.params.id,
        state: "inviting",
        members: { $elemMatch: member },
      },
      {
        $set: {
          "members.$.response": withdraw
            ? "pending"
            : accept
              ? "confirmed"
              : "declined",
          "members.$.readAt": new Date(),
        },
      },
      { returnDocument: "after" },
    );
    if (!group)
      throw problem("Invitation unavailable or checkout has already started.");
    res.json({ updated: true });
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const group = await BookingGroup.findOneAndUpdate(
      { _id: req.params.id, organizer: req.user._id, state: "inviting" },
      { state: "cancelled" },
    );
    if (!group)
      throw problem("Only the organizer can cancel an open invitation.");
    res.json({ cancelled: true });
  }),
);
export default router;
