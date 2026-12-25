import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { Event } from "../models/Event.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { BookingGroup } from "../models/BookingGroup.js";
import { ScanLog } from "../models/ScanLog.js";
import { Offer } from "../models/Offer.js";
import { earlyBirdMaxExpiry } from "./offers.js";

const eligible = {
  isDemo: true,
  status: { $in: ["Published", "Sold out", "Completed"] },
};
const day = 86400000;
const enabled = () =>
  process.env.DEMO_MODE === "true" &&
  /^rzp_test_[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_ID);
let inFlight;

// Never infer sample ownership from titles, dates or creators.
export async function configureDemo() {
  if (!enabled()) return;
  const ids = (process.env.DEMO_EVENT_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.some((id) => !mongoose.isObjectIdOrHexString(id)))
    throw Error("Invalid DEMO_EVENT_IDS");
  if (ids.length)
    await Event.updateMany(
      { _id: { $in: ids }, isDemo: { $exists: false } },
      { isDemo: true },
      { timestamps: false },
    );
}

async function ensureCycleIndex() {
  // Build the replacement before retiring only the original Passentry index.
  await Order.init();
  const indexes = await Order.collection.indexes();
  const legacy = indexes.find(
    (i) =>
      i.name === "userId_1_eventId_1" &&
      i.unique &&
      JSON.stringify(i.partialFilterExpression?.status?.$in) ===
        '["pending_hold","paid"]',
  );
  if (!legacy) return;
  if (
    !indexes.some(
      (i) => i.name === "userId_1_eventId_1_demoCycleId_1" && i.unique,
    )
  ) {
    throw Error("Missing cycle-aware order index");
  }
  try {
    await Order.collection.dropIndex(legacy.name);
  } catch (error) {
    if (error.codeName !== "IndexNotFound") throw error;
  }
}

async function rollover() {
  const last = await Event.findOne(eligible)
    .sort({ endsAt: -1 })
    .select("endsAt")
    .lean();
  if (!last || last.endsAt > new Date()) return;
  await ensureCycleIndex();
  await mongoose.connection.transaction(async (session) => {
    const events = await Event.find(eligible)
      .sort({ _id: 1 })
      .session(session)
      .lean();
    const now = Date.now();
    if (!events.length || events.some((e) => e.endsAt > now)) return;
    const ids = events.map((e) => e._id);
    const offers = await Offer.find({
      eventIds: { $in: ids },
      archived: { $ne: true },
    })
      .session(session)
      .lean();
    // Release only the demo portion of a previously shared quota. Later cycles
    // use their own window and never consume the manual events' inventory.
    const allocations = await Order.aggregate([
      {
        $match: {
          eventId: { $in: ids },
          demoSnapshot: { $exists: false },
          status: { $in: ["paid", "pending_hold"] },
          bookingStatus: { $ne: "Cancelled" },
          "pricing.discount.offerId": { $exists: true },
        },
      },
      {
        $group: {
          _id: "$pricing.discount.offerId",
          redeemed: {
            $sum: {
              $cond: [{ $eq: ["$status", "paid"] }, "$pricing.quantity", 0],
            },
          },
          reservations: {
            $sum: {
              $cond: [
                { $eq: ["$status", "pending_hold"] },
                "$pricing.quantity",
                0,
              ],
            },
          },
        },
      },
    ]).session(session);
    // Shift by whole days to keep IST times, overnight durations and gaps intact.
    const first = Math.min(
      ...events.map((e) =>
        Math.min(e.startsAt, e.registrationDeadline ?? Infinity),
      ),
      ...offers
        .filter((o) => o.active)
        .map((o) => +(o.demoWindow || o).expiresAt),
    );
    const shift = (Math.floor((now - first) / day) + 2) * day;
    const move = (date) => new Date(+date + shift);
    const demoCycleId = randomUUID();
    for (const event of events) {
      // Every contender writes the same events. Mongo retries write conflicts and
      // the end-time check above makes the losing transaction a no-op.
      await Event.updateOne(
        { _id: event._id },
        {
          $set: {
            startsAt: move(event.startsAt),
            endsAt: move(event.endsAt),
            status: "Published",
            bookedCount: 0,
            demoCycleId,
            ...(event.registrationDeadline && {
              registrationDeadline: move(event.registrationDeadline),
            }),
          },
        },
        { session },
      );
      const filter = { eventId: event._id, demoSnapshot: { $exists: false } };
      const {
        _id,
        title,
        category,
        venue,
        gate,
        startsAt,
        endsAt,
        price,
        posterUrl,
        posterAlt,
        capacity,
        bookedCount,
        status,
      } = event;
      const snapshot = {
        demoCycleId: event.demoCycleId || "initial",
        demoSnapshot: {
          _id,
          title,
          category,
          venue,
          gate,
          startsAt,
          endsAt,
          price,
          posterUrl,
          posterAlt,
          capacity,
          bookedCount,
          status,
        },
      };
      const options = { session, timestamps: false };
      await Order.updateMany(
        { ...filter, status: "pending_hold" },
        { status: "failed", holdExpiresAt: null },
        options,
      );
      await Ticket.updateMany(
        filter,
        [
          {
            $set: {
              demoCycleId: snapshot.demoCycleId,
              demoSnapshot: {
                $mergeObjects: [
                  { $literal: snapshot.demoSnapshot },
                  { ticketStatus: "$status" },
                ],
              },
              status: {
                $cond: [
                  { $in: ["$status", ["used", "valid"]] },
                  "expired",
                  "cancelled",
                ],
              },
            },
          },
        ],
        { ...options, updatePipeline: true },
      );
      await BookingGroup.updateMany(
        { ...filter, state: { $in: ["inviting", "checkout"] } },
        { state: "expired" },
        options,
      );
      for (const model of [Order, BookingGroup, ScanLog]) {
        await model.updateMany(filter, { $set: snapshot }, options);
      }
    }
    const rolling = new Set(ids.map(String));
    for (const offer of offers) {
      const source = offer.demoWindow || offer;
      const newStartsAt = new Date(now);
      let newExpiresAt = move(source.expiresAt);
      if (offer.kind === "early") {
        const shiftedEvents = events
          .filter((e) => offer.eventIds.some((id) => id.equals(e._id)))
          .map((e) => ({
            createdAt: newStartsAt,
            endsAt: move(e.endsAt),
            registrationDeadline: e.registrationDeadline
              ? move(e.registrationDeadline)
              : undefined,
          }));
        const maxEarly = earlyBirdMaxExpiry(shiftedEvents, newStartsAt);
        if (maxEarly && newExpiresAt > maxEarly) newExpiresAt = maxEarly;
      }
      const terms = {
        startsAt: newStartsAt,
        expiresAt: newExpiresAt,
        redeemed: 0,
        reservations: 0,
      };
      // A shared promotion must keep its original dates and quota on manual events.
      const mixed = offer.eventIds.some((id) => !rolling.has(String(id)));
      const update = mixed
        ? { $set: { demoWindow: { ...terms, cycleId: demoCycleId } } }
        : { $set: terms, $unset: { demoWindow: 1 } };
      const used = allocations.find((a) => a._id?.equals(offer._id));
      if (mixed && !offer.demoWindow && used) {
        update.$set.redeemed = Math.max(0, offer.redeemed - used.redeemed);
        update.$set.reservations = Math.max(
          0,
          offer.reservations - used.reservations,
        );
      }
      update.$push = {
        demoHistory: {
          cycleId:
            source.cycleId ||
            events.find((e) => offer.eventIds.some((id) => id.equals(e._id)))
              .demoCycleId ||
            "initial",
          startsAt: source.startsAt,
          expiresAt: source.expiresAt,
          ticketLimit: offer.ticketLimit,
          redeemed:
            mixed && !offer.demoWindow ? used?.redeemed || 0 : source.redeemed,
          reservations:
            mixed && !offer.demoWindow
              ? used?.reservations || 0
              : source.reservations,
        },
      };
      await Offer.updateOne({ _id: offer._id }, update, { session });
    }
  });
}

export async function refreshDemoFestival(req, res, next) {
  if (req.method === "GET" && req.path !== "/health" && enabled()) {
    inFlight ??= rollover().finally(() => {
      inFlight = undefined;
    });
    await inFlight;
  }
  next();
}
