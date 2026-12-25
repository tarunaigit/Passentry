import mongoose from "mongoose";
import sharp from "sharp";
import { asyncHandler, validId } from "../middleware/http.js";
import { problem } from "../services/offers.js";
import { releaseReservation } from "../services/payments.js";
import { BookingGroup } from "../models/BookingGroup.js";
import { randomUUID } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { Event } from "../models/Event.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});

const router = Router();
router.param("id", validId);

router.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (req.user?.role === "staff") return res.sendStatus(403);
    const {
      search = "",
      category = "All",
      festDay = "all",
      eventDate = "all",
      availability = "all",
      includeAllStatuses = "false",
      page = "1",
      limit = "12",
    } = req.query;

    const filter = {};
    if (includeAllStatuses !== "true" || req.user?.role !== "admin") {
      filter.status = { $in: ["Published", "Sold out", "Completed"] };
      if (req.query.view === "schedule") filter.status.$in.push("Cancelled");
    }
    if (req.query.view === "catalog" && !filter.status)
      filter.status = { $ne: "Cancelled" };
    if (category && category !== "All") {
      filter.category = { $in: String(category).split(",") };
    }
    if (typeof req.query.venue === "string" && req.query.venue)
      filter.venue = req.query.venue;
    if (req.query.maxPrice && Number.isFinite(Number(req.query.maxPrice))) {
      filter.price = { $lte: Number(req.query.maxPrice) };
    }
    if (eventDate !== "all") {
      const start = new Date(eventDate + "T00:00:00+05:30");
      const calendarDate = new Date(eventDate + "T00:00:00Z");
      if (
        typeof eventDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
        !Number.isFinite(start.getTime()) ||
        calendarDate.toISOString().slice(0, 10) !== eventDate
      ) {
        return res.status(400).json({ error: "Choose a valid event date." });
      }
      filter.startsAt = {
        $gte: start,
        $lt: new Date(start.getTime() + 86400000),
      };
    } else if (festDay && festDay !== "all") {
      filter.festDay = festDay;
    }
    if (availability === "free") {
      filter.price = 0;
    } else if (availability === "available") {
      filter.status = "Published";
      filter.$and = [
        {
          $or: [
            { registrationDeadline: null },
            { registrationDeadline: { $gt: new Date() } },
          ],
        },
      ];
      filter.$expr = { $lt: ["$bookedCount", "$capacity"] };
    }
    const discovery = req.query.view === "discovery";
    if (
      discovery &&
      req.query.includeFeatured !== "true" &&
      !search.trim() &&
      category === "All" &&
      festDay === "all" &&
      eventDate === "all" &&
      availability === "all"
    ) {
      filter.featured = { $ne: true };
    }
    if (search.trim()) {
      const rx = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
      filter.$or = [
        { title: rx },
        { venue: rx },
        { category: rx },
        { description: rx },
      ];
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));
    const skip = (pageNum - 1) * limitNum;

    if (["schedule", "catalog"].includes(req.query.view)) {
      const events = await Event.find(filter).sort({ startsAt: 1, _id: 1 });
      return res.json({ events });
    }

    const visibleHighlights = {
      status: { $in: ["Published", "Sold out", "Completed"] },
    };
    const order = { startsAt: 1, _id: 1 };
    const sort = ["price_asc", "price_desc"].includes(req.query.sortBy)
      ? { price: req.query.sortBy === "price_asc" ? 1 : -1, ...order }
      : order;
    const pageQuery =
      discovery && req.query.sortBy === "seats_desc"
        ? Event.aggregate([
            { $match: filter },
            {
              $addFields: {
                seatsLeft: {
                  $cond: [
                    { $in: ["$status", ["Cancelled", "Sold out"]] },
                    0,
                    { $max: [0, { $subtract: ["$capacity", "$bookedCount"] }] },
                  ],
                },
              },
            },
            { $sort: { seatsLeft: -1, ...order } },
            { $skip: skip },
            { $limit: limitNum },
          ]).then((rows) => rows.map((row) => Event.hydrate(row)))
        : Event.find(filter)
            .sort(discovery ? sort : { featured: -1, startsAt: 1 })
            .skip(skip)
            .limit(limitNum);
    const [events, total, upcomingEvents, counts, days] = await Promise.all([
      pageQuery,
      Event.countDocuments(filter),
      Event.find({
        status: { $in: ["Published", "Sold out"] },
        endsAt: { $gte: new Date() },
      })
        .sort({ featured: -1, startsAt: 1 })
        .limit(5),
      discovery
        ? Event.aggregate([
            { $match: visibleHighlights },
            {
              $group: {
                _id: null,
                venues: { $addToSet: "$venue" },
                maxPrice: { $max: "$price" },
                firstStart: { $min: "$startsAt" },
                lastEnd: { $max: "$endsAt" },
                total: { $sum: 1 },
                free: { $sum: { $cond: [{ $eq: ["$price", 0] }, 1, 0] } },
                seats: {
                  $sum: {
                    $cond: [
                      { $eq: ["$status", "Published"] },
                      { $subtract: ["$capacity", "$bookedCount"] },
                      0,
                    ],
                  },
                },
              },
            },
          ])
        : [],
      discovery
        ? Event.aggregate([
            { $match: visibleHighlights },
            {
              $group: {
                _id: {
                  $dateToString: {
                    date: "$startsAt",
                    format: "%Y-%m-%d",
                    timezone: "Asia/Kolkata",
                  },
                },
              },
            },
            { $sort: { _id: 1 } },
          ])
        : [],
    ]);
    const featuredEvents =
      discovery && !upcomingEvents.length
        ? await Event.find(visibleHighlights)
            .sort({ featured: -1, endsAt: -1, _id: 1 })
            .limit(5)
        : upcomingEvents;

    return res.json({
      events: events.map((e) => e.toJSON()),
      featured: featuredEvents[0] || null,
      featuredEvents,
      overview: counts[0] || { total: 0, free: 0, seats: 0 },
      eventDates: days.map((day) => day._id),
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
  "/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (req.user?.role === "staff") return res.sendStatus(403);
    const event = await Event.findById(req.params.id);
    if (!event || (event.status === "Draft" && req.user?.role !== "admin")) {
      return res.status(404).json({ error: "Event not found." });
    }
    const activeOrder = req.user
      ? await Order.findOne({
          eventId: event._id,
          userId: req.user._id,
          status: "pending_hold",
          holdExpiresAt: { $gt: new Date() },
        })
      : null;
    return res.json({ event: event.toJSON(), activeOrder });
  }),
);

router.post(
  "/upload-poster",
  requireAuth,
  requireRole("admin"),
  upload.single("poster"),
  asyncHandler(async (req, res) => {
    const data = req.file?.buffer;
    if (!data)
      return res
        .status(400)
        .json({ error: "Select a JPEG, PNG or WebP poster." });
    const filename = "poster_" + randomUUID() + ".webp";
    const image = sharp(data, { limitInputPixels: 32_000_000 });
    let output;
    try {
      const metadata = await image.metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format))
        throw Error("Unsupported image");
      output = await image
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      return res
        .status(400)
        .json({ error: "Invalid JPEG, PNG or WebP image." });
    }
    await fs.promises.writeFile(
      path.join(process.env.UPLOAD_DIR, filename),
      output,
    );
    res.json({ url: "/uploads/" + filename, filename: req.file.originalname });
  }),
);

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const {
      title,
      description,
      category,
      venue,
      startsAt,
      endsAt,
      registrationDeadline,
      capacity,
      price,
      status,
      posterUrl,
      gate,
      staffAssigned,
    } = req.body || {};

    if (!title || title.trim().length < 3 || title.trim().length > 100) {
      return res
        .status(400)
        .json({ error: "Title must be between 3 and 100 characters." });
    }
    if (!description || !category || !venue || !startsAt || !endsAt) {
      return res
        .status(400)
        .json({ error: "All required event fields must be provided." });
    }
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return res
        .status(400)
        .json({ error: "End time must be after the start time." });
    }
    if (start.getTime() < Date.now()) {
      return res
        .status(400)
        .json({ error: "Start time cannot be in the past." });
    }
    const capNum = Number(capacity);
    const priceNum = Number(price);
    if (Number.isNaN(capNum) || capNum < 1 || capNum > 10000) {
      return res
        .status(400)
        .json({ error: "Capacity must be between 1 and 10,000." });
    }
    if (Number.isNaN(priceNum) || priceNum < 0) {
      return res.status(400).json({ error: "Price must be 0 or greater." });
    }

    const parsedDeadline = registrationDeadline
      ? new Date(registrationDeadline)
      : undefined;
    if (parsedDeadline && !Number.isFinite(parsedDeadline.getTime())) {
      return res
        .status(400)
        .json({ error: "Enter a valid registration deadline." });
    }
    const event = await Event.create({
      title: title.trim(),
      description: description.trim(),
      category,
      venue: venue.trim(),
      gate: gate || "Gate 2",
      startsAt: start,
      endsAt: end,
      ...(parsedDeadline ? { registrationDeadline: parsedDeadline } : {}),
      capacity: capNum,
      price: priceNum,
      status: status === "Draft" ? "Draft" : "Published",
      posterUrl: posterUrl || "/posters/concert.jpg",
      posterAlt: `${title.trim()} at ${venue.trim()}`,
      assignedStaff: req.body.assignedStaff || [],
      staffAssigned: req.body.assignedStaff?.length || 0,
      createdBy: req.user._id,
    });

    return res.status(201).json({ event: event.toJSON() });
  }),
);

router.put(
  "/:id",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: "Event not found." });

    const {
      title,
      description,
      category,
      venue,
      startsAt,
      endsAt,
      registrationDeadline,
      capacity,
      price,
      status,
      posterUrl,
      gate,
      staffAssigned,
    } = req.body || {};

    if (event.status === "Cancelled" || status === "Cancelled")
      throw problem("Cancelled events cannot be edited.");
    if (req.body.assignedStaff) {
      event.assignedStaff = req.body.assignedStaff;
      event.staffAssigned = event.assignedStaff.length;
    }
    if (title !== undefined) {
      if (title.trim().length < 3 || title.trim().length > 100) {
        return res
          .status(400)
          .json({ error: "Title must be between 3 and 100 characters." });
      }
      event.title = title.trim();
    }
    if (description !== undefined) event.description = description.trim();
    if (category !== undefined) event.category = category;
    if (venue !== undefined) event.venue = venue.trim();
    if (gate !== undefined) event.gate = gate;
    const start = startsAt === undefined ? event.startsAt : new Date(startsAt);
    const end = endsAt === undefined ? event.endsAt : new Date(endsAt);
    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      return res
        .status(400)
        .json({ error: "End time must be after the start time." });
    }
    if (startsAt !== undefined) event.startsAt = start;
    if (endsAt !== undefined) event.endsAt = end;
    if (registrationDeadline !== undefined) {
      if (!registrationDeadline) {
        event.registrationDeadline = undefined;
      } else {
        const dl = new Date(registrationDeadline);
        if (!Number.isFinite(dl.getTime())) {
          return res
            .status(400)
            .json({ error: "Enter a valid registration deadline." });
        }
        event.registrationDeadline = dl;
      }
    }
    if (capacity !== undefined) {
      const capNum = Number(capacity);
      if (capNum < event.bookedCount || capNum > 10000) {
        return res.status(400).json({
          error: `Capacity must be between ${event.bookedCount} (seats booked) and 10,000.`,
        });
      }
      event.capacity = capNum;
    }
    if (price !== undefined) {
      const priceNum = Number(price);
      if (Number.isNaN(priceNum) || priceNum < 0) {
        return res.status(400).json({ error: "Price must be 0 or greater." });
      }
      event.price = priceNum;
    }
    if (posterUrl) event.posterUrl = posterUrl;
    if (staffAssigned !== undefined)
      event.staffAssigned = Number(staffAssigned) || event.staffAssigned;
    if (status !== undefined) {
      event.status = status;
    } else if (
      event.bookedCount >= event.capacity &&
      event.status === "Published"
    ) {
      event.status = "Sold out";
    }

    if (event.status === "Sold out" && event.capacity > event.bookedCount)
      event.status = "Published";
    event.$where = {
      demoCycleId: event.demoCycleId ?? null,
      bookedCount: event.bookedCount,
      status: { $ne: "Cancelled" },
    };
    try {
      await event.save();
    } catch (error) {
      if (error.name !== "DocumentNotFoundError") throw error;
      return res
        .status(409)
        .json({
          error:
            "Registration changed. Refresh the event before editing again.",
        });
    }
    return res.json({ event: event.toJSON() });
  }),
);

router.post(
  "/:id/cancel",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const event = await mongoose.connection.transaction(async (session) => {
      const event = await Event.findById(req.params.id).session(session);
      if (!event) throw problem("Event not found.", 404);
      const cancelledAt = new Date();
      if (
        ["Cancelled", "Completed"].includes(event.status) ||
        event.startsAt <= cancelledAt
      ) {
        throw problem("Only upcoming events can be cancelled.");
      }
      const eventId = event._id;
      event.set({
        status: "Cancelled",
        cancellationReason: reason,
        cancelledAt,
      });
      await event.save({ session });
      const holds = await Order.find({
        eventId,
        status: "pending_hold",
      }).session(session);
      for (const hold of holds) await releaseReservation(hold, session);
      await Order.updateMany(
        {
          eventId,
          demoSnapshot: { $exists: false },
          status: { $in: ["pending_hold", "paid", "paid_unissued"] },
        },
        { bookingStatus: "Cancelled", holdExpiresAt: null },
        { session },
      );
      await BookingGroup.updateMany(
        {
          eventId,
          demoSnapshot: { $exists: false },
          state: { $in: ["inviting", "checkout", "booked"] },
        },
        { state: "cancelled", cancelledByEvent: true },
        { session },
      );
      await Ticket.updateMany(
        { eventId, status: { $in: ["valid", "used"] } },
        { status: "cancelled" },
        { session },
      );
      return Event.findById(eventId).session(session);
    });
    res.json({ event, message: "Event cancelled." });
  }),
);

export default router;
