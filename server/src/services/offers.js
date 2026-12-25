import { Offer } from "../models/Offer.js";
import { Ticket } from "../models/Ticket.js";

export function problem(message, status = 409) {
  return Object.assign(new Error(message), { status, publicMessage: message });
}

export function offerState(offer, now = Date.now()) {
  if (!offer.active) return "Inactive";
  if (now < offer.startsAt) return "Scheduled";
  if (now >= offer.expiresAt) return "Expired";
  if (
    offer.ticketLimit &&
    offer.redeemed + offer.reservations >= offer.ticketLimit
  )
    return "Exhausted";
  return "Active";
}

/**
 * Computes the 50% halfway cutoff of an event's registration period.
 * Uses registrationOpenedAt (or createdAt / fallbackStart) -> registrationDeadline (or endsAt).
 */
export function earlyBirdCutoffForEvent(event, fallbackStart = Date.now()) {
  const closeMs = new Date(
    event.registrationDeadline || event.endsAt,
  ).getTime();
  const rawOpen =
    event.registrationOpenedAt || event.createdAt || fallbackStart;
  let openMs = new Date(rawOpen).getTime();
  if (!Number.isFinite(openMs) || openMs >= closeMs) {
    openMs = new Date(fallbackStart).getTime();
  }
  if (!Number.isFinite(openMs) || openMs >= closeMs) {
    return closeMs;
  }
  return Math.floor(openMs + (closeMs - openMs) / 2);
}

/** Earliest 50% halfway cutoff across a list of events. */
export function earlyBirdMaxExpiry(events, fallbackStart = Date.now()) {
  const cutoffs = (events || [])
    .map((ev) => earlyBirdCutoffForEvent(ev, fallbackStart))
    .filter((ms) => Number.isFinite(ms));
  if (!cutoffs.length) return null;
  return new Date(Math.min(...cutoffs));
}

export function discountFor(offer, unitPaise, quantity) {
  if (
    offer.kind === "group" &&
    (quantity < offer.minSize || quantity > offer.maxSize)
  )
    return null;
  const tier = offer.tiers.findLast((t) => t.from <= quantity);
  if (!tier) return null;
  const subtotal = quantity * unitPaise;
  const raw =
    tier.mode === "fixed"
      ? tier.value * quantity
      : Math.floor((subtotal * tier.value + 50) / 100);
  return {
    offerId: offer._id,
    demoWindow: offer.usesDemoWindow,
    title: offer.title,
    kind: offer.kind,
    mode: tier.mode,
    value: tier.value,
    from: tier.from,
    capPaise: offer.capPaise,
    expiresAt: offer.expiresAt,
    savingsPaise: Math.min(raw, subtotal, offer.capPaise ?? subtotal),
  };
}

function bestDiscount(active, unitPaise, quantity) {
  let best = null;
  for (const offer of active) {
    if (
      offer.ticketLimit &&
      offer.reservations + offer.redeemed + quantity > offer.ticketLimit
    )
      continue;
    const discount = discountFor(offer, unitPaise, quantity);
    if (discount && discount.savingsPaise > (best?.savingsPaise ?? 0))
      best = discount;
  }
  return best;
}

export async function quote(event, quantity, session) {
  const offers = await Offer.find({
    eventIds: event._id,
    active: true,
    archived: { $ne: true },
  })
    .sort({ _id: 1 })
    .session(session ?? null);
  const now = Date.now();
  const active = offers
    .map((o) => {
      const base =
        o.demoWindow && o.demoWindow.cycleId === event.demoCycleId
          ? {
              ...o.toObject(),
              ...o.demoWindow.toObject(),
              usesDemoWindow: true,
            }
          : o.toObject();
      if (base.kind === "early") {
        const halfway = earlyBirdCutoffForEvent(event, base.startsAt);
        if (Number.isFinite(halfway)) {
          base.expiresAt = new Date(
            Math.min(new Date(base.expiresAt).getTime(), halfway),
          );
        }
      }
      return base;
    })
    .filter((o) => offerState(o, now) === "Active");
  const groups = active.filter((o) => o.kind === "group");
  const groupEnabled =
    quantity === 1 ||
    groups.some((o) => quantity >= o.minSize && quantity <= o.maxSize);
  const unitPaise = Math.round(event.price * 100);
  const subtotalPaise = unitPaise * quantity;
  const best = bestDiscount(active, unitPaise, quantity);
  const savingsPaise = best?.savingsPaise ?? 0;
  const totalPaise = subtotalPaise - savingsPaise;
  const pricing = {
    unitPaise,
    quantity,
    subtotalPaise,
    savingsPaise,
    totalPaise,
    perStudentPaise: Math.round(totalPaise / quantity),
    discount: best,
  };
  const available =
    event.status === "Published" &&
    event.endsAt > now &&
    (!event.registrationDeadline || event.registrationDeadline > now) &&
    event.capacity - event.bookedCount >= quantity;
  let nextTier = null;
  if (!session && available && groups.length) {
    const thresholds = new Set(
      groups.flatMap((o) => o.tiers.map((t) => t.from)),
    );
    for (const n of [...thresholds].sort((a, b) => a - b)) {
      if (n <= quantity || n > event.capacity - event.bookedCount) continue;
      const candidate = bestDiscount(active, unitPaise, n);
      if (
        candidate?.kind === "group" &&
        candidate.from === n &&
        candidate.savingsPaise * quantity > savingsPaise * n
      ) {
        nextTier = candidate;
        break;
      }
    }
  }
  return {
    pricing,
    available,
    groupEnabled,
    nextTier,
    groups: groups.map((o) => ({
      _id: o._id,
      title: o.title,
      minSize: o.minSize,
      maxSize: o.maxSize,
      tiers: o.tiers,
      expiresAt: o.expiresAt,
      capPaise: o.capPaise,
    })),
  };
}

export async function checkParticipants(eventId, ids, session) {
  const duplicate = await Ticket.exists({
    eventId,
    userId: { $in: ids },
    status: { $in: ["valid", "used", "pending_hold"] },
  }).session(session ?? null);
  if (duplicate)
    throw problem(
      "A participant already has a pass or a payment in progress for this event.",
    );
}

export async function completeDiscount(order, session) {
  const { discount, quantity } = order.pricing || {};
  if (!discount) return;
  const prefix = discount.demoWindow ? "demoWindow." : "";
  const result = await Offer.updateOne(
    { _id: discount.offerId, [prefix + "reservations"]: { $gte: quantity } },
    {
      $inc: {
        [prefix + "reservations"]: -quantity,
        [prefix + "redeemed"]: quantity,
      },
    },
    { session },
  );
  if (!result.modifiedCount)
    throw problem("Offer reservation could not be verified.");
}
