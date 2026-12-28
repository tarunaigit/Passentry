import { formatISTTime } from "../utils/time.js";
import { asyncHandler, validId } from "../middleware/http.js";
import { Router } from "express";
import { Types } from "mongoose";
import { Event } from "../models/Event.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { ScanLog } from "../models/ScanLog.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { verifyQrSignature } from "../utils/crypto.js";

const router = Router();
router.param("id", validId);

router.use(requireAuth, requireRole("staff", "admin"));

function staffScope(user) {
  return user.role === "staff" ? { assignedStaff: user._id } : {};
}

router.get(
  "/events",
  asyncHandler(async (req, res) => {
    const events = await Event.find({
      ...staffScope(req.user),
      status: { $in: ["Published", "Sold out", "Completed"] },
    })
      .select("-price")
      .sort({ featured: -1, startsAt: 1 });
    res.json({ events });
  }),
);

router.get(
  "/logs",
  asyncHandler(async (req, res) => {
    const { page = "1", limit = "10", eventId, result, q = "" } = req.query;
    const filter = {};
    if (eventId && eventId !== "all") {
      filter.eventId = new Types.ObjectId(eventId);
    }
    if (req.user.role === "staff") {
      const ids = await Event.distinct("_id", staffScope(req.user));
      if (filter.eventId && !ids.some((id) => id.equals(filter.eventId)))
        return res.sendStatus(403);
      if (!filter.eventId) filter.eventId = { $in: ids };
    }
    const hours = Number(req.query.hours);
    if ([1, 24, 168].includes(hours))
      filter.scannedAt = { $gte: new Date(Date.now() - hours * 3600000) };
    const direction = req.query.sort === "oldest" ? 1 : -1;
    if (q && String(q).trim()) {
      const rx = new RegExp(
        String(q)
          .trim()
          .replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
      filter.$or = [{ ticketCode: rx }, { holderName: rx }, { rollNumber: rx }];
    }

    const pageNum = Math.min(1000000, Math.max(1, parseInt(page, 10) || 1));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    // Keep all status counts available as the operator switches tabs.
    const [batch] = await ScanLog.aggregate([
      { $match: filter },
      { $sort: { scannedAt: direction, _id: direction } },
      {
        $facet: {
          counts: [{ $group: { _id: "$result", count: { $sum: 1 } } }],
          logs: [
            ...(result && result !== "all" ? [{ $match: { result } }] : []),
            { $skip: skip },
            { $limit: limitNum },
          ],
        },
      },
    ]);
    const logs = await ScanLog.populate(batch.logs, {
      path: "eventId",
      select: "title venue gate",
    });
    for (const log of logs)
      if (log.demoSnapshot) {
        const { _id, title, venue, gate, startsAt, endsAt } = log.demoSnapshot;
        log.eventId = { _id, title, venue, gate, startsAt, endsAt };
        delete log.demoSnapshot;
      }
    const counts = Object.fromEntries(
      batch.counts.map((row) => [row._id, row.count]),
    );
    counts.all = batch.counts.reduce((sum, row) => sum + row.count, 0);
    const total = Object.hasOwn(counts, result || "all")
      ? counts[result || "all"]
      : 0;

    return res.json({
      logs,
      counts,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  }),
);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const events = await Event.find({
      ...staffScope(req.user),
      status: { $in: ["Published", "Sold out", "Completed"] },
    })
      .select(
        "title venue gate startsAt endsAt status demoCycleId assignedStaff bookedCount capacity",
      )
      .populate("assignedStaff", "name")
      .sort({ gate: 1, startsAt: 1 })
      .lean();
    const eventId = { $in: events.map((event) => event._id) };
    const logScope = {
      $or: events.map((e) => ({
        eventId: e._id,
        demoCycleId: e.demoCycleId ?? null,
      })),
    };
    if (!events.length)
      return res.json({ now: new Date(), alerts: [], events: [] });
    const now = new Date();
    const [tickets, traffic, alerts] = await Promise.all([
      Ticket.aggregate([
        { $match: { eventId, status: { $in: ["valid", "used"] } } },
        {
          $group: {
            _id: "$eventId",
            issued: { $sum: 1 },
            entries: { $sum: { $cond: [{ $eq: ["$status", "used"] }, 1, 0] } },
          },
        },
      ]),
      ScanLog.aggregate([
        { $match: logScope },
        {
          $group: {
            _id: "$eventId",
            last: { $max: "$scannedAt" },
            scans: { $sum: 1 },
            pace: {
              $sum: {
                $cond: [{ $gte: ["$scannedAt", new Date(now - 60000)] }, 1, 0],
              },
            },
            recent: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ["$scannedAt", new Date(now - 1800000)] },
                      { $eq: ["$result", "VALID"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            duplicates: {
              $sum: { $cond: [{ $eq: ["$result", "ALREADY_USED"] }, 1, 0] },
            },
            invalid: {
              $sum: {
                $cond: [{ $in: ["$result", ["INVALID", "WRONG_EVENT"]] }, 1, 0],
              },
            },
          },
        },
      ]),
      ScanLog.find({ ...logScope, result: { $ne: "VALID" } })
        .sort({ scannedAt: -1 })
        .limit(4)
        .select("eventId result scannedAt message")
        .lean(),
    ]);
    const byEvent = (rows) =>
      new Map(rows.map((row) => [String(row._id), row]));
    const counts = byEvent(tickets);
    const rates = byEvent(traffic);
    res.json({
      now,
      alerts,
      events: events.map((event) => {
        const id = String(event._id);
        return {
          ...event,
          ...rates.get(id),
          entries: counts.get(id)?.entries || 0,
          issued: Math.max(event.bookedCount, counts.get(id)?.issued || 0),
        };
      }),
    });
  }),
);

router.get(
  "/status",
  asyncHandler(async (req, res) => {
    const { eventId } = req.query;
    const events = await Event.find({
      ...staffScope(req.user),
      status: { $in: ["Published", "Sold out", "Completed"] },
    })
      .select("-price")
      .sort({
        featured: -1,
        startsAt: 1,
      });
    const targetEvent = eventId
      ? events.find((e) => String(e._id) === eventId)
      : events[0];

    if (!targetEvent) {
      return res.json({
        event: null,
        checkedInCount: 0,
        totalTickets: 0,
        recentScans: [],
      });
    }

    const logScope = {
      eventId: targetEvent._id,
      demoCycleId: targetEvent.demoCycleId ?? null,
    };
    const [
      checkedInTickets,
      totalTickets,
      recentScans,
      scansPerMinute,
      rejectedCount,
    ] = await Promise.all([
      Ticket.countDocuments({ eventId: targetEvent._id, status: "used" }),
      Ticket.countDocuments({
        eventId: targetEvent._id,
        status: { $in: ["valid", "used"] },
      }),
      ScanLog.find(logScope).sort({ scannedAt: -1 }).limit(12),
      ScanLog.countDocuments({
        ...logScope,
        scannedAt: { $gte: new Date(Date.now() - 60000) },
      }),
      ScanLog.countDocuments({ ...logScope, result: { $ne: "VALID" } }),
    ]);

    return res.json({
      event: targetEvent.toJSON(),
      checkedInCount: checkedInTickets,
      totalTickets: Math.max(totalTickets, targetEvent.bookedCount),
      recentScans,
      scansPerMinute,
      rejectedCount,
    });
  }),
);

router.post(
  "/verify",
  asyncHandler(async (req, res) => {
    const { eventId, input, gate: requestedGate } = req.body || {};
    if (!eventId || !input) {
      return res
        .status(400)
        .json({ error: "Event and ticket code or QR payload are required." });
    }

    const assignedEvent = await Event.findOne({
      _id: eventId,
      ...staffScope(req.user),
    });
    if (!assignedEvent)
      return res.status(404).json({ error: "Assigned event not found." });

    const gate = requestedGate || assignedEvent.gate || "Gate 2";
    if (["Draft", "Cancelled"].includes(assignedEvent.status)) {
      return res
        .status(409)
        .json({ error: "Gate admission is closed for this event." });
    }
    let code = input.trim().toUpperCase();
    let providedSig;
    const isQr = input.trim().startsWith("{");
    if (isQr) {
      try {
        const parsed = JSON.parse(input);
        code = String(parsed.code || "")
          .trim()
          .toUpperCase();
        providedSig = parsed.sig;
      } catch {
        code = "";
      }
    }
    const ticket = await Ticket.findOne({ ticketCode: code })
      .populate("eventId")
      .populate("userId");
    const holderName = ticket?.userId?.name || "Unknown pass";
    const department = ticket?.userId?.department || "";
    const ticketCode = ticket?.ticketCode || code || "PE-0000-XX";
    async function buildPassMeta(pass, overrideStatus) {
      let passType = pass.isFreePass ? "Free Pass" : "Standard Pass";
      let groupTotal = null;
      let groupRemaining = null;
      if (pass.orderId) {
        const order = await Order.findById(pass.orderId)
          .select("quantity")
          .lean();
        if (order?.quantity > 1) {
          passType = `Group Pass (${order.quantity})`;
          groupTotal = order.quantity;
          const checkedInInGroup = await Ticket.countDocuments({
            orderId: pass.orderId,
            status: "used",
          });
          groupRemaining = Math.max(0, order.quantity - checkedInInGroup);
        }
      }
      const statusMap = {
        used: "Checked In",
        valid: "Not Checked In",
        cancelled: "Cancelled",
        expired: "Expired",
        pending_hold: "Pending Payment",
      };
      return {
        holderName: pass.userId?.name || holderName,
        department: pass.userId?.department || department,
        rollNumber: pass.userId?.rollNumber || "",
        eventName: pass.eventId?.title || "",
        venue: pass.eventId?.venue || "",
        passType,
        checkInStatus: overrideStatus || statusMap[pass.status] || "Unknown",
        ...(groupTotal !== null && { groupTotal, groupRemaining }),
      };
    }

    async function reject(result, title, message, pass, extra = {}) {
      const scanGate =
        result === "ALREADY_USED" ? pass?.checkedInGate || gate : gate;
      const log = await ScanLog.create({
        eventId: assignedEvent._id,
        demoCycleId: assignedEvent.demoCycleId,
        ticketCode,
        holderName,
        department,
        result,
        message,
        gate: scanGate,
        scannedBy: req.user._id,
      });
      const verifiedMeta = pass ? await buildPassMeta(pass, extra.checkInStatus) : {};
      return res.json({
        result,
        title,
        message,
        ticketCode,
        gate: scanGate,
        verified: Boolean(pass),
        log,
        ...verifiedMeta,
        ...(extra.previousCheckedInAt && {
          previousCheckedInAt: extra.previousCheckedInAt,
        }),
      });
    }

    if (
      !ticket ||
      (isQr && typeof providedSig !== "string") ||
      (isQr && !providedSig) ||
      !verifyQrSignature({
        ticketCode,
        eventId: ticket.eventId._id,
        userId: ticket.userId._id,
        hmacSignature: ticket.hmacSignature,
        providedSig,
      })
    ) {
      return reject(
        "INVALID",
        "INVALID / FORGED",
        "Signature verification failed. Do not admit.",
      );
    }
    if (ticket.status === "cancelled")
      return reject(
        "INVALID",
        "CANCELLED PASS",
        "Ticket cancelled. Do not admit.",
        ticket,
      );
    if (
      ticket.status === "expired" ||
      ticket.demoSnapshot ||
      ticket.demoCycleId !== ticket.eventId.demoCycleId
    ) {
      return reject(
        "INVALID",
        "EXPIRED PASS",
        "This pass belongs to a previous festival. Do not admit.",
        ticket,
      );
    }
    if (ticket.status === "pending_hold")
      return reject(
        "INVALID",
        "INVALID / FORGED",
        "Payment pending hold — ticket not active.",
        ticket,
      );
    if (!ticket.eventId._id.equals(assignedEvent._id)) {
      return reject(
        "WRONG_EVENT",
        "WRONG EVENT",
        `Ticket: ${ticket.eventId.title} (${ticket.eventId.venue}). Selected: ${assignedEvent.title} (${assignedEvent.venue}).`,
        ticket,
      );
    }
    const used = await Ticket.findOneAndUpdate(
      { _id: ticket._id, status: "valid" },
      {
        status: "used",
        checkedInAt: new Date(),
        checkedInGate: gate,
        checkedInBy: req.user._id,
      },
      { returnDocument: "after" },
    );
    if (!used) {
      const current = await Ticket.findById(ticket._id);
      if (current?.status !== "used")
        return reject(
          "INVALID",
          "INVALID PASS",
          "Ticket is no longer active.",
          ticket,
        );
      return reject(
        "ALREADY_USED",
        "ALREADY USED",
        "Already used at " + formatISTTime(current.checkedInAt),
        ticket,
        {
          checkInStatus: "Already Checked In",
          previousCheckedInAt: current.checkedInAt,
        },
      );
    }
    const message =
      ticketCode + " · Checked in at " + formatISTTime(used.checkedInAt);
    const rollNumber = ticket.userId.rollNumber;
    const verifiedMeta = await buildPassMeta(
      { ...ticket.toObject(), status: "used", eventId: ticket.eventId, userId: ticket.userId },
      "Checked In",
    );
    const log = await ScanLog.create({
      eventId: assignedEvent._id,
      demoCycleId: assignedEvent.demoCycleId,
      ticketCode,
      holderName,
      department,
      rollNumber,
      result: "VALID",
      message,
      gate,
      scannedBy: req.user._id,
    });
    res.json({
      result: "VALID",
      title: "VALID ENTRY",
      ticketCode,
      gate,
      verified: true,
      message,
      log,
      ...verifiedMeta,
    });
  }),
);

export default router;
