import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { validateEnv } from "../src/config/env.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Event } from "../src/models/Event.js";
import { Offer } from "../src/models/Offer.js";
import { Order } from "../src/models/Order.js";
import { Ticket } from "../src/models/Ticket.js";
import { BookingGroup } from "../src/models/BookingGroup.js";
import { ScanLog } from "../src/models/ScanLog.js";
import { User } from "../src/models/User.js";

const DAY_MS = 86_400_000;

function assertDemoMode() {
  if (process.env.DEMO_MODE !== "true") {
    throw new Error(
      "Refusing to run demo seed: set DEMO_MODE=true in server/.env first.",
    );
  }
  if (!/^rzp_test_[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_ID || "")) {
    throw new Error(
      "Refusing to run demo seed: RAZORPAY_KEY_ID must be a Razorpay Test Mode key (rzp_test_*).",
    );
  }
}

/**
 * Returns a Date for the given festival day offset (0 = Day 1, 1 = Day 2, 2 = Day 3)
 * and IST wall-clock time (e.g. "10:30").
 */
function istAt(baseDateStr, dayOffset, hhmm) {
  const base = new Date(`${baseDateStr}T00:00:00+05:30`);
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(base.getTime() + dayOffset * DAY_MS + (h * 60 + m) * 60_000);
}

/** Today's calendar date in IST + 2 days so the full 3-day festival is open immediately. */
function defaultFestivalStartIST() {
  const istNow = new Date(Date.now() + 5.5 * 3600_000);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, "0");
  const d = String(istNow.getUTCDate()).padStart(2, "0");
  const start = new Date(`${y}-${m}-${d}T00:00:00+05:30`);
  start.setTime(start.getTime() + 2 * DAY_MS);
  const shifted = new Date(start.getTime() + 5.5 * 3600_000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

export const DEMO_EVENTS = [
  // ── Day 1 ──────────────────────────────────────────────────────────
  {
    title: "CodeSprint – Coding Competition",
    category: "Tech",
    price: 99,
    festDay: "day1",
    dayOffset: 0,
    start: "10:00",
    end: "13:00",
    deadlineOffsetHours: -2,
    venue: "LHC Block C",
    gate: "Gate 1",
    capacity: 120,
    featured: false,
    posterUrl: "/posters/demo/codesprint.jpg",
    posterAlt: "Students competing in the CodeSprint coding competition",
    description:
      "A high-intensity 3-hour algorithmic coding contest testing data structures, dynamic programming, and problem-solving under pressure.\n\nEligibility: Open to all enrolled college students with a valid college ID.\n\nRules & Guidelines:\n• Individual participation; bring your own charged laptop.\n• Languages allowed: C++, Java, Python, and JavaScript.\n• Internet access is restricted to the contest judge platform only.\n• Any plagiarism or AI code-generation results in immediate disqualification.\n• Report 20 minutes early for seating and Wi-Fi verification.",
  },
  {
    title: "Web Development Workshop",
    category: "Workshops",
    price: 0,
    festDay: "day1",
    dayOffset: 0,
    start: "10:30",
    end: "13:00",
    deadlineOffsetHours: -1,
    venue: "Innovation Hub Hall",
    gate: "Gate 1",
    capacity: 100,
    featured: false,
    posterUrl: "/posters/demo/web-dev-workshop.jpg",
    posterAlt: "Hands-on web development workshop in a campus lab",
    description:
      "Build and deploy a responsive full-stack web application from scratch in this hands-on beginner-friendly workshop led by senior developers.\n\nEligibility: Open to all branches and years; no prior backend experience required.\n\nRules & Guidelines:\n• Free entry with prior Passentry QR registration.\n• Bring a laptop with VS Code and Node.js pre-installed.\n• Starter repository and deployment credits are provided at check-in.\n• Certificates of participation require full attendance.\n• Doors close 15 minutes after the session begins.",
  },
  {
    title: "EA Sports FC Tournament",
    category: "Gaming",
    price: 99,
    festDay: "day1",
    dayOffset: 0,
    start: "14:00",
    end: "17:30",
    deadlineOffsetHours: -2,
    venue: "Esports Arena",
    gate: "Gate 2",
    capacity: 64,
    featured: false,
    posterUrl: "/posters/demo/ea-sports-fc.jpg",
    posterAlt: "College EA Sports FC console gaming tournament stage",
    description:
      "Head-to-head knockout console football championship played on current-gen setups with live big-screen finals.\n\nEligibility: Individual college students carrying a valid ID card.\n\nRules & Guidelines:\n• 1v1 single-elimination bracket; 6-minute halves.\n• Standard club teams only; custom tactics allowed, custom squads prohibited.\n• Controllers are provided, or you may bring your own wired controller.\n• Pausing during active play without cause results in a warning.\n• Arrive 15 minutes before your assigned match slot.",
  },
  {
    title: "Battle of Bands",
    category: "Cultural",
    price: 149,
    festDay: "day1",
    dayOffset: 0,
    start: "17:00",
    end: "20:00",
    deadlineOffsetHours: -2,
    venue: "Main Amphitheatre",
    gate: "Gate 2",
    capacity: 300,
    featured: true,
    posterUrl: "/posters/demo/battle-of-bands.jpg",
    posterAlt: "College rock band performing live at Battle of Bands",
    description:
      "College bands go head-to-head on the open-air stage across rock, indie, fusion, and alternative genres for the Elysium crown.\n\nEligibility: Band members and spectators must hold valid student IDs and QR passes.\n\nRules & Guidelines:\n• 12-minute slot including soundcheck per performing band.\n• Standard drum kit, amps, and vocal mics are supplied on stage.\n• Bands must bring their own guitars, pedals, and drumsticks.\n• Pre-recorded backing vocals or tracks are not permitted.\n• No re-entry once the main amphitheatre gates close.",
  },
  {
    title: "Live Stand-Up Comedy",
    category: "Proshow",
    price: 199,
    festDay: "day1",
    dayOffset: 0,
    start: "20:00",
    end: "22:00",
    deadlineOffsetHours: -1,
    venue: "Central Auditorium",
    gate: "Gate 3",
    capacity: 400,
    featured: true,
    posterUrl: "/posters/demo/standup-comedy.jpg",
    posterAlt: "Stand-up comedian performing under a warm stage spotlight",
    description:
      "Close out Day 1 with an evening of sharp observational comedy and campus humor headlined by touring stand-up comics.\n\nEligibility: Open to college students aged 18+ with valid pass and ID.\n\nRules & Guidelines:\n• Seating is first-come, first-served; doors open 30 minutes prior.\n• Strictly no video recording or flash photography during the set.\n• Keep phones on silent inside the auditorium.\n• Respectful conduct is expected; heckling is prohibited.\n• Outside food and beverages are not allowed inside.",
  },

  // ── Day 2 ──────────────────────────────────────────────────────────
  {
    title: "Generative AI Workshop",
    category: "Workshops",
    price: 199,
    festDay: "day2",
    dayOffset: 1,
    start: "09:30",
    end: "12:30",
    deadlineOffsetHours: -3,
    venue: "Innovation Hub Hall",
    gate: "Gate 1",
    capacity: 90,
    featured: false,
    posterUrl: "/posters/demo/generative-ai-workshop.jpg",
    posterAlt: "Students attending a hands-on generative AI workshop",
    description:
      "Dive into prompt engineering, RAG pipelines, and building practical AI copilots with live demos and guided coding exercises.\n\nEligibility: Open to students with basic Python or JavaScript familiarity.\n\nRules & Guidelines:\n• Carry your laptop and charger; lab power strips are provided.\n• API sandbox keys will be shared at the start of the session.\n• Includes lunch voucher and verified digital workshop certificate.\n• Limited seats—registration closes once capacity fills.\n• Check in at Gate 1 at least 15 minutes before start.",
  },
  {
    title: "Valorant 5v5 Tournament",
    category: "Gaming",
    price: 99,
    festDay: "day2",
    dayOffset: 1,
    start: "10:30",
    end: "15:00",
    deadlineOffsetHours: -4,
    venue: "Esports Arena",
    gate: "Gate 2",
    capacity: 100,
    featured: true,
    posterUrl: "/posters/demo/valorant-5v5.jpg",
    posterAlt: "Players competing in the Valorant 5v5 LAN tournament",
    description:
      "Tactical 5v5 LAN championship featuring high-refresh tournament rigs, live shoutcasting, and a thrilling Bo3 grand final.\n\nEligibility: Open to college students; squads must verify IDs at check-in.\n\nRules & Guidelines:\n• Map veto conducted 10 minutes before match start.\n• Standard competitive ruleset; overtime enabled for knockout rounds.\n• Players may bring personal mouse, keyboard, and mousepad.\n• Any toxic behavior, scripts, or exploits lead to immediate forfeiture.\n• Late teams beyond 10 minutes forfeit their match.",
  },
  {
    title: "RoboWars – Battle of Bots",
    category: "Tech",
    price: 149,
    festDay: "day2",
    dayOffset: 1,
    start: "14:00",
    end: "17:30",
    deadlineOffsetHours: -4,
    venue: "Robotics Arena",
    gate: "Gate 1",
    capacity: 200,
    featured: false,
    posterUrl: "/posters/demo/robowars.jpg",
    posterAlt: "Two combat robots clashing with sparks in the RoboWars arena",
    description:
      "Sparks fly inside the polycarbonate cage as custom-built combat robots collide in 3-minute rounds of strategy and durability.\n\nEligibility: Open to all student engineering teams and spectators.\n\nRules & Guidelines:\n• Maximum bot weight: 15 kg; dimensions must fit 60×60×60 cm.\n• Flame weapons, nets, and liquid hazards are strictly banned.\n• Mandatory safety inspection 45 minutes before the first bout.\n• Spectators must remain behind the marked safety barricade.\n• Judges score aggression, control, and functional damage.",
  },
  {
    title: "Box Cricket Tournament",
    category: "Sports",
    price: 99,
    festDay: "day2",
    dayOffset: 1,
    start: "16:00",
    end: "19:30",
    deadlineOffsetHours: -3,
    venue: "Campus Turf Ground",
    gate: "Gate 2",
    capacity: 120,
    featured: false,
    posterUrl: "/posters/demo/box-cricket.jpg",
    posterAlt: "Floodlit box cricket match on campus turf arena",
    description:
      "Fast-paced 6-over floodlit turf cricket played inside a netted arena where every ball counts and boundaries come quick.\n\nEligibility: Open to registered college students in proper sports attire.\n\nRules & Guidelines:\n• 6 players per side; tennis ball format with underarm/sidearm limits.\n• Non-marking turf shoes or trainers are mandatory.\n• Umpire decisions are final and binding.\n• Teams must report 20 minutes before their scheduled fixture.\n• Drinking water stations are available courtside.",
  },
  {
    title: "Runway – Fashion Show",
    category: "Cultural",
    price: 149,
    festDay: "day2",
    dayOffset: 1,
    start: "18:30",
    end: "21:30",
    deadlineOffsetHours: -2,
    venue: "Central Auditorium",
    gate: "Gate 3",
    capacity: 350,
    featured: false,
    posterUrl: "/posters/demo/runway-fashion.jpg",
    posterAlt: "Model walking down an illuminated college fest runway",
    description:
      "Campus designers and student models take the spotlight on an illuminated catwalk celebrating sustainable streetwear and avant-garde couture.\n\nEligibility: Open to all students with a valid QR entry pass.\n\nRules & Guidelines:\n• Maximum 10-minute showcase per participating fashion contingent.\n• Outfits must meet campus decency guidelines; props need pre-approval.\n• Submit runway audio tracks in MP3 format 2 hours prior.\n• No confetti cannons or pyrotechnics on the glossy stage.\n• Auditorium doors close once the opening walk begins.",
  },

  // ── Day 3 ──────────────────────────────────────────────────────────
  {
    title: "BGMI Squad Tournament",
    category: "Gaming",
    price: 79,
    festDay: "day3",
    dayOffset: 2,
    start: "10:00",
    end: "14:00",
    deadlineOffsetHours: -4,
    venue: "Esports Arena",
    gate: "Gate 2",
    capacity: 120,
    featured: false,
    posterUrl: "/posters/demo/bgmi-squad.jpg",
    posterAlt: "Four players competing on mobile in the BGMI squad tournament",
    description:
      "Drop in with your squad across Erangel, Miramar, and Sanhok in a high-stakes mobile battle royale leaderboard showdown.\n\nEligibility: College students playing on personal smartphones only.\n\nRules & Guidelines:\n• Tablets, iPads, emulators, and trigger attachments are banned.\n• Bring your own fully charged phone, charger, and earphones.\n• Points follow official placement + elimination scoring.\n• Teaming, hacks, or account sharing results in immediate ban.\n• Check in at the Esports Arena lobby 30 minutes prior.",
  },
  {
    title: "5-a-Side Football Tournament",
    category: "Sports",
    price: 99,
    festDay: "day3",
    dayOffset: 2,
    start: "10:30",
    end: "14:30",
    deadlineOffsetHours: -3,
    venue: "Sports Complex Arena",
    gate: "Gate 2",
    capacity: 110,
    featured: false,
    posterUrl: "/posters/demo/football-5aside.jpg",
    posterAlt: "Night 5-a-side futsal football match on artificial turf",
    description:
      "High-tempo futsal knockout tournament on artificial turf with rolling substitutions and intense 10-minute halves.\n\nEligibility: Open to all enrolled students wearing sportswear and turf studs.\n\nRules & Guidelines:\n• 5 on-field players plus up to 2 rolling substitutes.\n• Slide tackles and metal studs are strictly prohibited.\n• Draws go straight to a sudden-death penalty shootout.\n• Referee decisions are final; red cards carry a one-match ban.\n• Arrive 20 minutes early for team sheet check.",
  },
  {
    title: "Dance Battle – Solo & Crew",
    category: "Cultural",
    price: 99,
    festDay: "day3",
    dayOffset: 2,
    start: "15:00",
    end: "18:00",
    deadlineOffsetHours: -2,
    venue: "Main Amphitheatre",
    gate: "Gate 2",
    capacity: 280,
    featured: false,
    posterUrl: "/posters/demo/dance-battle.jpg",
    posterAlt: "Street dance crew performing a dynamic battle freeze pose",
    description:
      "Hip-hop, popping, krump, and contemporary dancers face off in 1v1 cyphers and electric crew choreography battles.\n\nEligibility: Solo performers, crews, and student spectators with valid IDs.\n\nRules & Guidelines:\n• Prelim rounds are 60-second freestyle sets to live DJ beats.\n• Crew finals allow up to 4 minutes with pre-cleared music.\n• Clean lyrics only; unsafe stage stunts without spotters banned.\n• Footwear must be suitable for outdoor amphitheatre flooring.\n• Judging covers musicality, originality, execution, and crowd impact.",
  },
  {
    title: "Unplugged – Live Music Concert",
    category: "Proshow",
    price: 249,
    festDay: "day3",
    dayOffset: 2,
    start: "17:30",
    end: "20:00",
    deadlineOffsetHours: -2,
    venue: "Pavilion Lawn",
    gate: "Gate 3",
    capacity: 450,
    featured: false,
    posterUrl: "/posters/demo/unplugged-concert.jpg",
    posterAlt: "Acoustic unplugged concert on a campus lawn at twilight",
    description:
      "Unwind under fairy lights on the Pavilion Lawn with stripped-back acoustic sets, indie anthems, and soulful sunset vocals.\n\nEligibility: Open to all college students with a valid QR entry pass.\n\nRules & Guidelines:\n• Lawn seating—feel free to bring a small picnic mat.\n• Gates open 45 minutes before the first acoustic act.\n• No outside alcohol, glass bottles, or sharp objects.\n• Re-entry is not permitted after QR check-in.\n• Respect the venue and use designated waste bins.",
  },
  {
    title: "Neon Nights – DJ Night",
    category: "Proshow",
    price: 299,
    festDay: "day3",
    dayOffset: 2,
    start: "20:00",
    end: "23:00",
    deadlineOffsetHours: -2,
    venue: "Main Ground",
    gate: "Gate 3",
    capacity: 600,
    featured: true,
    posterUrl: "/posters/demo/neon-nights-dj.jpg",
    posterAlt: "Massive college festival EDM DJ night with neon lasers",
    description:
      "The grand Elysium finale—laser arrays, high-energy EDM drops, confetti cannons, and non-stop dancing under the night sky.\n\nEligibility: Strictly college students carrying valid ID and QR ticket.\n\nRules & Guidelines:\n• Single-entry QR pass scanned once at Gate 3; no re-entry.\n• Prohibited items: bags over 20L, liquids, vapes, and sharp objects.\n• Hydration zones and first-aid desks are staffed on-site.\n• Follow barricade and security instructions at all times.\n• Entry closes at 9:30 PM sharp.",
  },
];

async function ensureCycleIndex() {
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
    throw new Error(
      "Missing cycle-aware order index userId_1_eventId_1_demoCycleId_1.",
    );
  }
  try {
    await Order.collection.dropIndex(legacy.name);
    console.log("Dropped legacy order index userId_1_eventId_1.");
  } catch (error) {
    if (error.codeName !== "IndexNotFound") throw error;
  }
}

async function retirePreviousDemoEvents(keepTitles) {
  const stale = await Event.find({
    isDemo: true,
    title: { $nin: [...keepTitles] },
  })
    .select("_id title status")
    .lean();
  if (!stale.length) return { removed: 0, archived: 0 };

  let removed = 0;
  let archived = 0;
  const staleIds = stale.map((e) => e._id);
  await Offer.updateMany(
    { eventIds: { $in: staleIds } },
    { $pull: { eventIds: { $in: staleIds } } },
  );

  for (const ev of stale) {
    const [hasOrder, hasTicket, hasGroup, hasScan] = await Promise.all([
      Order.exists({ eventId: ev._id }),
      Ticket.exists({ eventId: ev._id }),
      BookingGroup.exists({ eventId: ev._id }),
      ScanLog.exists({ eventId: ev._id }),
    ]);
    if (hasOrder || hasTicket || hasGroup || hasScan) {
      // Preserve historical bookings/payments/passes while retiring from future demo rollovers.
      await Event.updateOne(
        { _id: ev._id },
        {
          $set: {
            isDemo: false,
            status: ev.status === "Cancelled" ? "Cancelled" : "Completed",
          },
        },
      );
      archived++;
    } else {
      await Event.deleteOne({ _id: ev._id });
      removed++;
    }
  }
  return { removed, archived };
}

async function main() {
  validateEnv();
  assertDemoMode();
  await connectDatabase();
  await ensureCycleIndex();

  const staffUsers = await User.find({ role: "staff" }).select("_id").lean();
  const adminUser = await User.findOne({ role: "admin" }).select("_id").lean();
  const assignedStaff = staffUsers.map((s) => s._id);

  // Safely replace any previous demo catalogue while preserving historical orders/payments/users/non-demo events.
  const keepTitles = new Set(DEMO_EVENTS.map((e) => e.title));
  const retired = await retirePreviousDemoEvents(keepTitles);

  // Reuse an active demoCycleId if demo events already exist, otherwise start a fresh cycle.
  const existingCycle = await Event.findOne({
    isDemo: true,
    demoCycleId: { $exists: true, $ne: null },
  })
    .select("demoCycleId")
    .lean();
  const demoCycleId = existingCycle?.demoCycleId || randomUUID();
  const baseDateStr = defaultFestivalStartIST();

  const eventsByTitle = new Map();
  let created = 0;
  let updated = 0;

  for (const spec of DEMO_EVENTS) {
    const startsAt = istAt(baseDateStr, spec.dayOffset, spec.start);
    const endsAt = istAt(baseDateStr, spec.dayOffset, spec.end);
    const registrationDeadline = new Date(
      startsAt.getTime() + spec.deadlineOffsetHours * 3600_000,
    );

    const existing = await Event.findOne({ isDemo: true, title: spec.title });
    if (existing) {
      // Preserve _id, schedule, demoCycleId, bookedCount, and intentional cancellations.
      await Event.updateOne(
        { _id: existing._id },
        {
          $set: {
            description: spec.description,
            category: spec.category,
            venue: spec.venue,
            gate: spec.gate,
            price: spec.price,
            capacity: spec.capacity,
            posterUrl: spec.posterUrl,
            posterAlt: spec.posterAlt,
            featured: spec.featured,
            festDay: spec.festDay,
            ...(assignedStaff.length && !existing.assignedStaff?.length
              ? { assignedStaff, staffAssigned: assignedStaff.length }
              : {}),
          },
        },
      );
      eventsByTitle.set(spec.title, existing);
      updated++;
    } else {
      const doc = await Event.create({
        title: spec.title,
        description: spec.description,
        category: spec.category,
        venue: spec.venue,
        gate: spec.gate,
        startsAt,
        endsAt,
        festDay: spec.festDay,
        capacity: spec.capacity,
        bookedCount: 0,
        price: spec.price,
        isDemo: true,
        demoCycleId,
        registrationDeadline,
        status: "Published",
        posterUrl: spec.posterUrl,
        posterAlt: spec.posterAlt,
        featured: spec.featured,
        assignedStaff,
        staffAssigned: assignedStaff.length,
        createdBy: adminUser?._id,
      });
      eventsByTitle.set(spec.title, doc);
      created++;
    }
  }

  console.log(
    `Demo seed complete: ${created} events created, ${updated} events already present (${DEMO_EVENTS.length} total).`,
  );
  console.log(
    `Previous demo catalogue: ${retired.removed} removed (unused), ${retired.archived} retired (history preserved).`,
  );
  console.log(
    `Demo offers: none auto-seeded (admin-managed only). Cycle: ${demoCycleId}.`,
  );
  console.log(`Festival start (IST): ${baseDateStr}`);
}

const isDirect = process.argv[1] && process.argv[1].endsWith("seed-demo.js");
if (isDirect) {
  main()
    .catch((err) => {
      console.error("Demo seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => disconnectDatabase());
}
