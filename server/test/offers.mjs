import { verifyDemo } from "./demoFestival.mjs";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Event } from "../src/models/Event.js";
import { Order } from "../src/models/Order.js";
import { Ticket } from "../src/models/Ticket.js";
import { Offer } from "../src/models/Offer.js";
import { expireHolds } from "../src/routes/orders.js";
import { computeRazorpaySignature } from "../src/utils/crypto.js";
import { BookingGroup } from "../src/models/BookingGroup.js";
import { capture } from "./services.js";

export async function verifyOffers({
  req,
  jsonPost,
  studentToken,
  adminToken,
  staff,
}) {
  const post = async (path, body, token = studentToken) =>
    (await req("/api/" + path, jsonPost(body, token))).json;
  const get = async (path, token) =>
    (await req("/api/" + path, { headers: { Cookie: token } })).json;
  const login = async (email) =>
    (await req("/api/auth/login", jsonPost({ email, password: "Elysium2026" })))
      .cookie;
  const second = await login("aanya.23cs@example.edu");
  const third = await login("karthik.24ec@example.edu");
  const startsAt = new Date(Date.now() - 60000);
  const expiresAt = new Date(Date.now() + 3600000);
  const event = await Event.create({
    title: "Offer test",
    price: 125.55,
    capacity: 3,
    description: "Offer checks",
    category: "Tech",
    startsAt,
    endsAt: expiresAt,
    venue: "Hall",
    posterUrl: "/posters/concert.jpg",
  });
  const eventId = String(event._id);
  const early = {
    kind: "early",
    title: "Early",
    description: "Test",
    eventIds: [eventId],
    active: true,
    startsAt,
    expiresAt: new Date(Date.now() + 900000),
    ticketLimit: 3,
    capPaise: 4000,
    tiers: [{ from: 1, mode: "fixed", value: 1500 }],
  };
  const group = {
    ...early,
    kind: "group",
    title: "Squad",
    ticketLimit: null,
    capPaise: null,
    minSize: 2,
    maxSize: 5,
    tiers: [
      { from: 3, mode: "percent", value: 20 },
      { from: 4, mode: "fixed", value: 3000 },
    ],
  };
  await assert.rejects(post("admin/offers", early), /403/);
  await assert.rejects(get("offers", staff), /403/);
  await assert.rejects(get("admin/offers", staff), /403/);
  await assert.rejects(get("events/" + eventId, staff), /403/);
  await assert.rejects(
    post("orders/quote", { eventId, quantity: 1 }, staff),
    /403/,
  );
  await assert.rejects(
    post(
      "admin/offers",
      { ...group, tiers: [{ from: 4, mode: "percent", value: 101 }] },
      adminToken,
    ),
    /400/,
  );
  await assert.rejects(
    post("admin/offers", { ...group, ticketLimit: 10 }, adminToken),
    /400/,
  );
  await assert.rejects(
    post("admin/offers", { ...early, ticketLimit: 4 }, adminToken),
    /400/,
  );
  await assert.rejects(
    post("admin/offers", { ...early, expiresAt }, adminToken),
    /halfway/,
  );
  const bird = (await post("admin/offers", early, adminToken)).offer;
  const deal = (await post("admin/offers", group, adminToken)).offer;
  assert.equal(deal.ticketLimit ?? null, null);
  await assert.rejects(
    req("/api/admin/offers/" + deal._id, {
      ...jsonPost({ ...group, ticketLimit: 10 }, adminToken),
      method: "PUT",
    }),
    /400/,
  );
  await assert.rejects(
    req("/api/admin/offers/" + bird._id, {
      ...jsonPost({ ...early, ticketLimit: 4 }, adminToken),
      method: "PUT",
    }),
    /400/,
  );
  // Same-type active duplicate must be rejected on create; opposite type is already active on the same event.
  await assert.rejects(
    post("admin/offers", { ...early, title: "Duplicate Early" }, adminToken),
    /409/,
  );
  await assert.rejects(
    post("admin/offers", { ...group, title: "Duplicate Group" }, adminToken),
    /409/,
  );
  // Inactive same-type duplicate must ALSO be rejected on create and update (admin must edit or delete existing).
  await assert.rejects(
    post(
      "admin/offers",
      { ...early, title: "Paused Duplicate Early", active: false },
      adminToken,
    ),
    /409/,
  );
  await assert.rejects(
    post(
      "admin/offers",
      { ...group, title: "Paused Duplicate Group", active: false },
      adminToken,
    ),
    /409/,
  );
  // Deactivating the existing early offer still prevents creating a second early offer for the same event.
  await req("/api/admin/offers/" + bird._id, {
    ...jsonPost({ active: false }, adminToken),
    method: "PATCH",
  });
  await assert.rejects(
    post(
      "admin/offers",
      { ...early, title: "Second Early While Paused" },
      adminToken,
    ),
    /409/,
  );
  // Opposite type (group) remains unaffected while early is paused; restoring early works cleanly.
  await req("/api/admin/offers/" + bird._id, {
    ...jsonPost({ active: true }, adminToken),
    method: "PATCH",
  });
  // Deleting an unused offer frees the event slot so a fresh offer of the same type can be created.
  const tempEv = await Event.create({
    title: "Offer slot test",
    price: 100,
    capacity: 10,
    description: "Slot test",
    category: "Tech",
    startsAt,
    endsAt: expiresAt,
    venue: "Hall",
    posterUrl: "/posters/concert.jpg",
  });
  const tempId = String(tempEv._id);
  const slotOffer = (
    await post(
      "admin/offers",
      { ...early, eventIds: [tempId], title: "Temp Early", active: false },
      adminToken,
    )
  ).offer;
  await assert.rejects(
    post(
      "admin/offers",
      { ...early, eventIds: [tempId], title: "Blocked Early" },
      adminToken,
    ),
    /409/,
  );
  assert.equal(
    (
      await req("/api/admin/offers/" + slotOffer._id, {
        headers: { Cookie: adminToken },
        method: "DELETE",
      })
    ).json.softDeleted,
    false,
  );
  const replacementOffer = (
    await post(
      "admin/offers",
      { ...early, eventIds: [tempId], title: "Replacement Early" },
      adminToken,
    )
  ).offer;
  await req("/api/admin/offers/" + replacementOffer._id, {
    headers: { Cookie: adminToken },
    method: "DELETE",
  });
  await Event.deleteOne({ _id: tempEv._id });
  // Both active offers coexist: single ticket gets early bird; 3-student group gets highest single discount (no stacking).
  assert.equal((await get("offers", studentToken)).offers.length, 2);
  const preview = (quantity) => post("orders/quote", { eventId, quantity });
  assert.equal((await preview(2)).pricing.savingsPaise, 3000);
  assert.equal((await preview(2)).nextTier.from, 3);
  assert.equal((await preview(3)).pricing.savingsPaise, 7533);
  assert.equal((await preview(3)).pricing.discount.kind, "group");
  assert.equal((await preview(4)).available, false);
  await assert.rejects(
    post("groups", {
      eventId,
      participants: ["231CS112", "aanya.23cs@example.edu"],
    }),
    /400/,
  );
  await assert.rejects(
    post("groups/lookup", { identifier: "gate.staff@example.edu" }),
    /400/,
  );
  assert.deepEqual(await post("groups/lookup", { identifier: "231CS112" }), {
    eligible: true,
  });
  const { groupId } = await post("groups", {
    eventId,
    participants: ["231CS112", "karthik.24ec@example.edu"],
  });
  const checkout = () => post("orders/create", { eventId, groupId, amount: 0 });
  await assert.rejects(checkout(), /409/);
  const respond = (token, accept) =>
    post("groups/" + groupId + "/respond", { accept }, token);
  const withdraw = (token) =>
    post("groups/" + groupId + "/respond", { withdraw: true }, token);
  const unread = async (token) =>
    (await get("groups/my?view=unread", token)).groups.map((g) => g._id);
  const inbox = async (token) =>
    (await get("groups/my?view=invitations", token)).groups;
  assert.deepEqual(await inbox(studentToken), []);
  await Event.updateOne({ _id: eventId }, { endsAt: new Date(0) });
  assert.deepEqual(await inbox(second), []);
  await assert.rejects(respond(second, true), /409/);
  await Event.updateOne(
    { _id: eventId },
    { endsAt: expiresAt, status: "Cancelled" },
  );
  assert.deepEqual(await inbox(second), []);
  await Event.updateOne({ _id: eventId }, { status: "Published" });
  assert.deepEqual(await unread(second), [groupId]);
  await post("groups/" + groupId + "/read", {}, second);
  assert.equal((await inbox(second))[0].response, "pending");
  assert.deepEqual(await unread(second), []);
  assert.deepEqual(await unread(third), [groupId]);
  await assert.rejects(withdraw(third), /409/);
  await assert.rejects(respond(studentToken, true), /409/);
  await respond(second, true);
  await respond(third, false);
  assert.deepEqual(await inbox(third), []);
  assert.equal(
    (await get("groups/my", studentToken)).groups[0].members[1].response,
    "declined",
  );
  await assert.rejects(checkout(), /409/);
  await respond(third, true);
  await withdraw(second);
  assert.equal((await get("groups/my", second)).groups[0].response, "pending");
  assert.deepEqual(await unread(second), []);
  await assert.rejects(checkout(), /409/);
  await respond(second, true);
  assert.equal((await get("groups/my", third)).groups[0].members, undefined);
  await assert.rejects(
    post("orders/create", { eventId, groupId, expectedPaise: 0 }),
    /409/,
  );
  const hold = (await checkout()).order;
  assert.equal((await inbox(second))[0].state, "checkout");
  await assert.rejects(withdraw(second), /409/);
  assert.equal(hold.pricing.totalPaise, 30132);
  assert.equal(
    await Ticket.countDocuments({
      orderId: hold._id,
      qrPayload: { $exists: true },
    }),
    0,
  );
  assert.equal((await Offer.findById(deal._id)).reservations, 3);
  await assert.rejects(respond(second, false), /409/);
  await assert.rejects(post("orders/create", { eventId }, third), /409/);
  await Order.updateOne({ _id: hold._id }, { holdExpiresAt: new Date(0) });
  await expireHolds();
  assert.equal((await Event.findById(eventId)).bookedCount, 0);
  assert.equal((await Offer.findById(deal._id)).reservations, 0);
  const late = capture(hold);
  await assert.rejects(
    post("orders/verify", {
      razorpayOrderId: hold.razorpayOrderId,
      razorpayPaymentId: late,
      razorpaySignature: computeRazorpaySignature(hold.razorpayOrderId, late),
    }),
    /409/,
  );
  assert.equal((await Order.findById(hold._id)).status, "paid_unissued");
  assert.equal((await Offer.findById(deal._id)).redeemed, 0);
  assert.equal(
    await Ticket.countDocuments({ orderId: hold._id, status: "valid" }),
    0,
  );
  const { order } = await checkout();
  const payment = capture(order);
  const verify = () =>
    post("orders/verify", {
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: payment,
      razorpaySignature: computeRazorpaySignature(
        order.razorpayOrderId,
        payment,
      ),
    });
  await Promise.all([verify(), verify()]);
  const tickets = await Ticket.find({ orderId: order._id, status: "valid" });
  assert.deepEqual(await inbox(second), []);
  assert.equal(new Set(tickets.map((t) => t.qrPayload)).size, 3);
  const memberPass = (await get("tickets/my", second)).tickets.find(
    (t) => t.eventId._id === eventId,
  );
  assert.equal(memberPass.orderId.razorpayPaymentId, undefined);
  assert.ok(memberPass.qrPayload);
  await assert.rejects(
    get("tickets/" + memberPass._id + "/pdf", studentToken),
    /404/,
  );
  assert.equal(
    (
      await req("/api/tickets/" + memberPass._id + "/pdf", {
        headers: { Cookie: second },
      })
    ).res.headers.get("content-type"),
    "application/pdf",
  );
  assert.equal(
    (
      await post(
        "scanner/verify",
        { eventId, input: memberPass.qrPayload },
        adminToken,
      )
    ).result,
    "VALID",
  );
  assert.equal((await Offer.findById(deal._id)).redeemed, 3);
  assert.equal(
    (await get("admin/offers", adminToken)).offers.find(
      (o) => o._id === deal._id,
    ).usage.revenue,
    30132,
  );
  const archive = async (id) =>
    (
      await req("/api/admin/offers/" + id, {
        method: "DELETE",
        headers: { Cookie: adminToken },
      })
    ).json;
  assert.equal((await archive(deal._id)).softDeleted, true);
  assert.equal((await Offer.findById(deal._id)).redeemed, 3);
  assert.ok(
    !(await get("admin/offers", adminToken)).offers.some(
      (o) => o._id === deal._id,
    ),
  );
  const cancel = async (id) => {
    await Event.updateOne(
      { _id: id },
      { startsAt: new Date(Date.now() + 600000) },
    );
    return post(
      "events/" + id + "/cancel",
      { reason: "Venue closed", confirmed: true },
      adminToken,
    );
  };
  await cancel(eventId);
  await assert.rejects(verify(), /409/);
  assert.equal((await Order.findById(order._id)).status, "paid");
  assert.equal((await Order.findById(order._id)).razorpayPaymentId, payment);
  assert.ok(
    (await get("groups/my", second)).cancellations.some(
      (e) => e._id === eventId,
    ),
  );
  const history = (await get("orders/my", second)).orders.find(
    (o) => o._id === order._id,
  );
  assert.equal(history.bookingStatus, "Cancelled");
  assert.equal(history.razorpayPaymentId, undefined);
  await assert.rejects(
    get("tickets/" + memberPass._id + "/pdf", second),
    /404/,
  );
  assert.equal(
    await Ticket.countDocuments({ orderId: order._id, status: "cancelled" }),
    3,
  );
  const next = await Event.create({
    ...event.toObject(),
    _id: undefined,
    title: "Last offer seat",
  });
  const updated = { ...early, eventIds: [String(next._id)], ticketLimit: 1 };
  await req("/api/admin/offers/" + bird._id, {
    ...jsonPost(updated, adminToken),
    method: "PUT",
  });
  const orders = await Promise.all(
    [second, third].map((token) =>
      post("orders/create", { eventId: next._id }, token),
    ),
  );
  assert.deepEqual(
    orders.map((r) => r.order.amount).sort((a, b) => a - b),
    [110.55, 125.55],
  );
  for (const [i, r] of orders.entries())
    await post("orders/" + r.order._id + "/release", {}, [second, third][i]);
  assert.equal((await Offer.findById(bird._id)).reservations, 0);
  const failed = (await post("orders/create", { eventId: next._id })).order;
  const body = JSON.stringify({
    event: "payment.failed",
    payload: { payment: { entity: { order_id: failed.razorpayOrderId } } },
  });
  const signature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest("hex");
  await req("/api/payments/webhook", {
    method: "POST",
    body,
    headers: { "x-razorpay-signature": signature },
  });
  assert.equal((await Event.findById(next._id)).bookedCount, 0);
  assert.equal((await Offer.findById(bird._id)).reservations, 0);
  const url = "/api/admin/offers/" + bird._id;
  const single = () => post("orders/quote", { eventId: next._id, quantity: 1 });
  await req(url, {
    ...jsonPost({ active: false }, adminToken),
    method: "PATCH",
  });
  assert.equal((await single()).pricing.savingsPaise, 0);
  await assert.rejects(
    req(url, {
      ...jsonPost(
        { ...updated, expiresAt: new Date(Date.now() - 500) },
        adminToken,
      ),
      method: "PUT",
    }),
    /409/,
  );
  await Offer.updateOne(
    { _id: bird._id },
    { active: true, expiresAt: new Date(Date.now() - 500) },
  );
  assert.equal((await single()).pricing.savingsPaise, 0);
  await req(url, { method: "DELETE", headers: { Cookie: adminToken } });
  const full = {
    ...updated,
    tiers: [{ from: 1, mode: "percent", value: 100 }],
  };
  const comp = (await post("admin/offers", full, adminToken)).offer;
  assert.equal((await single()).pricing.savingsPaise, 4000);
  await req("/api/admin/offers/" + comp._id, {
    ...jsonPost({ ...full, capPaise: null }, adminToken),
    method: "PUT",
  });
  const free = await post("orders/create", {
    eventId: next._id,
    expectedPaise: 0,
  });
  assert.ok(
    free.ticket.qrPayload &&
      free.order.amount === 0 &&
      !free.order.razorpayOrderId,
  );
  assert.equal((await Offer.findById(comp._id)).redeemed, 1);
  assert.equal((await single()).pricing.savingsPaise, 0);
  await cancel(next._id);
  assert.equal((await Ticket.findById(free.ticket._id)).status, "cancelled");
  assert.equal((await Order.findById(free.order._id)).status, "paid");
  const create = (title) =>
    Event.create({ ...event.toObject(), _id: undefined, title });
  const empty = await create("Empty event");
  assert.equal((await cancel(empty._id)).event.status, "Cancelled");
  const pending = await create("Group checkout");
  const id = String(pending._id);
  const offer = (
    await post("admin/offers", { ...group, eventIds: [id] }, adminToken)
  ).offer;
  const invite = (token) =>
    post(
      "groups",
      { eventId: id, participants: ["231CS112", "karthik.24ec@example.edu"] },
      token,
    );
  const pendingId = (await invite(studentToken)).groupId;
  await cancel(id);
  assert.equal((await BookingGroup.findById(pendingId)).state, "cancelled");
  await assert.rejects(
    post("groups/" + pendingId + "/respond", { accept: true }, second),
    /409/,
  );
  assert.ok(
    !(await get("offers", second)).offers.some((o) => o._id === offer._id),
  );
  const checkoutEvent = await create("Pending group payment");
  const checkoutId = String(checkoutEvent._id);
  const heldOffer = (
    await post("admin/offers", { ...group, eventIds: [checkoutId] }, adminToken)
  ).offer;
  const staged = await post("groups", {
    eventId: checkoutId,
    participants: ["231CS112", "karthik.24ec@example.edu"],
  });
  for (const token of [second, third])
    await post(
      "groups/" + staged.groupId + "/respond",
      { accept: true },
      token,
    );
  const reserved = (
    await post("orders/create", {
      eventId: checkoutId,
      groupId: staged.groupId,
    })
  ).order;
  assert.equal((await archive(heldOffer._id)).softDeleted, true);
  assert.equal((await Offer.findById(heldOffer._id)).reservations, 3);
  await cancel(checkoutId);
  assert.equal(
    (await BookingGroup.findById(staged.groupId)).state,
    "cancelled",
  );
  assert.equal((await Offer.findById(heldOffer._id)).reservations, 0);
  assert.equal((await Order.findById(reserved._id)).status, "pending_hold");
  const captured = capture(reserved);
  await assert.rejects(
    post("orders/verify", {
      razorpayOrderId: reserved.razorpayOrderId,
      razorpayPaymentId: captured,
      razorpaySignature: computeRazorpaySignature(
        reserved.razorpayOrderId,
        captured,
      ),
    }),
    /409/,
  );
  assert.equal(
    (await Order.findById(reserved._id)).razorpayPaymentId,
    captured,
  );
  assert.equal(
    await Ticket.countDocuments({ eventId: checkoutId, status: "cancelled" }),
    3,
  );
  await verifyDemo({
    post,
    get,
    studentToken,
    second,
    third,
    adminToken,
    staff,
  });
  console.log(
    "PASS offers, group cancellation, member history, free passes and no bookings",
  );
}
