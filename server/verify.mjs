import { capture } from "./test/services.js";
import { computeRazorpaySignature } from "./src/utils/crypto.js";
import { demoBinary } from "./scripts/demo-binary.js";
import crypto from "node:crypto";
import { Order } from "./src/models/Order.js";
import { expireHolds } from "./src/routes/orders.js";
import { fetchPayment } from "./src/utils/razorpay.js";
import assert from "node:assert/strict";
import { connectDatabase, disconnectDatabase } from "./src/config/db.js";
import { loadFixtures } from "./test/fixtures.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const uploads = await mkdtemp(path.join(tmpdir(), "passentry-test-"));
process.env.UPLOAD_DIR = uploads;
const { default: app } = await import("./src/app.js");

const { MongoMemoryReplSet } = await import("mongodb-memory-server");
const mongo = await MongoMemoryReplSet.create({
  replSet: { count: 1 },
  binary: demoBinary,
});
process.env.MONGODB_URI = mongo.getUri("passentry_test");
await connectDatabase();
await loadFixtures();
const { Event } = await import("./src/models/Event.js");
assert.equal(
  await Event.countDocuments({
    status: { $in: ["Published", "Sold out"] },
    endsAt: { $lte: new Date() },
  }),
  2,
);
await Event.updateMany(
  {},
  {
    startsAt: new Date(Date.now() - 60000),
    endsAt: new Date(Date.now() + 3600000),
  },
);

const server = app.listen(0);
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

async function req(path, opts = {}) {
  const res = await fetch(`${base}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.APP_URL,
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${text}`);
  const cookie = res.headers.getSetCookie()?.[0]?.split(";")[0];
  return { res, json, text, cookie };
}

try {
  const health = await req("/api/health");
  console.log("1. Health:", health.json);

  const evRes = await req("/api/events?limit=12");
  console.log(
    "2. Events:",
    evRes.json.events.length,
    "of total",
    evRes.json.pagination.total,
    "featured:",
    evRes.json.featured?.title,
  );

  const loginRes = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "aarav.23cs@example.edu",
      password: "Elysium2026",
    }),
  });
  const studentToken = loginRes.cookie;
  console.log("3. Student login:", loginRes.json.user.email);

  const ticketsRes = await req("/api/tickets/my", {
    headers: { Cookie: studentToken },
  });
  console.log("4. Student tickets:", ticketsRes.json.tickets.length);

  const indie = evRes.json.events.find(
    (e) => e.title === "Indie Acoustic Night",
  );
  const orderRes = await req("/api/orders/create", {
    method: "POST",
    headers: { Cookie: studentToken },
    body: JSON.stringify({ eventId: indie._id }),
  });
  const razorpayOrderId = orderRes.json.order.razorpayOrderId;
  const razorpayPaymentId = capture(orderRes.json.order);
  const razorpaySignature = computeRazorpaySignature(
    razorpayOrderId,
    razorpayPaymentId,
  );
  await Order.updateOne(
    { _id: orderRes.json.order._id },
    { holdExpiresAt: new Date(0) },
  );
  await expireHolds();
  const entity = await fetchPayment(razorpayPaymentId);
  for (const event of ["payment.captured", "order.paid"]) {
    const body = JSON.stringify({ event, payload: { payment: { entity } } });
    await req("/api/payments/webhook", {
      method: "POST",
      body,
      headers: {
        "x-razorpay-signature": crypto
          .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
          .update(body)
          .digest("hex"),
      },
    });
  }
  const restored = await req("/api/tickets/my", {
    headers: { Cookie: studentToken },
  });
  assert.equal(
    restored.json.tickets.filter(
      (t) =>
        String(t.orderId?._id) === orderRes.json.order._id &&
        t.status === "valid",
    ).length,
    1,
  );
  const verifyOrder = await req("/api/orders/verify", {
    method: "POST",
    headers: { Cookie: studentToken },
    body: JSON.stringify({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    }),
  });
  console.log(
    "5. Razorpay HMAC checkout verified -> ticket:",
    verifyOrder.json.ticket.ticketCode,
  );

  const pdfResp = await fetch(
    `${base}/api/tickets/${verifyOrder.json.ticket._id}/pdf`,
    {
      headers: { Cookie: studentToken },
    },
  );
  const pdfBuf = await pdfResp.arrayBuffer();
  console.log(
    "6. Ticket PDF bytes:",
    pdfBuf.byteLength,
    "status:",
    pdfResp.status,
  );

  const adminLogin = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "riya.admin@example.edu",
      password: "Admin2026",
    }),
  });
  const adminToken = adminLogin.cookie;
  const analytics = await req("/api/admin/analytics", {
    headers: { Cookie: adminToken },
  });
  console.log(
    "7. Admin analytics revenue:",
    analytics.json.kpis.totalRevenue,
    "unissued:",
    analytics.json.unissuedOrders.length,
  );

  const csvRes = await req("/api/admin/attendees/export", {
    headers: { Cookie: adminToken },
  });
  console.log("8. CSV export lines:", csvRes.text.trim().split("\n").length);

  const proshow = evRes.json.featured;
  await Event.updateOne(
    { _id: proshow._id },
    {
      startsAt: new Date(Date.now() - 4 * 3600000),
      endsAt: new Date(Date.now() - 3 * 3600000),
    },
  );
  const scanRes = await req("/api/scanner/verify", {
    method: "POST",
    headers: { Cookie: adminToken },
    body: JSON.stringify({
      eventId: proshow._id,
      input: "PE-8493-LM",
      gate: "Gate 2",
    }),
  });
  console.log(
    "9. Scanner verify valid:",
    scanRes.json.result,
    scanRes.json.holderName,
  );

  const scanAgain = await req("/api/scanner/verify", {
    method: "POST",
    headers: { Cookie: adminToken },
    body: JSON.stringify({
      eventId: proshow._id,
      input: "PE-8493-LM",
      gate: "Gate 2",
    }),
  });
  console.log("10. Scanner verify duplicate:", scanAgain.json.result);

  assert.equal(scanRes.json.result, "VALID");
  assert.equal(scanAgain.json.result, "ALREADY_USED");
  assert.equal(pdfResp.status, 200);
  assert.equal(Buffer.from(pdfBuf).subarray(0, 4).toString(), "%PDF");
  const jsonPost = (body, token) => ({
    method: "POST",
    body: JSON.stringify(body),
    headers: token ? { Cookie: token } : {},
  });
  const user = {
    name: "Test Student",
    email: "test.student@example.edu",
    phone: "9876543210",
    department: "CSE",
    password: "Testing2026",
  };
  const registered = await req("/api/auth/register", jsonPost(user));
  assert.equal(registered.res.status, 201);
  assert.equal(registered.json.user.role, "student");
  assert.equal(registered.json.user.passwordHash, undefined);
  assert.equal(
    (await req("/api/auth/me", { headers: { Cookie: registered.cookie } })).json
      .user.email,
    user.email,
  );
  const free = evRes.json.events.find(
    (e) => e.price === 0 && e._id !== proshow._id && e.status === "Published",
  );
  const register = () =>
    req(
      "/api/orders/create",
      jsonPost({ eventId: free._id }, registered.cookie),
    );
  const claims = await Promise.allSettled([register(), register()]);
  assert.equal(claims.filter((c) => c.status === "fulfilled").length, 1);
  const pass = claims.find((c) => c.status === "fulfilled").value.json.ticket;
  const freeAfter = (await req("/api/events/" + free._id)).json.event;
  assert.equal(freeAfter.bookedCount, free.bookedCount + 1);
  const raceEvent = await Event.create({
    ...free,
    _id: undefined,
    title: "Final seat check",
    bookedCount: 0,
    capacity: 1,
    status: "Published",
  });
  const race = await Promise.allSettled(
    [studentToken, registered.cookie].map((cookie) =>
      req("/api/orders/create", jsonPost({ eventId: raceEvent._id }, cookie)),
    ),
  );
  assert.equal(
    race.filter((attempt) => attempt.status === "fulfilled").length,
    1,
  );
  assert.equal((await Event.findById(raceEvent._id)).bookedCount, 1);
  const lateEvent = await Event.create({
    ...free,
    _id: undefined,
    title: "Late capture check",
    price: 99,
    bookedCount: 0,
    capacity: 1,
    status: "Published",
  });
  const lateOrder = (
    await req(
      "/api/orders/create",
      jsonPost({ eventId: lateEvent._id }, registered.cookie),
    )
  ).json.order;
  await Order.updateOne({ _id: lateOrder._id }, { holdExpiresAt: new Date(0) });
  await expireHolds();
  await req(
    "/api/orders/create",
    jsonPost({ eventId: lateEvent._id }, studentToken),
  );
  const latePayment = await fetchPayment(capture(lateOrder));
  const lateBody = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: latePayment } },
  });
  await assert.rejects(
    req("/api/payments/webhook", { method: "POST", body: lateBody }),
    /401/,
  );
  await req("/api/payments/webhook", {
    method: "POST",
    body: lateBody,
    headers: {
      "x-razorpay-signature": crypto
        .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(lateBody)
        .digest("hex"),
    },
  });
  assert.equal((await Order.findById(lateOrder._id)).status, "paid_unissued");
  const expanded = await req("/api/events/" + lateEvent._id, {
    method: "PUT",
    headers: { Cookie: adminToken },
    body: JSON.stringify({ capacity: 2 }),
  });
  assert.equal(expanded.json.event.status, "Published");
  const recovered = await req(
    "/api/admin/orders/" + lateOrder._id + "/reverify",
    jsonPost({}, adminToken),
  );
  assert.equal(recovered.json.ticket.status, "valid");
  const mismatch = await req(
    "/api/scanner/verify",
    jsonPost({ eventId: proshow._id, input: pass.qrPayload }, adminToken),
  );
  assert.equal(mismatch.json.result, "WRONG_EVENT");
  assert.ok(
    mismatch.json.message.includes(free.title) &&
      mismatch.json.message.includes(proshow.title),
  );
  const scan = () =>
    req(
      "/api/scanner/verify",
      jsonPost({ eventId: free._id, input: pass.qrPayload }, adminToken),
    );
  const scans = await Promise.all([scan(), scan()]);
  assert.deepEqual(scans.map((s) => s.json.result).sort(), [
    "ALREADY_USED",
    "VALID",
  ]);
  const signIn = () =>
    req(
      "/api/auth/login",
      jsonPost({ email: user.email, password: user.password }),
    );
  const loginAgain = await signIn();
  await req("/api/auth/logout-all", jsonPost({}, loginAgain.cookie));
  await assert.rejects(
    req("/api/auth/me", { headers: { Cookie: registered.cookie } }),
    /401/,
  );
  const currentSession = await signIn();
  const changeStatus = (suspended) =>
    req("/api/admin/users/" + registered.json.user._id + "/status", {
      ...jsonPost({ suspended }, adminToken),
      method: "PATCH",
    });
  const oldSession = () =>
    req("/api/tickets/my", { headers: { Cookie: currentSession.cookie } });
  await assert.rejects(changeStatus("false"), /400/);
  await oldSession();
  await changeStatus(true);
  await assert.rejects(oldSession(), /401/);
  await assert.rejects(signIn(), /401/);
  await changeStatus(false);
  await assert.rejects(oldSession(), /401/);
  assert.ok((await signIn()).cookie);
  console.log("PASS account suspension, session revocation and reactivation");

  const gallery = (await req("/api/events?view=discovery")).json;
  assert.deepEqual(
    gallery.events.slice(0, 3).map((e) => e.title),
    ["HackVerse 24h", "RoboWars: Arena Clash", "UX Jam & Portfolio Critique"],
  );
  const fullLineup = (
    await req("/api/events?view=discovery&includeFeatured=true&limit=50")
  ).json;
  assert.ok(fullLineup.events.some((event) => event.featured));
  assert.equal(fullLineup.pagination.total, fullLineup.overview.total);
  const { Ticket } = await import("./src/models/Ticket.js");
  const { User } = await import("./src/models/User.js");
  await User.updateOne({ _id: pass.userId }, { name: "=SUM(A1)" });
  assert.ok(
    (
      await req("/api/admin/attendees/export", {
        headers: { Cookie: adminToken },
      })
    ).text.includes(`"'=SUM(A1)"`),
  );
  const { csvCell } = await import("./src/services/attendees.js");
  assert.equal(csvCell("=SUM(A1)"), `"'=SUM(A1)"`);
  await Ticket.updateOne({ _id: pass._id }, { status: "cancelled" });
  const cancelled = await scan();
  assert.equal(cancelled.json.title, "CANCELLED PASS");
  const staffLogin = await req(
    "/api/auth/login",
    jsonPost({ email: "gate.staff@example.edu", password: "Staff2026" }),
  );
  const staffHeaders = { Cookie: staffLogin.cookie };
  assert.equal(
    (await req("/api/scanner/events", { headers: staffHeaders })).json.events
      .length,
    0,
  );
  await Event.updateOne(
    { _id: free._id },
    { assignedStaff: [staffLogin.json.user._id] },
  );
  assert.equal(
    (await req("/api/scanner/events", { headers: staffHeaders })).json.events[0]
      ._id,
    free._id,
  );
  const cancellation = { reason: "Venue unavailable", confirmed: true };
  const cancel = (id, body = cancellation) =>
    req("/api/events/" + id + "/cancel", jsonPost(body, adminToken));
  await assert.rejects(cancel(indie._id), /409/);
  await Event.updateMany(
    { _id: { $in: [free._id, indie._id] } },
    { startsAt: new Date(Date.now() + 600000) },
  );
  await assert.rejects(
    cancel(indie._id, { reason: "  ", confirmed: true }),
    /400/,
  );
  await assert.rejects(cancel(indie._id, { reason: "Test" }), /400/);
  const archived = (await cancel(indie._id)).json.event;
  assert.ok(archived.cancelledAt);
  assert.equal(archived.cancellationReason, cancellation.reason);
  const paid = await Order.findById(orderRes.json.order._id);
  assert.equal(paid.bookingStatus, "Cancelled");
  assert.equal(paid.status, "paid");
  assert.equal(paid.razorpayPaymentId, razorpayPaymentId);
  await assert.rejects(cancel(indie._id), /409/);
  await assert.rejects(
    req("/api/events/" + indie._id, {
      ...jsonPost({ status: "Published" }, adminToken),
      method: "PUT",
    }),
    /409/,
  );
  await assert.rejects(
    req("/api/orders/create", jsonPost({ eventId: indie._id }, studentToken)),
    /409/,
  );
  assert.ok(
    !(await req("/api/events?view=catalog")).json.events.some(
      (e) => e._id === indie._id,
    ),
  );
  assert.ok(
    (await req("/api/events?view=schedule")).json.events.some(
      (e) => e._id === indie._id && e.status === "Cancelled",
    ),
  );
  await cancel(free._id);
  assert.equal(
    (await req("/api/scanner/events", { headers: staffHeaders })).json.events
      .length,
    0,
  );
  await assert.rejects(scan(), /409/);
  console.log(
    "PASS paid cancellation, reason, confirmation, schedule, gate access and irreversible edits",
  );
  await assert.rejects(req("/api/auth/register", jsonPost(user)), /409/);
  const { verifyOffers } = await import("./test/offers.mjs");
  await verifyOffers({
    req,
    jsonPost,
    studentToken,
    adminToken,
    staff: staffLogin.cookie,
  });
  let rateLimited = false;
  for (let attempt = 0; attempt < 13; attempt++) {
    const response = await fetch(base + "/api/auth/login", {
      method: "POST",
      headers: {
        Origin: process.env.APP_URL,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (response.status === 429) {
      rateLimited = true;
      break;
    }
  }
  assert.equal(rateLimited, true);
  console.log(
    "Passed signup, login, session invalidation, free registration, simultaneous claims and single-use QR checks.",
  );
  const {
    json: { event: datedEvent },
  } = await req(
    "/api/events",
    jsonPost(
      {
        registrationDeadline: "2031-07-04T18:00:00Z",
        posterUrl: "/posters/demo/codesprint.jpg",
        title: "Flexible schedule",
        description: "A date outside the original festival window",
        category: "Tech",
        venue: "Test hall",
        capacity: 20,
        price: 0,
        startsAt: "2031-07-04T18:30:00Z",
        endsAt: "2031-07-04T19:30:00Z",
      },
      adminToken,
    ),
  );
  assert.equal(datedEvent.registrationDeadline, "2031-07-04T18:00:00.000Z");
  assert.equal(datedEvent.posterUrl, "/posters/demo/codesprint.jpg");
  const discovery = await req(
    "/api/events?view=discovery&eventDate=2031-07-05",
  );
  assert.ok(discovery.json.eventDates.includes("2031-07-05"));
  assert.deepEqual(
    discovery.json.events.map((event) => event._id),
    [datedEvent._id],
  );
  assert.equal(
    (await req("/api/events?eventDate=2031-07-04")).json.events.length,
    0,
  );
  await assert.rejects(req("/api/events?eventDate=2031-02-30"), /400/);
  await req("/api/events/" + datedEvent._id, {
    method: "PUT",
    headers: { Cookie: adminToken },
    body: JSON.stringify({
      registrationDeadline: null,
      startsAt: "2031-07-12T10:00:00+05:30",
      endsAt: "2031-07-12T11:00:00+05:30",
    }),
  });
  assert.ok(!(await Event.findById(datedEvent._id)).registrationDeadline);
  assert.equal(
    (await req("/api/events?eventDate=2031-07-05")).json.events.length,
    0,
  );
  const schedule = await req("/api/events?view=schedule&eventDate=2031-07-12");
  assert.deepEqual(
    schedule.json.events.map((event) => event._id),
    [datedEvent._id],
  );
  console.log("Passed flexible create and reschedule with IST date filtering.");

  console.log("ALL E2E API CHECKS PASSED!");
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  await mongo.stop();
  await rm(uploads, { recursive: true, force: true });
}
