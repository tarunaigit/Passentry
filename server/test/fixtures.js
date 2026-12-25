import bcrypt from "bcryptjs";
import { User } from "../src/models/User.js";
import { Event } from "../src/models/Event.js";
import { Order } from "../src/models/Order.js";
import { Ticket } from "../src/models/Ticket.js";
import { ScanLog } from "../src/models/ScanLog.js";
import { signQrPayload } from "../src/utils/crypto.js";

const POSTER_CULTURAL = "/posters/concert.jpg";
const POSTER_TECH = "/posters/hackathon.jpg";
const POSTER_ROBOWARS = "/posters/robotics.jpg";
const POSTER_WORKSHOP = "/posters/workshop.jpg";

const festivalStart = new Date();
festivalStart.setUTCHours(18, 30, 0, 0);
festivalStart.setUTCDate(festivalStart.getUTCDate() + 2);
const festivalDateShift =
  festivalStart.getTime() - Date.parse("2026-03-14T00:00:00+05:30");
const fixtureDate = (date, dayOffset = 0) =>
  new Date(new Date(date).getTime() + festivalDateShift + dayOffset * 86400000);

export async function loadFixtures() {
  const count = await Event.countDocuments();
  if (count > 0) return;

  console.log("[Passentry Seed] Seeding Campus Elysium '26 dataset...");

  const studentPass = await bcrypt.hash("Elysium2026", 10);
  const adminPass = await bcrypt.hash("Admin2026", 10);
  const staffPass = await bcrypt.hash("Staff2026", 10);

  const [
    aarav,
    riya,
    staff,
    aanya,
    karthik,
    sneha,
    arjun,
    diya,
    raghav,
    kavya,
  ] = await User.create([
    {
      name: "Aarav Kulkarni",
      email: "aarav.23cs@example.edu",
      phone: "9876543210",
      department: "CSE",
      rollNumber: "231CS104",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Riya Menon",
      email: "riya.admin@example.edu",
      phone: "9845012345",
      department: "CSE",
      rollNumber: "221CS008",
      passwordHash: adminPass,
      role: "admin",
    },
    {
      name: "Rohan Staff",
      email: "gate.staff@example.edu",
      phone: "9880011223",
      department: "ECE",
      rollNumber: "221EC041",
      passwordHash: staffPass,
      role: "staff",
    },
    {
      name: "Aanya Sharma",
      email: "aanya.23cs@example.edu",
      phone: "9811223344",
      department: "CSE",
      rollNumber: "231CS112",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Karthik Menon",
      email: "karthik.24ec@example.edu",
      phone: "9822334455",
      department: "ECE",
      rollNumber: "241EC029",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Sneha Kulkarni",
      email: "sneha.22it@example.edu",
      phone: "9833445566",
      department: "IT",
      rollNumber: "221IT055",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Arjun Nair",
      email: "arjun.23me@example.edu",
      phone: "9844556677",
      department: "Mechanical",
      rollNumber: "231ME018",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Diya Krishnan",
      email: "diya.24ee@example.edu",
      phone: "9855667788",
      department: "EEE",
      rollNumber: "241EE014",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Raghavendra Rao",
      email: "raghav.22cv@example.edu",
      phone: "9866778899",
      department: "Civil",
      rollNumber: "221CV031",
      passwordHash: studentPass,
      role: "student",
    },
    {
      name: "Kavya Reddy",
      email: "kavya.24ec@example.edu",
      phone: "9877889900",
      department: "ECE",
      rollNumber: "241EC087",
      passwordHash: studentPass,
      role: "student",
    },
  ]);

  const events = await Event.create(
    [
      {
        title: "Proshow: Coke Studio Live",
        description:
          "Elysium '26 flagship night concert featuring Coke Studio Bharat artists live at the Campus Main Ground. Gates open at 5:30 PM IST with mandatory college ID and signed QR pass verification at Gate 2.",
        category: "Cultural",
        venue: "Campus Main Ground",
        gate: "Gate 2",
        startsAt: new Date("2026-03-14T18:30:00+05:30"),
        endsAt: new Date("2026-03-14T22:00:00+05:30"),
        festDay: "day1",
        capacity: 500,
        bookedCount: 486,
        price: 0,
        status: "Published",
        posterUrl: POSTER_CULTURAL,
        posterAlt:
          "Proshow Coke Studio Live stage with coral and cobalt lights at Campus Main Ground",
        featured: true,
        staffAssigned: 6,
        createdBy: riya._id,
      },
      {
        title: "HackVerse 24h",
        description:
          "Build and ship a working prototype in 24 hours across AI, FinTech, and Campus Utility tracks. Mentors from Campus alumni chapters will review demos at 8:00 AM IST.",
        category: "Tech",
        venue: "LHC Block C",
        gate: "Gate 1",
        startsAt: new Date("2026-03-15T09:00:00+05:30"),
        endsAt: new Date("2026-03-16T09:00:00+05:30"),
        festDay: "day2",
        capacity: 200,
        bookedCount: 191,
        price: 0,
        status: "Published",
        posterUrl: POSTER_TECH,
        posterAlt:
          "Students collaborating around laptops at HackVerse 24h in LHC Block C, Campus",
        featured: false,
        staffAssigned: 5,
        createdBy: riya._id,
      },
      {
        title: "RoboWars: Arena Clash",
        description:
          "Custom combat robots clashing inside the reinforced polycarbonate arena at SAC Quadrangle. Weight classes 15kg and 30kg.",
        category: "Tech",
        venue: "SAC Quadrangle",
        gate: "Gate 1",
        startsAt: new Date("2026-03-14T14:00:00+05:30"),
        endsAt: new Date("2026-03-14T18:00:00+05:30"),
        festDay: "day1",
        capacity: 300,
        bookedCount: 300,
        price: 0,
        status: "Sold out",
        posterUrl: POSTER_ROBOWARS,
        posterAlt:
          "Custom combat robots clashing inside the RoboWars polycarbonate arena",
        featured: false,
        staffAssigned: 4,
        createdBy: riya._id,
      },
      {
        title: "UX Jam & Portfolio Critique",
        description:
          "Hands-on product critique and live portfolio teardown with design leads from Bengaluru product teams.",
        category: "Workshops",
        venue: "Silver Jubilee Auditorium",
        gate: "Gate 1",
        startsAt: new Date("2026-03-15T11:00:00+05:30"),
        endsAt: new Date("2026-03-15T14:00:00+05:30"),
        festDay: "day2",
        capacity: 120,
        bookedCount: 55,
        price: 0,
        status: "Published",
        posterUrl: POSTER_WORKSHOP,
        posterAlt:
          "Design students reviewing wireframes on a glass wall during UX Jam",
        featured: false,
        staffAssigned: 3,
        createdBy: riya._id,
      },
      {
        title: "Indie Acoustic Night",
        description:
          "Under-the-stars acoustic sets by campus bands and indie songwriters at the Pavilion Lawn.",
        category: "Cultural",
        venue: "Pavilion Lawn",
        gate: "Gate 3",
        startsAt: new Date("2026-03-14T20:00:00+05:30"),
        endsAt: new Date("2026-03-14T22:30:00+05:30"),
        festDay: "day1",
        capacity: 150,
        bookedCount: 108,
        price: 249,
        status: "Published",
        posterUrl: POSTER_CULTURAL,
        posterAlt: "Indie Acoustic Night at Pavilion Lawn",
        featured: false,
        staffAssigned: 3,
        createdBy: riya._id,
      },
      {
        title: "AI Systems Workshop",
        description:
          "Build production RAG and agentic inference pipelines with local quantized models and evaluation harnesses.",
        category: "Workshops",
        venue: "Central Computer Centre",
        gate: "Gate 1",
        startsAt: new Date("2026-03-14T10:30:00+05:30"),
        endsAt: new Date("2026-03-14T13:30:00+05:30"),
        festDay: "day1",
        capacity: 120,
        bookedCount: 86,
        price: 0,
        status: "Published",
        posterUrl: POSTER_TECH,
        posterAlt: "AI Systems Workshop at Central Computer Centre",
        featured: false,
        staffAssigned: 2,
        createdBy: riya._id,
      },
      {
        title: "Drone FPV Sprint",
        description:
          "High-speed micro-quad FPV obstacle time trials across the Campus Cricket Ground floodlit circuit.",
        category: "Tech",
        venue: "Campus Cricket Ground",
        gate: "Gate 2",
        startsAt: new Date("2026-03-15T16:00:00+05:30"),
        endsAt: new Date("2026-03-15T19:00:00+05:30"),
        festDay: "day2",
        capacity: 80,
        bookedCount: 74,
        price: 0,
        status: "Published",
        posterUrl: POSTER_ROBOWARS,
        posterAlt: "Drone FPV Race at Campus Cricket Ground",
        featured: false,
        staffAssigned: 4,
        createdBy: riya._id,
      },
      {
        title: "UI/UX Designathon",
        description:
          "6-hour product sprint solving campus mobility and student ticketing challenges with live figma prototyping.",
        category: "Workshops",
        venue: "Main Seminar Hall",
        gate: "Gate 1",
        startsAt: new Date("2026-03-16T09:30:00+05:30"),
        endsAt: new Date("2026-03-16T15:30:00+05:30"),
        festDay: "day3",
        capacity: 100,
        bookedCount: 78,
        price: 0,
        status: "Published",
        posterUrl: POSTER_WORKSHOP,
        posterAlt: "Product Designathon at Main Seminar Hall",
        featured: false,
        staffAssigned: 3,
        createdBy: riya._id,
      },
      {
        title: "Battle of Bands",
        description:
          "Inter-collegiate rock, fusion, and metal showdown at the Campus Open Air Theatre.",
        category: "Cultural",
        venue: "Open Air Theatre",
        gate: "Gate 2",
        startsAt: new Date("2026-03-15T18:00:00+05:30"),
        endsAt: new Date("2026-03-15T21:30:00+05:30"),
        festDay: "day2",
        capacity: 250,
        bookedCount: 162,
        price: 0,
        status: "Published",
        posterUrl: POSTER_CULTURAL,
        posterAlt: "Battle of Bands at Campus Open Air Theatre",
        featured: false,
        staffAssigned: 4,
        createdBy: riya._id,
      },
      {
        title: "Campus Cyber CTF",
        description:
          "Jeopardy-style web, crypto, reverse engineering, and pwn security capture-the-flag challenge.",
        category: "Tech",
        venue: "CSE Department Lab 2",
        gate: "Gate 1",
        startsAt: new Date("2026-03-14T13:00:00+05:30"),
        endsAt: new Date("2026-03-14T18:00:00+05:30"),
        festDay: "day1",
        capacity: 100,
        bookedCount: 81,
        price: 0,
        status: "Published",
        posterUrl: POSTER_TECH,
        posterAlt: "Capture The Flag Security Challenge at CSE Lab",
        featured: false,
        staffAssigned: 2,
        createdBy: riya._id,
      },
      {
        title: "Alumni Founder Fireside",
        description:
          "Candid Q&A with Campus alumni founders on zero-to-one engineering, fundraising, and early product bets.",
        category: "Workshops",
        venue: "Silver Jubilee Auditorium",
        gate: "Gate 1",
        startsAt: new Date("2026-03-16T14:00:00+05:30"),
        endsAt: new Date("2026-03-16T16:00:00+05:30"),
        festDay: "day3",
        capacity: 200,
        bookedCount: 88,
        price: 0,
        status: "Published",
        posterUrl: POSTER_WORKSHOP,
        posterAlt: "Founder Fireside Chat at SJA",
        featured: false,
        staffAssigned: 2,
        createdBy: riya._id,
      },
      {
        title: "Autonomous Bot Sprint",
        description:
          "PID line-following and maze-solving autonomous micro-bots competing on a dynamic track.",
        category: "Tech",
        venue: "LHC Block A Atrium",
        gate: "Gate 1",
        startsAt: new Date("2026-03-16T10:00:00+05:30"),
        endsAt: new Date("2026-03-16T13:00:00+05:30"),
        festDay: "day3",
        capacity: 60,
        bookedCount: 60,
        price: 0,
        status: "Sold out",
        posterUrl: POSTER_ROBOWARS,
        posterAlt: "Autonomous Line Follower at LHC Block A",
        featured: false,
        staffAssigned: 3,
        createdBy: riya._id,
      },
      {
        title: "EDM Closing Night",
        description:
          "High-energy closing night DJ set with synchronized laser array and visuals at Campus Main Ground.",
        category: "Cultural",
        venue: "Campus Main Ground",
        gate: "Gate 2",
        startsAt: new Date("2026-03-16T19:30:00+05:30"),
        endsAt: new Date("2026-03-16T22:30:00+05:30"),
        festDay: "day3",
        capacity: 450,
        bookedCount: 439,
        price: 399,
        status: "Published",
        posterUrl: POSTER_CULTURAL,
        posterAlt: "EDM Closing Night at Campus Main Ground",
        featured: false,
        staffAssigned: 6,
        createdBy: riya._id,
      },
      {
        title: "Cloud & K8s Bootcamp",
        description:
          "Deploy containerized Node & Go microservices onto Kubernetes with Prometheus observability.",
        category: "Workshops",
        venue: "CSE Seminar Hall 2",
        gate: "Gate 1",
        startsAt: new Date("2026-03-16T10:00:00+05:30"),
        endsAt: new Date("2026-03-16T13:00:00+05:30"),
        festDay: "day3",
        capacity: 80,
        bookedCount: 75,
        price: 0,
        status: "Published",
        posterUrl: POSTER_TECH,
        posterAlt:
          "Students building cloud microservices during the Cloud & K8s Bootcamp",
        featured: false,
        staffAssigned: 2,
        createdBy: riya._id,
      },
      {
        title: "Acoustic Night Unplugged",
        description: "Beach-gate unplugged session.",
        cancellationReason: "Coastal wind advisory",
        cancelledAt: new Date("2026-03-15T09:00:00+05:30"),
        category: "Cultural",
        venue: "Campus Beach Gate Lawn",
        gate: "Gate 3",
        startsAt: new Date("2026-03-16T17:30:00+05:30"),
        endsAt: new Date("2026-03-16T20:00:00+05:30"),
        festDay: "day3",
        capacity: 200,
        bookedCount: 42,
        price: 0,
        status: "Cancelled",
        posterUrl: POSTER_CULTURAL,
        posterAlt: "Outdoor stage lighting setup for Acoustic Night Unplugged",
        featured: false,
        staffAssigned: 3,
        createdBy: riya._id,
      },
    ].map((event, index) => {
      const dayOffset = index === 0 ? -4 : index === 1 ? -6 : 0;
      return {
        ...event,
        isDemo: true,
        startsAt: fixtureDate(event.startsAt, dayOffset),
        endsAt: fixtureDate(event.endsAt, dayOffset),
      };
    }),
  );

  const [
    proshow,
    hackverse,
    robowars,
    uxJam,
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    acousticCancelled,
  ] = events;

  // Helper to create paid order + signed ticket
  async function issueTicket({
    user,
    event,
    ticketCode,
    orderId,
    paymentId,
    status = "valid",
    checkedInAt = null,
    isFreePass = false,
  }) {
    const order = await Order.create({
      userId: user._id,
      eventId: event._id,
      amount: isFreePass ? 0 : event.price,
      status: status === "pending_hold" ? "pending_hold" : "paid",
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      holdExpiresAt:
        status === "pending_hold" ? new Date(Date.now() + 8 * 60 * 1000) : null,
    });
    const { hmacSignature, qrPayload } = signQrPayload({
      ticketCode,
      eventId: event._id,
      userId: user._id,
    });
    return Ticket.create({
      ticketCode,
      eventId: event._id,
      userId: user._id,
      orderId: order._id,
      qrPayload,
      hmacSignature,
      status,
      isFreePass,
      checkedInAt,
      checkedInGate: checkedInAt ? event.gate : null,
      checkedInBy: checkedInAt ? staff._id : null,
    });
  }

  // Aarav's 4 tickets (Paid, Free, Pending hold, Used) matching My Tickets screen
  await issueTicket({
    user: aarav,
    event: proshow,
    ticketCode: "PE-8942-Campus",
    orderId: "order_Q8xP92mK",
    paymentId: "pay_Q8xP92mK",
    status: "valid",
  });
  await issueTicket({
    user: aarav,
    event: uxJam,
    ticketCode: "PE-5109-Campus",
    orderId: "free_5109_nitk",
    paymentId: "free_pass",
    status: "valid",
    isFreePass: true,
  });
  await issueTicket({
    user: aarav,
    event: hackverse,
    ticketCode: "PE-9014-Campus",
    orderId: "order_H7zT11wM",
    paymentId: null,
    status: "pending_hold",
  });
  await issueTicket({
    user: aarav,
    event: robowars,
    ticketCode: "PE-7721-Campus",
    orderId: "order_R2kM44pN",
    paymentId: "pay_R2kM44pN",
    status: "used",
    checkedInAt: fixtureDate("2026-03-14T14:15:00+05:30"),
  });

  // Attendees for Proshow (matching Admin Attendees table)
  await issueTicket({
    user: aanya,
    event: proshow,
    ticketCode: "PE-8492-XK",
    orderId: "order_P9kL22aB",
    paymentId: "pay_P9kL22aB",
    status: "used",
    checkedInAt: fixtureDate("2026-03-14T17:52:00+05:30", -4),
  });
  await issueTicket({
    user: karthik,
    event: proshow,
    ticketCode: "PE-8493-LM",
    orderId: "order_P9kL49qW",
    paymentId: "pay_P9kL49qW",
    status: "valid",
  });
  await issueTicket({
    user: sneha,
    event: proshow,
    ticketCode: "PE-8494-RT",
    orderId: "order_P9kM03zX",
    paymentId: "pay_P9kM03zX",
    status: "used",
    checkedInAt: fixtureDate("2026-03-14T18:04:00+05:30", -4),
  });
  await issueTicket({
    user: arjun,
    event: proshow,
    ticketCode: "PE-8495-VP",
    orderId: "order_P9kN18bC",
    paymentId: "pay_P9kN18bC",
    status: "pending_hold",
  });
  await issueTicket({
    user: diya,
    event: proshow,
    ticketCode: "PE-8496-JD",
    orderId: "order_P9kP44mN",
    paymentId: "pay_P9kP44mN",
    status: "valid",
  });
  await issueTicket({
    user: raghav,
    event: proshow,
    ticketCode: "PE-8497-QT",
    orderId: "order_P9kQ71kS",
    paymentId: "pay_P9kQ71kS",
    status: "used",
    checkedInAt: fixtureDate("2026-03-14T18:19:00+05:30", -4),
  });

  // Ticket on HackVerse for WRONG EVENT scanner test
  await issueTicket({
    user: karthik,
    event: hackverse,
    ticketCode: "PE-3301-HV",
    orderId: "order_HV3301",
    paymentId: "pay_HV3301",
    status: "valid",
  });

  // Paid-but-no-ticket order for Admin Dashboard re-verify card
  await Order.create({
    userId: kavya._id,
    eventId: proshow._id,
    amount: 499,
    status: "paid_unissued",
    razorpayOrderId: "order_R9mK41pQ",
    razorpayPaymentId: "pay_R9mK41pQ",
  });

  // Cancelled event payment history
  await Order.create([
    {
      userId: aarav._id,
      eventId: acousticCancelled._id,
      amount: 249,
      status: "paid",
      bookingStatus: "Cancelled",
      razorpayOrderId: "order_N7xL22aB",
      razorpayPaymentId: "pay_N7xL22aB",
    },
    {
      userId: diya._id,
      eventId: acousticCancelled._id,
      amount: 249,
      status: "paid",
      bookingStatus: "Cancelled",
      razorpayOrderId: "order_N7xL88cD",
      razorpayPaymentId: "pay_N7xL88cD",
    },
  ]);

  // Seed recent scan logs for Gate Scanner
  await ScanLog.create([
    {
      eventId: proshow._id,
      ticketCode: "PE-8497-QT",
      holderName: "Raghavendra Rao",
      department: "Civil",
      result: "VALID",
      message: "PE-8497-QT · Checked in at 6:19 PM IST",
      gate: "Gate 2",
      scannedBy: staff._id,
      scannedAt: fixtureDate("2026-03-14T18:19:00+05:30", -4),
    },
    {
      eventId: proshow._id,
      ticketCode: "PE-8492-XK",
      holderName: "Aanya Sharma",
      department: "CSE",
      result: "ALREADY_USED",
      message: "Already used at 5:52 PM IST",
      gate: "Gate 2",
      scannedBy: staff._id,
      scannedAt: fixtureDate("2026-03-14T18:12:00+05:30", -4),
    },
    {
      eventId: proshow._id,
      ticketCode: "PE-3301-HV",
      holderName: "Karthik Menon",
      department: "ECE",
      result: "WRONG_EVENT",
      message: "Ticket is for HackVerse 24h (LHC Block C)",
      gate: "Gate 2",
      scannedBy: staff._id,
      scannedAt: fixtureDate("2026-03-14T18:08:00+05:30", -4),
    },
    {
      eventId: proshow._id,
      ticketCode: "PE-0000-XX",
      holderName: "Unknown pass",
      department: "",
      result: "INVALID",
      message: "Signature verification failed. Do not admit.",
      gate: "Gate 2",
      scannedBy: staff._id,
      scannedAt: fixtureDate("2026-03-14T18:05:00+05:30", -4),
    },
  ]);

  console.log("[Passentry Seed] Seed complete.");
}
