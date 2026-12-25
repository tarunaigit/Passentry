import assert from "node:assert/strict";
import test from "node:test";
import {
  festivalDays,
  hasOpenPasses,
  eventStatus,
} from "../src/utils/festivalDays.js";
import { readRequest, organizerRows } from "../src/utils/plannerPrompt.js";
import {
  additionBlocker,
  calendarFile,
  defaults,
  planFest,
} from "../src/utils/planner.js";

const now = Date.parse("2026-12-19T02:00:00Z");
const time = (minutes) => new Date(now + minutes * 60000).toISOString();
const event = (_id, start, end, price = 0, extra = {}) => ({
  _id,
  title: _id,
  category: "Cultural",
  startsAt: time(start),
  endsAt: time(end),
  price,
  status: "Published",
  seatsLeft: 1,
  ...extra,
});
const plan = (events, prefs = {}, tickets = []) =>
  planFest(events, tickets, { ...defaults, ...prefs }, now);
const ids = (result) => result.items.map((item) => item._id);
const ticket = (eventId, status = "valid") => ({ eventId, status });

test("picker checks both sides of a break and allows an exact fit", () => {
  const fixed = {
    _id: "held",
    start: now + 60 * 60000,
    end: now + 120 * 60000,
  };
  const check = (start, end) =>
    additionBlocker(
      {
        _id: "add",
        start: now + start * 60000,
        end: now + end * 60000,
        status: "Published",
        seatsLeft: 1,
        due: 15000,
      },
      [fixed],
      15000,
      15,
      now,
    );
  assert.equal(check(30, 45), "");
  assert.equal(check(30, 46), "Break too short");
  assert.equal(check(70, 95), "Schedule conflict");
  assert.equal(check(134, 145), "Break too short");
  assert.equal(check(135, 150), "");
});

test("picker checks discounted group cost, seat availability and start time", () => {
  const item = { ...event("one", 10, 60), start: now + 600000, due: 29900 };
  const check = (patch, remaining = 0) =>
    additionBlocker({ ...item, ...patch }, [], remaining, 0, now);
  assert.equal(check({}, null), "");
  assert.equal(check({}, 29899), "Over budget");
  assert.equal(check({ due: 0 }), "");
  assert.equal(check({ seatsLeft: 0 }), "No seats available");
  assert.equal(check({ start: now }), "Already started");
});

test("calendar marks suggested events tentative and escapes descriptions", () => {
  const a = event("a", 10, 50, 0, { title: "Music, dance\nLOCATION:fake" });
  const b = event("b", 90, 110);
  const file = calendarFile(plan([a, b], {}, [ticket(b)]).items);
  assert.ok(
    file.includes("SUMMARY:[Not booked] Music\\, dance\\nLOCATION:fake"),
  );
  assert.ok(file.includes("STATUS:TENTATIVE"));
  assert.ok(file.includes("STATUS:CONFIRMED"));
  assert.ok(file.includes("DTSTART:20261219T021000Z"));
});

test("learns preferences from the lineup and keywords", () => {
  const events = [
    event("songs", 10, 70),
    event("robots", 10, 70, 0, { description: "Build a circuit" }),
  ];
  assert.deepEqual(ids(plan(events, { interests: "circuit" })), ["robots"]);
  assert.deepEqual(ids(plan(events, { interests: "songs" })), ["songs"]);
});
test("respects breaks and optimizes total passes under a budget", () => {
  const events = [
    event("long", 10, 150, 10),
    event("early", 10, 60, 5),
    event("late", 75, 110, 5),
  ];
  assert.deepEqual(ids(plan(events, { budget: "10" })), ["early", "late"]);
  assert.equal(plan(events, { budget: "5" }).spend, 5);
  assert.equal(plan(events, { gap: 16 }).count, 1);
  assert.equal(plan(events, { limit: 1 }).count, 1);
  assert.equal(plan(events, { budget: "0" }).count, 0);
});
test("protects bookings and holds, flags existing clashes, ignores cancelled tickets", () => {
  const a = event("a", 10, 90, 200),
    b = event("b", 20, 100, 50),
    c = event("c", 100, 120);
  const result = plan([a, b, c], { budget: "0" }, [
    ticket(a),
    ticket(b, "pending_hold"),
  ]);
  assert.deepEqual(ids(result), ["a", "b"]);
  assert.equal(result.spend, 0);
  assert.ok(result.conflict);
  assert.deepEqual(
    ids(plan([a, c], { budget: "0" }, [ticket(a, "cancelled")])),
    ["c"],
  );
});
test("filters by IST day and availability", () => {
  const events = [
    event("ongoing", -20, 15),
    event("past", -60, -30),
    event("full", 10, 20, 0, { seatsLeft: 0 }),
    event("cancelled", 30, 40, 0, { status: "Cancelled" }),
    event("skip", 70, 80),
    event("tomorrow", 1020, 1080),
  ];
  assert.deepEqual(ids(plan(events, { skipped: ["skip"] })), ["tomorrow"]);
  assert.deepEqual(ids(plan(events, { days: ["2026-12-19"] })), ["skip"]);
});

test("planner requests distinguish group and per-person spending limits", () => {
  const days = festivalDays(["2026-12-18", "2026-12-19", "2026-12-20"]);
  const group = readRequest(
    "4 friends on Saturday, ₹1,200 total, 25-minute breaks and 2 events",
    days,
  );
  assert.equal(group.budget, "300");
  assert.equal(group.size, 4);
  assert.equal(group.gap, 25);
  assert.equal(group.limit, 2);
  assert.deepEqual(group.days, ["2026-12-19"]);
  assert.equal(readRequest("₹150 each for a group of 4", days).budget, "150");
  assert.equal(readRequest("Show free events only", days).budget, "0");
});

test("organizer highlights overlapping venues and excludes finished and cancelled events", () => {
  const location = {
    venue: "Main Hall",
    gate: "Gate 1",
    capacity: 100,
    bookedCount: 12,
  };
  const events = [
    event("Music", 10, 75, 0, location),
    event("Dance", 65, 110, 0, { ...location, bookedCount: 85 }),
    event("Past", -70, -20, 0, location),
    event("Cancelled", 10, 95, 0, { ...location, status: "Cancelled" }),
  ];
  const rows = organizerRows(events, "Sort by capacity", now);
  assert.deepEqual(
    rows.map((row) => row._id),
    ["Dance", "Music"],
  );
  assert.match(rows[0].recommendation, /venue clash with Music/);
  assert.equal(rows[0].fill, 85);
  assert.deepEqual(
    events.filter((e) => hasOpenPasses(e, now)).map((e) => e._id),
    ["Music", "Dance"],
  );
  assert.equal(
    hasOpenPasses(event("full", 10, 60, 0, { seatsLeft: 0 }), now),
    false,
  );
});

test("catalog, schedule and wallet have consistent end states", () => {
  assert.equal(eventStatus(event("ending", -30, 0), now), "Ended");
  assert.equal(
    eventStatus(event("cancelled", -30, -10, 0, { status: "Cancelled" }), now),
    "Cancelled",
  );
  assert.equal(
    eventStatus(event("full", 0, 30, 0, { seatsLeft: 0 }), now),
    "Sold out",
  );
  assert.equal(eventStatus(event("live", -10, 30), now), "Published");
});
