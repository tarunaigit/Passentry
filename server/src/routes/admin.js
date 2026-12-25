import { attendeePipeline, csvCell } from "../services/attendees.js";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { formatIST } from "../utils/time.js";
import { User } from "../models/User.js";
import { asyncHandler, validId } from "../middleware/http.js";
import { fetchPayment } from "../utils/razorpay.js";
import { settlePayment } from "../services/payments.js";
import { Router } from "express";
import { Event } from "../models/Event.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.param("id", validId);

router.use(requireAuth, requireRole("admin"));

router.get(
  "/staff",
  asyncHandler(async (_req, res) =>
    res.json({
      staff: await User.find({ role: "staff" })
        .select("name email")
        .sort({ name: 1 }),
    }),
  ),
);

router.get(
  "/activity",
  asyncHandler(async (req, res) => {
    const { eventId = "all" } = req.query;
    const filter = { status: { $in: ["valid", "used"] } };
    if (eventId !== "all") {
      if (typeof eventId !== "string" || !/^[a-f0-9]{24}$/i.test(eventId)) {
        return res.status(400).json({ error: "Invalid event ID." });
      }
      filter.eventId = eventId;
    }
    const tickets = await Ticket.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .limit(8)
      .select("userId eventId orderId status checkedInGate isFreePass")
      .populate("userId", "name rollNumber")
      .populate("eventId", "title")
      .populate("orderId", "amount pricing.perStudentPaise pricing.discount")
      .lean();
    const activity = tickets.map((ticket) => {
      const order = ticket.orderId;
      const pricing = order?.pricing;
      const discount = pricing?.discount;
      return {
        id: ticket._id,
        student: ticket.userId?.name,
        roll: ticket.userId?.rollNumber,
        event: ticket.eventId?.title,
        free: ticket.isFreePass,
        amount:
          pricing?.perStudentPaise != null
            ? pricing.perStudentPaise / 100
            : order?.amount,
        offer: discount?.title,
        offerKind: discount?.kind || null,
        percent: discount?.mode === "percent" ? discount.value : null,
        checkedIn: ticket.status === "used",
        gate: ticket.checkedInGate,
      };
    });
    res.set("Cache-Control", "no-store").json({ activity });
  }),
);

router.get(
  "/analytics",
  asyncHandler(async (req, res) => {
    const { eventId } = req.query;
    const allEvents = await Event.find().sort({ startsAt: 1 });
    const filteredEvents = allEvents.filter(
      (e) =>
        e.status !== "Cancelled" &&
        (!eventId || eventId === "all" || String(e._id) === eventId),
    );

    const eventIds = filteredEvents.map((e) => e._id);

    const [counts, paidOrders, unissuedOrders] = await Promise.all([
      Ticket.aggregate([
        {
          $match: {
            eventId: { $in: eventIds },
            status: { $in: ["valid", "used"] },
          },
        },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            noShows: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "valid"] },
                      {
                        $in: [
                          "$eventId",
                          filteredEvents
                            .filter((e) => e.endsAt <= new Date())
                            .map((e) => e._id),
                        ],
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Order.aggregate([
        {
          $match: {
            demoSnapshot: { $exists: false },
            eventId: { $in: eventIds },
            status: { $in: ["paid", "paid_unissued"] },
            amount: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: {
              event: "$eventId",
              day: {
                $dateToString: {
                  date: "$createdAt",
                  timezone: "Asia/Kolkata",
                  format: "%Y-%m-%d",
                },
              },
            },
            amount: { $sum: "$amount" },
            count: { $sum: { $ifNull: ["$pricing.quantity", 1] } },
          },
        },
      ]),
      Order.find({
        demoSnapshot: { $exists: false },
        status: "paid_unissued",
        bookingStatus: { $ne: "Cancelled" },
      })
        .populate("userId")
        .populate("eventId"),
    ]);

    const totalCapacity = filteredEvents.reduce(
      (sum, e) => sum + e.capacity,
      0,
    );
    const totalBooked = filteredEvents.reduce(
      (sum, e) => sum + e.bookedCount,
      0,
    );
    const seatsLeft = filteredEvents.reduce((sum, e) => sum + e.seatsLeft, 0);
    const totals = new Map();
    const dayCounts = new Map();
    const dayKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    for (const order of paidOrders) {
      const id = String(order._id.event);
      totals.set(id, (totals.get(id) || 0) + order.amount);
      const day = order._id.day;
      dayCounts.set(day, (dayCounts.get(day) || 0) + order.count);
    }
    const totalRevenue = paidOrders.reduce(
      (sum, order) => sum + order.amount,
      0,
    );
    const checkedInCount = counts.find((row) => row._id === "used")?.count || 0;
    const paidTicketCount = counts.reduce((sum, row) => sum + row.count, 0);
    const noShowCount = counts.reduce((sum, row) => sum + row.noShows, 0);
    const revenueByEvent = filteredEvents
      .filter((e) => e.price > 0)
      .map((e) => ({
        _id: e._id,
        title: e.title,
        revenue: totals.get(String(e._id)) || 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 4);
    const labels = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    });
    const dailyTrend = Array.from({ length: 6 }, (_, i) => {
      const day = new Date(Date.now() - (5 - i) * 86400000);
      return {
        label: labels.format(day),
        count: dayCounts.get(dayKey.format(day)) || 0,
      };
    });

    return res.json({
      kpis: {
        paidRegistrations: paidOrders.reduce((sum, row) => sum + row.count, 0),
        todayDelta: dailyTrend.at(-1).count,
        totalRevenue,
        seatsLeft,
        fillPercent:
          totalCapacity > 0
            ? Math.round((totalBooked / totalCapacity) * 100)
            : 0,
        checkedIn: checkedInCount,
        noShows: noShowCount,
        checkInPercent:
          paidTicketCount > 0
            ? Math.round((checkedInCount / paidTicketCount) * 100)
            : 0,
      },
      dailyTrend,
      revenueByEvent,
      events: allEvents.map((e) => e.toJSON()),
      unissuedOrders,
    });
  }),
);

router.get(
  "/attendees",
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Math.trunc(Number(req.query.page) || 1));
    const limit = Math.max(
      1,
      Math.min(100, Math.trunc(Number(req.query.limit) || 10)),
    );
    const [data] = await Ticket.aggregate([
      ...attendeePipeline(req.query),
      {
        $facet: {
          attendees: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          count: [{ $count: "total" }],
        },
      },
    ]);
    const total = data.count[0]?.total || 0;
    const event =
      req.query.eventId && req.query.eventId !== "all"
        ? await Event.findById(req.query.eventId)
        : null;
    const snapshot =
      event &&
      req.query.demoCycleId &&
      (await Ticket.findOne({
        eventId: event._id,
        demoCycleId: req.query.demoCycleId,
        demoSnapshot: { $exists: true },
      }).select("demoSnapshot"));
    res.json({
      event: snapshot?.demoSnapshot || event,
      attendees: data.attendees,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }),
);

router.get(
  "/attendees/export",
  asyncHandler(async (req, res) => {
    res.type("text/csv").attachment("passentry-attendees.csv");
    const labels = {
      paid: "Paid",
      checked_in: "Checked in",
      pending_payment: "Pending payment",
      cancelled: "Cancelled",
      no_show: "No-show",
    };
    async function* lines() {
      yield "Name,Department,Email,Event,Ticket Code,Payment ID,Status,Check-in Time (IST)\n";
      for await (const row of Ticket.aggregate(
        attendeePipeline(req.query),
      ).cursor()) {
        yield (
          [
            row.name,
            row.department,
            row.email,
            row.eventTitle,
            row.ticketCode,
            row.paymentId,
            labels[row.status],
            row.checkedInAt ? formatIST(row.checkedInAt) : "",
          ]
            .map(csvCell)
            .join(",") + "\n"
        );
      }
    }
    await pipeline(Readable.from(lines()), res);
  }),
);

router.post("/orders/:id/reverify", async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate("userId")
      .populate("eventId");
    if (!order) return res.status(404).json({ error: "Order not found." });

    if (order.demoSnapshot)
      return res.status(409).json({ error: "This festival has ended." });
    if (
      order.bookingStatus === "Cancelled" ||
      order.eventId?.status === "Cancelled"
    )
      return res.status(409).json({ error: "Event cancelled." });
    if (!["paid_unissued", "paid"].includes(order.status))
      return res
        .status(409)
        .json({ error: "A confirmed payment is required." });
    const payment = await fetchPayment(order.razorpayPaymentId);
    if (
      payment.order_id !== order.razorpayOrderId ||
      payment.status !== "captured"
    )
      return res.status(409).json({ error: "Payment has not been captured." });
    const result = await settlePayment(payment);
    if (!result.ticket)
      return res
        .status(409)
        .json({ error: "Captured payment is awaiting a seat." });
    return res.json({
      ok: true,
      message: "Payment verified and ticket issued.",
      ticket: result.ticket,
    });
  } catch {
    return res.status(502).json({ error: "Payment verification unavailable." });
  }
});

function bookingStatuses(order) {
  const s = order.status;
  const isFree = (order.amount || 0) === 0;
  let paymentStatus = "Pending";
  let bookingStatus = "Pending";
  if (s === "paid" || s === "paid_unissued") {
    paymentStatus = isFree ? "Free" : "Paid";
    bookingStatus = "Confirmed";
  } else if (s === "refunded") {
    paymentStatus = "Refunded";
    bookingStatus = "Cancelled";
  } else if (s === "refund_pending" || s === "refund_failed") {
    paymentStatus = "Refund Pending";
    bookingStatus = "Cancelled";
  } else if (s === "failed") {
    paymentStatus = "Failed";
    bookingStatus = "Cancelled";
  }
  return {
    paymentStatus,
    bookingStatus:
      order.eventId?.status === "Cancelled"
        ? "Cancelled"
        : order.bookingStatus || bookingStatus,
  };
}

router.get(
  "/bookings",
  asyncHandler(async (req, res) => {
    const {
      tab = "all",
      eventId = "all",
      category = "all",
      bookingStatus: bFilter = "all",
      paymentStatus: pFilter = "all",
      search = "",
    } = req.query;
    const page = Math.max(1, Math.trunc(Number(req.query.page) || 1));
    const limit = Math.max(
      1,
      Math.min(100, Math.trunc(Number(req.query.limit) || 10)),
    );

    const [orders, events, tickets] = await Promise.all([
      Order.find()
        .populate("userId", "name email department rollNumber phone")
        .populate("eventId", "title category venue startsAt price status")
        .sort({ createdAt: -1 })
        .lean(),
      Event.find().select("title category").sort({ startsAt: 1 }).lean(),
      Ticket.find().select("orderId ticketCode status checkedInAt").lean(),
    ]);

    const ticketsByOrder = new Map();
    for (const t of tickets) {
      const key = String(t.orderId);
      if (!ticketsByOrder.has(key)) ticketsByOrder.set(key, []);
      ticketsByOrder
        .get(key)
        .push({
          ticketCode: t.ticketCode,
          status: t.status,
          checkedInAt: t.checkedInAt,
        });
    }

    const totalOrders = orders.length;
    const enriched = orders.map((o, idx) => {
      if (o.demoSnapshot) o.eventId = o.demoSnapshot;
      const { paymentStatus, bookingStatus } = bookingStatuses(o);
      const shortId = `PE-${String(1000 + totalOrders - idx)}`;
      const oTickets = ticketsByOrder.get(String(o._id)) || [];
      const quantity = o.pricing?.quantity || oTickets.length || 1;
      return {
        _id: o._id,
        bookingCode: shortId,
        studentName: o.userId?.name || "Unknown Student",
        studentEmail: o.userId?.email || "",
        department: o.userId?.department || "",
        rollNumber: o.userId?.rollNumber || "",
        eventId: o.eventId?._id || null,
        archived: Boolean(o.demoSnapshot),
        demoCycleId: o.demoCycleId,
        eventStartsAt: o.eventId?.startsAt,
        eventTitle: o.eventId?.title || "Deleted Event",
        category: o.eventId?.category || "",
        quantity,
        createdAt: o.createdAt,
        amount: o.amount || 0,
        paymentStatus,
        bookingStatus,
        rawStatus: o.status,
        razorpayOrderId: o.razorpayOrderId,
        razorpayPaymentId: o.razorpayPaymentId,
        pricing: o.pricing || null,
        tickets: oTickets,
      };
    });

    const current = enriched.filter((r) => !r.archived);
    const confirmedRows = current.filter(
      (r) => r.bookingStatus === "Confirmed",
    );
    const cancelledRows = enriched.filter(
      (r) => r.bookingStatus === "Cancelled",
    );
    const summary = {
      totalBookings: current.length,
      totalValue: current.reduce((s, r) => s + r.amount, 0),
      confirmed: confirmedRows.length,
      totalRevenue: confirmedRows.reduce((s, r) => s + r.amount, 0),
      cancelled: current.filter((r) => r.bookingStatus === "Cancelled").length,
      allCount: enriched.length,
      paymentsCount: enriched.filter((r) => r.bookingStatus === "Confirmed")
        .length,
      cancellationsCount: cancelledRows.length,
    };

    const q = search.trim().toLowerCase();
    const filtered = enriched.filter((r) => {
      if (tab === "payments" && r.bookingStatus !== "Confirmed") return false;
      if (tab === "cancelled" && r.bookingStatus !== "Cancelled") return false;
      if (eventId !== "all" && String(r.eventId) !== String(eventId))
        return false;
      if (category !== "all" && r.category !== category) return false;
      if (bFilter !== "all" && r.bookingStatus !== bFilter) return false;
      if (pFilter !== "all" && r.paymentStatus !== pFilter) return false;
      if (q) {
        const hay =
          `${r.bookingCode} ${r.studentName} ${r.studentEmail} ${r.eventTitle} ${r.razorpayPaymentId || ""} ${r.razorpayOrderId || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (page - 1) * limit;
    res.json({
      summary,
      bookings: filtered.slice(start, start + limit),
      events,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }),
);

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const {
      role = "student",
      department = "all",
      status = "all",
      search = "",
    } = req.query;
    const page = Math.max(1, Math.trunc(Number(req.query.page) || 1));
    const limit = Math.max(
      1,
      Math.min(100, Math.trunc(Number(req.query.limit) || 10)),
    );

    const [allUsers, bookingCounts, events, scanCounts] = await Promise.all([
      User.find({ role: { $in: ["student", "staff"] } })
        .select(
          "name email department rollNumber phone role suspended createdAt",
        )
        .sort({ createdAt: -1 }),
      Order.aggregate([{ $group: { _id: "$userId", count: { $sum: 1 } } }]),
      Event.find({ status: { $ne: "Cancelled" } })
        .select("title gate assignedStaff")
        .lean(),
      Ticket.aggregate([
        { $match: { checkedInBy: { $ne: null } } },
        { $group: { _id: "$checkedInBy", count: { $sum: 1 } } },
      ]),
    ]);

    const bookingsMap = new Map(
      bookingCounts.map((b) => [String(b._id), b.count]),
    );
    const scansMap = new Map(scanCounts.map((s) => [String(s._id), s.count]));
    const gatesByStaff = new Map();
    const activeGateSet = new Set();
    for (const ev of events) {
      if (ev.gate) activeGateSet.add(ev.gate);
      for (const sid of ev.assignedStaff || []) {
        const k = String(sid);
        if (!gatesByStaff.has(k)) gatesByStaff.set(k, new Set());
        gatesByStaff.get(k).add(ev.gate || ev.title);
      }
    }

    const monthAgo = Date.now() - 30 * 86400000;
    const students = allUsers.filter((u) => u.role === "student");
    const gatekeepers = allUsers.filter((u) => u.role === "staff");

    const summary = {
      totalStudents: students.length,
      newThisMonth: students.filter(
        (u) => new Date(u.createdAt).getTime() >= monthAgo,
      ).length,
      activeStudents: students.filter((u) => !u.suspended).length,
      gatekeepers: gatekeepers.length,
      activeGates: activeGateSet.size,
      suspendedAccounts: allUsers.filter((u) => u.suspended).length,
    };

    const q = search.trim().toLowerCase();
    const source = role === "staff" ? gatekeepers : students;
    const filtered = source.filter((u) => {
      if (department !== "all" && u.department !== department) return false;
      if (status === "active" && u.suspended) return false;
      if (status === "suspended" && !u.suspended) return false;
      if (q) {
        const hay =
          `${u.name} ${u.email} ${u.rollNumber || ""} ${u.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (page - 1) * limit;
    const rows = filtered.slice(start, start + limit).map((u) => {
      const json = u.toJSON();
      return {
        ...json,
        suspended: !!u.suspended,
        bookingCount: bookingsMap.get(String(u._id)) || 0,
        assignedGates: Array.from(gatesByStaff.get(String(u._id)) || []),
        scanCount: scansMap.get(String(u._id)) || 0,
      };
    });

    res.json({
      summary,
      users: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }),
);

router.patch(
  "/users/:id/status",
  asyncHandler(async (req, res) => {
    const suspended = !!req.body?.suspended;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    if (user.role === "admin")
      return res
        .status(403)
        .json({ error: "Admin accounts cannot be suspended." });
    if (suspended && !user.suspended)
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.suspended = suspended;
    await user.save();
    res.json({ ok: true, user: user.toJSON() });
  }),
);

export default router;
