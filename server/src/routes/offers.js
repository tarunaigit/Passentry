import { Router } from "express";
import mongoose from "mongoose";
import { Offer } from "../models/Offer.js";
import { Order } from "../models/Order.js";
import { Event } from "../models/Event.js";
import { requireAuth, requireRole, optionalAuth } from "../middleware/auth.js";
import { asyncHandler, validId } from "../middleware/http.js";
import {
  discountFor,
  earlyBirdCutoffForEvent,
  earlyBirdMaxExpiry,
  offerState,
  problem,
} from "../services/offers.js";

export const adminOffers = Router();
adminOffers.use(requireAuth, requireRole("admin"));
adminOffers.param("id", validId);

export const listOffers = [
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (req.user?.role === "staff") return res.sendStatus(403);
    const rows = await Offer.find({ active: true, archived: { $ne: true } })
      .sort({ expiresAt: 1 })
      .populate({
        path: "eventIds",
        match: { status: { $nin: ["Draft", "Cancelled"] } },
        select:
          "demoCycleId title price status capacity bookedCount startsAt endsAt registrationDeadline createdAt venue posterUrl category",
      });
    const now = Date.now();
    const offers = rows
      .flatMap((row) => {
        const base = { ...row.toObject(), eventIds: row.eventIds };
        if (!row.demoWindow) return [base];
        const demo = (e) => e.demoCycleId === row.demoWindow.cycleId;
        return [
          { ...base, eventIds: row.eventIds.filter((e) => !demo(e)) },
          {
            ...base,
            ...row.demoWindow.toObject(),
            eventIds: row.eventIds.filter(demo),
          },
        ];
      })
      .filter((o) => o.eventIds.length)
      .map((o) => {
        // Cap Early Bird expiry to the earliest 50% registration-period mark across its events.
        let effectiveExpiresAt = new Date(o.expiresAt);
        let visibleEvents = o.eventIds;
        if (o.kind === "early") {
          visibleEvents = o.eventIds.filter((ev) => {
            const cap = earlyBirdCutoffForEvent(ev, o.startsAt);
            return (
              !Number.isFinite(cap) ||
              Math.min(effectiveExpiresAt.getTime(), cap) > now
            );
          });
          const maxCap = earlyBirdMaxExpiry(visibleEvents, o.startsAt);
          if (maxCap && maxCap < effectiveExpiresAt)
            effectiveExpiresAt = maxCap;
        }
        const events = visibleEvents.map((ev) => ({
          ...ev.toJSON(),
          prices: o.tiers.map((t) => {
            const price = Math.round(ev.price * 100);
            const savings = discountFor(o, price, t.from).savingsPaise;
            return {
              quantity: t.from,
              unitPaise: price,
              perStudentPaise: Math.round((price * t.from - savings) / t.from),
            };
          }),
        }));
        const shaped = { ...o, expiresAt: effectiveExpiresAt };
        return {
          ...shaped,
          demoWindow: undefined,
          eventIds: undefined,
          events,
          state: offerState(shaped, now),
          remaining: o.ticketLimit
            ? Math.max(0, o.ticketLimit - o.redeemed - o.reservations)
            : null,
          redeemed: undefined,
          reservations: undefined,
        };
      })
      .filter((o) => o.events.length && o.state === "Active");
    res.json({ offers });
  }),
];

async function findDuplicateConflicts(offers) {
  const buckets = new Map();
  for (const o of offers) {
    if (o.archived) continue;
    for (const eid of o.eventIds || []) {
      const key = `${o.kind}:${String(eid)}`;
      if (!buckets.has(key))
        buckets.set(key, { kind: o.kind, eventId: String(eid), offers: [] });
      buckets.get(key).offers.push({
        _id: o._id,
        title: o.title,
        state: offerState(o),
        active: Boolean(o.active),
        redeemed: o.redeemed || 0,
        reservations: o.reservations || 0,
        expiresAt: o.expiresAt,
        ticketLimit: o.ticketLimit || null,
        eventCount: (o.eventIds || []).length,
      });
    }
  }
  const dupes = [...buckets.values()].filter((b) => b.offers.length > 1);
  if (!dupes.length) return [];
  const evIds = [...new Set(dupes.map((d) => d.eventId))];
  const evDocs = await Event.find({ _id: { $in: evIds } })
    .select("title")
    .lean();
  const titles = new Map(evDocs.map((e) => [String(e._id), e.title]));
  return dupes.map((d) => ({
    ...d,
    eventTitle: titles.get(d.eventId) || "Event",
  }));
}

adminOffers.get(
  "/",
  asyncHandler(async (_req, res) => {
    const [offers, usage, allEvents] = await Promise.all([
      Offer.find({ archived: { $ne: true } }).sort({ createdAt: -1 }),
      Order.aggregate([
        {
          $match: {
            status: "paid",
            demoSnapshot: { $exists: false },
            "pricing.discount.offerId": { $exists: true },
          },
        },
        {
          $group: {
            _id: "$pricing.discount.offerId",
            bookings: { $sum: 1 },
            tickets: { $sum: "$pricing.quantity" },
            savings: { $sum: "$pricing.savingsPaise" },
            revenue: { $sum: "$pricing.totalPaise" },
          },
        },
      ]),
      Event.find()
        .select("_id startsAt endsAt registrationDeadline createdAt")
        .lean(),
    ]);
    const eventMap = new Map(allEvents.map((e) => [String(e._id), e]));
    const stats = new Map(usage.map((row) => [String(row._id), row]));
    const conflicts = await findDuplicateConflicts(offers);
    res.json({
      offers: offers.map((o) => {
        const obj = o.toObject();
        let maxEarlyExpiry = null;
        if (obj.kind === "early") {
          const attached = (obj.eventIds || [])
            .map((id) => eventMap.get(String(id)))
            .filter(Boolean);
          maxEarlyExpiry = earlyBirdMaxExpiry(attached, obj.startsAt);
        }
        return {
          ...obj,
          maxEarlyExpiry,
          state: offerState(o),
          usage: stats.get(String(o._id)),
        };
      }),
      conflicts,
    });
  }),
);

adminOffers.post(
  "/resolve-duplicates",
  asyncHandler(async (req, res) => {
    const { eventId, kind, keepOfferId } = req.body || {};
    if (
      !mongoose.isObjectIdOrHexString(eventId) ||
      !mongoose.isObjectIdOrHexString(keepOfferId) ||
      !["early", "group"].includes(kind)
    ) {
      throw problem(
        "Choose a valid conflicting event, offer type, and offer to keep.",
        400,
      );
    }
    const evObjectId = new mongoose.Types.ObjectId(eventId);
    const keepObjectId = new mongoose.Types.ObjectId(keepOfferId);
    let resolved = 0;

    await mongoose.connection.transaction(async (session) => {
      await Event.updateOne(
        { _id: evObjectId },
        { $inc: { __v: 1 } },
        { session, timestamps: false },
      );
      const keeper = await Offer.findOne({
        _id: keepObjectId,
        kind,
        archived: { $ne: true },
        eventIds: evObjectId,
      }).session(session);
      if (!keeper) {
        throw problem("The selected offer must exist for this event.", 409);
      }
      const others = await Offer.find({
        _id: { $ne: keepObjectId },
        kind,
        archived: { $ne: true },
        eventIds: evObjectId,
      }).session(session);

      for (const other of others) {
        if ((other.eventIds || []).length > 1) {
          // Multi-event shared offer: detach only this conflicting event, keeping remaining events & history intact.
          other.eventIds = other.eventIds.filter(
            (id) => !id.equals(evObjectId),
          );
        } else {
          // Single-event redundant offer: archive cleanly without deleting historical records.
          other.active = false;
          other.archived = true;
          other.archivedAt = new Date();
        }
        await other.save({ session });
        resolved++;
      }
    });

    res.json({ resolved });
  }),
);

function isLiveOffer(offer, now = Date.now()) {
  if (!offer.active) return false;
  if (now >= new Date(offer.expiresAt).getTime()) return false;
  if (
    offer.ticketLimit &&
    (offer.redeemed || 0) + (offer.reservations || 0) >= offer.ticketLimit
  )
    return false;
  return true;
}

function normalizePayload(body, existing = null) {
  const kind = body?.kind;
  if (kind !== "early" && kind !== "group")
    throw problem("Choose either Early Bird or Group Squad.", 400);
  if (existing && existing.kind !== kind)
    throw problem("Keep the original offer type when editing.", 409);

  const title = String(body.title || "").trim();
  if (title.length < 3 || title.length > 100)
    throw problem("Offer title must be between 3 and 100 characters.", 400);

  const rawIds = Array.isArray(body.eventIds)
    ? [...new Set(body.eventIds.map(String))]
    : [];
  if (
    !rawIds.length ||
    rawIds.some((id) => !mongoose.isObjectIdOrHexString(id))
  ) {
    throw problem("Select at least one valid paid event.", 400);
  }

  const startsAt = new Date(body.startsAt);
  const expiresAt = new Date(body.expiresAt);
  if (
    !Number.isFinite(startsAt.getTime()) ||
    !Number.isFinite(expiresAt.getTime()) ||
    expiresAt <= startsAt
  ) {
    throw problem("The offer must end after it starts.", 400);
  }

  const ticketLimit =
    body.ticketLimit === null ||
    body.ticketLimit === undefined ||
    body.ticketLimit === ""
      ? null
      : Number(body.ticketLimit);
  if (
    ticketLimit !== null &&
    (!Number.isInteger(ticketLimit) || ticketLimit < 1)
  ) {
    throw problem("Ticket limit must be a whole number of at least 1.", 400);
  }
  if (kind === "group" && ticketLimit !== null) {
    throw problem("Group Squad offers do not use a ticket limit.", 400);
  }

  const capPaise =
    body.capPaise === null ||
    body.capPaise === undefined ||
    body.capPaise === ""
      ? null
      : Math.round(Number(body.capPaise));
  if (capPaise !== null && (!Number.isFinite(capPaise) || capPaise < 1)) {
    throw problem("Max savings cap must be greater than ₹0.", 400);
  }

  const rawTier = Array.isArray(body.tiers) ? body.tiers[0] : null;
  if (!rawTier || !["percent", "fixed"].includes(rawTier.mode)) {
    throw problem(
      "Choose a valid discount type (percent or fixed amount).",
      400,
    );
  }
  const value = Number(rawTier.value);
  if (rawTier.mode === "percent") {
    if (!Number.isFinite(value) || value < 1 || value > 100) {
      throw problem("Discount percentage must be between 1% and 100%.", 400);
    }
  } else if (!Number.isFinite(value) || value < 1 || value > 5_000_000) {
    throw problem(
      "Fixed discount must be greater than ₹0 and within ₹50,000.",
      400,
    );
  }

  const active = body.active !== undefined ? Boolean(body.active) : true;
  const now = Date.now();
  const used = existing
    ? (existing.redeemed || 0) + (existing.reservations || 0)
    : 0;
  const demoUsed = existing?.demoWindow
    ? (existing.demoWindow.redeemed || 0) +
      (existing.demoWindow.reservations || 0)
    : 0;

  if (ticketLimit !== null && (ticketLimit < used || ticketLimit < demoUsed)) {
    throw problem(
      `Ticket limit cannot be lower than already used or held passes (${Math.max(used, demoUsed)}).`,
      409,
    );
  }
  if (active && expiresAt.getTime() <= now) {
    throw problem(
      "Choose a future end date and time to reactivate this offer.",
      409,
    );
  }
  if (
    active &&
    ticketLimit !== null &&
    (used >= ticketLimit || demoUsed >= ticketLimit)
  ) {
    throw problem(
      "Increase the ticket limit before enabling this exhausted offer.",
      409,
    );
  }

  const minSize = kind === "group" ? 3 : undefined;
  const maxSize =
    kind === "group"
      ? Math.max(3, Math.min(100, Number(body.maxSize) || 10))
      : undefined;

  return {
    kind,
    title,
    description: body.description
      ? String(body.description).trim().slice(0, 1000)
      : "",
    eventIds: rawIds.map((id) => new mongoose.Types.ObjectId(id)),
    startsAt,
    expiresAt,
    active,
    capPaise,
    ticketLimit,
    ...(kind === "group" ? { minSize, maxSize } : {}),
    tiers: [{ from: kind === "group" ? 3 : 1, mode: rawTier.mode, value }],
  };
}

async function validateEvents(
  eventIds,
  { existingIds = [], kind, session } = {},
) {
  const prevSet = new Set(existingIds.map(String));
  const now = Date.now();
  const events = await Event.find({ _id: { $in: eventIds } })
    .select(
      "_id title price capacity status archived startsAt endsAt registrationDeadline createdAt",
    )
    .session(session ?? null)
    .lean();
  if (events.length !== eventIds.length) {
    throw problem("Choose distinct events from the event list.", 400);
  }
  for (const ev of events) {
    const isNew = !prevSet.has(String(ev._id));
    if (!isNew) continue;
    if (ev.price <= 0) {
      throw problem(
        `${ev.title} is a free event and cannot be added to a discount offer.`,
        400,
      );
    }
    if (
      ev.archived ||
      ["Cancelled", "Completed", "Draft"].includes(ev.status)
    ) {
      throw problem(`${ev.title} is not open for offers.`, 400);
    }
    if (new Date(ev.endsAt).getTime() <= now) {
      throw problem(
        `${ev.title} has already ended and cannot be added to an offer.`,
        400,
      );
    }
    if (
      ev.registrationDeadline &&
      new Date(ev.registrationDeadline).getTime() <= now
    ) {
      throw problem(
        `Registration for ${ev.title} is closed and cannot be added to an offer.`,
        400,
      );
    }
    if (kind === "early") {
      const cutoff = earlyBirdCutoffForEvent(ev, now);
      if (!Number.isFinite(cutoff) || cutoff <= now) {
        throw problem(
          `The Early Bird window (first 50% of registration) for ${ev.title} has already passed.`,
          400,
        );
      }
    }
  }
  return {
    titles: new Map(events.map((ev) => [String(ev._id), ev.title])),
    events,
  };
}

function assertEarlyBirdHalfway(data, events) {
  if (data.kind !== "early") return;
  const maxExpiry = earlyBirdMaxExpiry(events, data.startsAt);
  if (!maxExpiry) return;
  if (new Date(data.expiresAt).getTime() > maxExpiry.getTime()) {
    const label = maxExpiry.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    throw problem(
      `The Early Bird discount must end by the halfway point of registration (${label} IST).`,
      400,
    );
  }
}

function assertTicketLimitWithinCapacity(data, events) {
  if (data.ticketLimit === null || data.ticketLimit === undefined) return;
  const combinedCapacity = events.reduce(
    (sum, ev) => sum + (Number(ev.capacity) || 0),
    0,
  );
  if (data.ticketLimit > combinedCapacity) {
    throw problem(
      `Ticket limit (${data.ticketLimit}) cannot exceed the combined capacity of the selected events (${combinedCapacity}).`,
      400,
    );
  }
}

async function assertNoDuplicateOffer({
  kind,
  eventIds,
  excludeId,
  titles,
  session,
}) {
  // Serialize concurrent offer writes touching the same events to prevent write-skew duplicates.
  if (session) {
    await Event.updateMany(
      { _id: { $in: eventIds } },
      { $inc: { __v: 1 } },
      { session, timestamps: false },
    );
  }
  const query = {
    kind,
    archived: { $ne: true },
    eventIds: { $in: eventIds },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  };
  const candidates = await Offer.find(query)
    .session(session ?? null)
    .lean();
  const targetSet = new Set(eventIds.map(String));
  const conflicts = new Set();

  for (const other of candidates) {
    for (const eid of other.eventIds || []) {
      const key = String(eid);
      if (targetSet.has(key))
        conflicts.add(titles.get(key) || "Selected event");
    }
  }
  if (conflicts.size) {
    const label = kind === "early" ? "Early Bird" : "Group Squad";
    const list = [...conflicts].slice(0, 3).join(", ");
    const more = conflicts.size > 3 ? ` +${conflicts.size - 3} more` : "";
    throw problem(
      `An ${label} offer already exists for ${list}${more}. Edit or delete the existing offer instead.`,
      409,
    );
  }
}

adminOffers.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = normalizePayload(req.body);
    let offer;
    await mongoose.connection.transaction(async (session) => {
      const { titles, events } = await validateEvents(data.eventIds, {
        kind: data.kind,
        session,
      });
      assertEarlyBirdHalfway(data, events);
      assertTicketLimitWithinCapacity(data, events);
      await assertNoDuplicateOffer({
        kind: data.kind,
        eventIds: data.eventIds,
        titles,
        session,
      });
      [offer] = await Offer.create([data], { session });
    });
    res.status(201).json({ offer });
  }),
);

adminOffers.put(
  "/:id",
  asyncHandler(async (req, res) => {
    let updated;
    await mongoose.connection.transaction(async (session) => {
      const existing = await Offer.findOne({
        _id: req.params.id,
        archived: { $ne: true },
      }).session(session);
      if (!existing) throw problem("Offer not found.", 404);
      const data = normalizePayload(req.body, existing);
      const { titles, events } = await validateEvents(data.eventIds, {
        existingIds: existing.eventIds,
        kind: data.kind,
        session,
      });
      assertEarlyBirdHalfway(data, events);
      assertTicketLimitWithinCapacity(data, events);
      await assertNoDuplicateOffer({
        kind: data.kind,
        eventIds: data.eventIds,
        excludeId: existing._id,
        titles,
        session,
      });
      Object.assign(existing, { capPaise: null, ticketLimit: null, ...data });
      await existing.save({ session });
      updated = existing;
    });
    res.json({ offer: updated });
  }),
);

adminOffers.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const nextActive = Boolean(req.body?.active);
    let updated;
    await mongoose.connection.transaction(async (session) => {
      const existing = await Offer.findOne({
        _id: req.params.id,
        archived: { $ne: true },
      }).session(session);
      if (!existing) throw problem("Offer not found.", 404);
      if (nextActive) {
        const now = Date.now();
        if (now >= new Date(existing.expiresAt).getTime()) {
          throw problem(
            "Choose a future end date and time to reactivate this offer.",
            409,
          );
        }
        const used = (existing.redeemed || 0) + (existing.reservations || 0);
        const demoUsed = existing.demoWindow
          ? (existing.demoWindow.redeemed || 0) +
            (existing.demoWindow.reservations || 0)
          : 0;
        if (
          existing.ticketLimit &&
          (used >= existing.ticketLimit || demoUsed >= existing.ticketLimit)
        ) {
          throw problem(
            "Increase the ticket limit before enabling this exhausted offer.",
            409,
          );
        }
        const { titles, events } = await validateEvents(existing.eventIds, {
          existingIds: existing.eventIds,
          session,
        });
        assertEarlyBirdHalfway(existing, events);
        await assertNoDuplicateOffer({
          kind: existing.kind,
          eventIds: existing.eventIds,
          excludeId: existing._id,
          titles,
          session,
        });
      }
      existing.active = nextActive;
      await existing.save({ session });
      updated = existing;
    });
    res.json({ offer: updated });
  }),
);

adminOffers.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const offer = await Offer.findOne({
      _id: req.params.id,
      archived: { $ne: true },
    }).select("+demoHistory");
    if (!offer) throw problem("Offer not found.", 404);

    const usedInOrders = await Order.exists({
      "pricing.discount.offerId": offer._id,
    });
    const hasHistory =
      Boolean(usedInOrders) ||
      (offer.redeemed || 0) > 0 ||
      (offer.reservations || 0) > 0 ||
      (offer.demoWindow?.redeemed || 0) > 0 ||
      (offer.demoWindow?.reservations || 0) > 0 ||
      (offer.demoHistory?.length || 0) > 0;

    if (hasHistory) {
      // Soft-delete so historical bookings, payments, and discount records remain intact.
      offer.active = false;
      offer.archived = true;
      offer.archivedAt = new Date();
      await offer.save();
      return res.json({ deleted: true, softDeleted: true });
    }

    await Offer.deleteOne({ _id: offer._id });
    return res.json({ deleted: true, softDeleted: false });
  }),
);
