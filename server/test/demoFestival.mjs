import assert from "node:assert/strict";
import { Event } from "../src/models/Event.js";
import { Order } from "../src/models/Order.js";
import { Offer } from "../src/models/Offer.js";
import { Ticket } from "../src/models/Ticket.js";
import { BookingGroup } from "../src/models/BookingGroup.js";
import { capture } from "./services.js";
import { computeRazorpaySignature } from "../src/utils/crypto.js";

export async function verifyDemo({
  post,
  get,
  studentToken,
  second,
  third,
  adminToken,
  staff,
}) {
  const day = 86400000,
    now = Date.now();
  const date = (n) => new Date(now + n * day);
  const staffId = (await get("admin/staff", adminToken)).staff[0]._id;
  const base = {
    title: "Rolling festival",
    venue: "Lab",
    description: "Demo",
    category: "Tech",
    capacity: 3,
    price: 100,
    startsAt: date(2),
    endsAt: date(3),
    posterUrl: "/posters/concert.jpg",
    assignedStaff: [staffId],
  };
  const manual = await Event.create(base);
  const paid = await Event.create({ ...base, isDemo: true });
  const free = await Event.create({ ...base, isDemo: true, price: 0 });
  const cancelled = await Event.create({
    ...base,
    isDemo: true,
    status: "Cancelled",
  });
  const eventId = String(paid._id);
  const festival = () => get("events?view=schedule", studentToken);
  const scan = (input) => post("scanner/verify", { eventId, input }, staff);
  const settle = (order, token = studentToken) => {
    const payment = capture(order);
    return post(
      "orders/verify",
      {
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: payment,
        razorpaySignature: computeRazorpaySignature(
          order.razorpayOrderId,
          payment,
        ),
      },
      token,
    );
  };
  const early = {
    title: "Rolling discount",
    eventIds: [eventId],
    active: true,
    kind: "early",
    startsAt: date(-8),
    expiresAt: date(1),
    ticketLimit: 1,
    tiers: [{ from: 1, mode: "percent", value: 20 }],
  };
  const bird = await Offer.create(early);
  const group = await Offer.create({
    ...early,
    kind: "group",
    minSize: 2,
    maxSize: 3,
    ticketLimit: null,
    tiers: [{ from: 2, mode: "percent", value: 25 }],
  });
  const shared = await Offer.create({
    ...early,
    eventIds: [free._id, manual._id],
    redeemed: 1,
  });
  const buy = () => post("orders/create", { eventId });
  const first = (await buy()).order;
  assert.equal(first.amount, 80);
  const issued = await settle(first);
  assert.equal((await scan(issued.ticket.qrPayload)).result, "VALID");
  const invite = () =>
    post(
      "groups",
      { eventId, participants: ["karthik.24ec@example.edu"] },
      second,
    );
  const accepted = (await invite()).groupId;
  await post("groups/" + accepted + "/respond", { accept: true }, third);
  const held = (
    await post("orders/create", { eventId, groupId: accepted }, second)
  ).order;
  const pending = await BookingGroup.create({
    eventId: free._id,
    organizer: first.userId,
    members: [],
  });
  const oldFree = await post("orders/create", { eventId: free._id });
  await Order.collection.createIndex(
    { userId: 1, eventId: 1 },
    {
      unique: true,
      partialFilterExpression: { status: { $in: ["pending_hold", "paid"] } },
    },
  );
  const count = await Event.countDocuments();
  await Event.updateMany(
    { isDemo: true, status: { $ne: "Cancelled" } },
    { startsAt: date(-4), endsAt: date(-3) },
  );
  await Event.updateOne(
    { _id: free._id },
    { startsAt: date(-2), endsAt: date(1) },
  );
  await Event.updateOne({ _id: eventId }, { registrationDeadline: date(-4.5) });
  await Offer.updateMany(
    { _id: { $in: [bird._id, group._id] } },
    { expiresAt: date(-4.25) },
  );
  process.env.DEMO_MODE = "true";
  await festival();
  assert.equal((await Event.findById(eventId)).demoCycleId, undefined);
  await Event.updateOne({ _id: free._id }, { endsAt: date(-1) });
  const key = process.env.RAZORPAY_KEY_ID;
  process.env.RAZORPAY_KEY_ID = "rzp_live_disabled";
  await festival();
  process.env.RAZORPAY_KEY_ID = key;
  process.env.DEMO_MODE = "false";
  await festival();
  assert.equal((await Event.findById(eventId)).demoCycleId, undefined);
  // Vercel production refreshes tagged events without enabling demo seeding.
  process.env.VERCEL_ENV = "production";
  process.env.DEMO_ROLLOVER = "false";
  await festival();
  assert.equal((await Event.findById(eventId)).demoCycleId, undefined);
  delete process.env.DEMO_ROLLOVER;
  const visits = await Promise.all(Array.from({ length: 6 }, festival));
  delete process.env.VERCEL_ENV;
  process.env.DEMO_MODE = "true";
  const current = await Event.findById(eventId);
  assert.ok(
    current.demoCycleId &&
      current.startsAt > Date.now() &&
      current.registrationDeadline > Date.now(),
  );
  assert.ok(
    visits.every(
      (v) =>
        v.events.find((e) => e._id === eventId).demoCycleId ===
        current.demoCycleId,
    ),
  );
  assert.equal(current.endsAt - current.startsAt, day);
  assert.equal(
    (await Event.findById(free._id)).startsAt - current.startsAt,
    2 * day,
  );
  assert.equal(current.bookedCount, 0);
  assert.equal(current.status, "Published");
  assert.equal(await Event.countDocuments(), count);
  assert.deepEqual(
    (await Event.findById(manual._id)).toObject(),
    manual.toObject(),
  );
  assert.deepEqual(
    (await Event.findById(cancelled._id)).toObject(),
    cancelled.toObject(),
  );
  assert.equal((await BookingGroup.findById(accepted)).state, "expired");
  assert.equal((await BookingGroup.findById(pending._id)).state, "expired");
  assert.equal((await Offer.findById(group._id)).reservations, 0);
  assert.equal(
    (await Offer.findById(bird._id).select("+demoHistory")).demoHistory[0]
      .redeemed,
    1,
  );
  assert.equal((await Offer.findById(bird._id)).redeemed, 0);
  assert.equal((await Offer.findById(shared._id)).redeemed, 1);
  assert.equal((await Offer.findById(shared._id)).demoWindow.redeemed, 0);
  await assert.rejects(settle(held, second), /409/);
  assert.equal((await Order.findById(held._id)).status, "paid_unissued");
  const history = (await get("orders/my", studentToken)).orders.find(
    (o) => o._id === first._id,
  );
  assert.equal(history.status, "paid");
  assert.equal(history.razorpayPaymentId, issued.order.razorpayPaymentId);
  assert.equal(history.eventId.startsAt, date(-4).toISOString());
  const past = (await get("tickets/my", studentToken)).tickets.find(
    (t) => t._id === issued.ticket._id,
  );
  assert.equal(past.status, "expired");
  assert.equal(past.demoSnapshot.ticketStatus, "used");
  assert.ok(past.checkedInAt && !past.qrPayload);
  assert.equal(past.eventId.startsAt, history.eventId.startsAt);
  const attendees = "admin/attendees?eventId=" + eventId;
  assert.equal((await get(attendees, adminToken)).pagination.total, 0);
  const archived = await get(attendees + "&demoCycleId=initial", adminToken);
  assert.equal(archived.event.startsAt, history.eventId.startsAt);
  assert.equal(
    archived.attendees.find((a) => a._id === past._id).status,
    "checked_in",
  );
  assert.equal((await Ticket.findById(oldFree.ticket._id)).status, "expired");
  await assert.rejects(
    get("tickets/" + past._id + "/pdf", studentToken),
    /404/,
  );
  assert.equal(
    (await get("scanner/status?eventId=" + eventId, staff)).checkedInCount,
    0,
  );
  assert.equal((await scan(issued.ticket.qrPayload)).title, "EXPIRED PASS");
  const analytics = () => get("admin/analytics?eventId=" + eventId, adminToken);
  assert.equal((await analytics()).kpis.totalRevenue, 0);
  await assert.rejects(
    post("orders/create", { eventId, demoCycleId: "initial" }),
    /409/,
  );
  const fresh = (await buy()).order;
  assert.equal(fresh.amount, 80);
  const ticket = (await settle(fresh)).ticket;
  assert.equal((await scan(ticket.qrPayload)).result, "VALID");
  assert.equal((await analytics()).kpis.totalRevenue, 80);
  assert.equal(
    (await get("scanner/status?eventId=" + eventId, staff)).checkedInCount,
    1,
  );
  const again = (await invite()).groupId;
  await post("groups/" + again + "/respond", { accept: true }, third);
  const squad = (
    await post("orders/create", { eventId, groupId: again }, second)
  ).order;
  assert.equal(squad.amount, 150);
  await settle(squad, second);
  const repeat = (await post("orders/create", { eventId: free._id })).order;
  assert.equal(repeat.status, "paid");
  const previousGroupDate = date(-5);
  await Event.updateMany(
    { isDemo: true, status: { $ne: "Cancelled" } },
    { startsAt: previousGroupDate, endsAt: date(-4) },
  );
  await festival();
  assert.notEqual(
    (await Event.findById(eventId)).demoCycleId,
    current.demoCycleId,
  );
  const receipt = (await get("groups/my", second)).groups.find(
    (g) => g._id === again,
  );
  assert.equal(receipt.event.startsAt, previousGroupDate.toISOString());
  assert.equal(
    (await Ticket.findById(past._id)).demoSnapshot.startsAt.toISOString(),
    history.eventId.startsAt,
  );
  assert.equal((await scan(ticket.qrPayload)).title, "EXPIRED PASS");
  assert.equal((await analytics()).kpis.totalRevenue, 0);
  assert.equal((await Order.findById(first._id)).status, "paid");
  process.env.DEMO_MODE = "false";
  console.log(
    "PASS demo guards, concurrent refresh, history, payment, QR, group and offer rollover",
  );
}
