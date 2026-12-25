import { formatIST } from "../utils/time.js";
import { asyncHandler, validId } from "../middleware/http.js";
import { Router } from "express";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { Ticket } from "../models/Ticket.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.param("id", validId);
router.use(requireAuth, requireRole("student"));

router.get(
  "/my",
  asyncHandler(async (req, res) => {
    const tickets = await Ticket.find({
      userId: req.user._id,
      status: { $ne: "cancelled" },
    })
      .populate("eventId")
      .populate("orderId")
      .populate("userId")
      .sort({ createdAt: -1 });

    const passes = tickets.map((ticket) => {
      const pass = ticket.toJSON();
      if (ticket.demoSnapshot) pass.eventId = ticket.demoSnapshot;
      if (ticket.status === "expired" || ticket.status === "pending_hold") {
        delete pass.qrPayload;
        delete pass.hmacSignature;
      }
      if (
        ticket.orderId?.groupId &&
        !req.user._id.equals(ticket.orderId.userId)
      ) {
        pass.orderId = { groupMember: true, status: ticket.orderId.status };
      }
      return pass;
    });
    return res.json({ tickets: passes });
  }),
);

router.get(
  "/:id/pdf",
  asyncHandler(async (req, res) => {
    const ticket = await Ticket.findOne({
      _id: req.params.id,
      userId: req.user._id,
      status: { $in: ["valid", "used"] },
    })
      .populate("eventId")
      .populate("orderId")
      .populate("userId");

    if (!ticket || ticket.demoSnapshot)
      return res.status(404).json({ error: "Ticket not found." });

    const qrDataUrl = await QRCode.toDataURL(ticket.qrPayload, {
      width: 240,
      margin: 1,
      color: { dark: "#1A1B23", light: "#FFFFFF" },
    });
    const qrBuffer = Buffer.from(qrDataUrl.split(",")[1], "base64");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${ticket.ticketCode}.pdf"`,
    );

    const doc = new PDFDocument({ size: "A5", margin: 32 });
    for (const [weight, style] of [
      [400, "Regular"],
      [700, "Bold"],
    ]) {
      const font = new URL(
        `../../assets/fonts/SpaceMono-${style}.ttf`,
        import.meta.url,
      );
      doc.registerFont(`SpaceMono-${weight}`, fileURLToPath(font));
    }
    doc.pipe(res);

    doc.rect(0, 0, doc.page.width, 72).fill("#4D3088");
    doc
      .fillColor("#FFFFFF")
      .fontSize(20)
      .font("SpaceMono-700")
      .text(
        "Passentry · Elysium " +
          new Date(ticket.eventId.startsAt).toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
          }),
        32,
        24,
      );

    doc
      .fillColor("#1A1B23")
      .fontSize(18)
      .font("SpaceMono-700")
      .text(ticket.eventId?.title || "Event Pass", 32, 96);
    doc
      .fillColor("#444655")
      .fontSize(11)
      .font("SpaceMono-400")
      .text(
        `${formatIST(ticket.eventId?.startsAt || new Date())}  |  ${ticket.eventId?.venue || "Campus"} (${ticket.eventId?.gate || "Gate 2"})`,
        32,
        doc.y + 4,
      );

    const qrTop = doc.y + 16;
    doc.image(qrBuffer, 32, qrTop, { width: 150 });

    doc
      .fillColor("#1A1B23")
      .fontSize(15)
      .font("SpaceMono-700")
      .text(ticket.ticketCode, 200, qrTop + 8);
    doc
      .fillColor("#444655")
      .fontSize(10)
      .font("SpaceMono-400")
      .text(`Holder: ${ticket.userId?.name || req.user.name}`, 200, doc.y + 8);
    doc.text(
      `Department: ${ticket.userId?.department || req.user.department}${ticket.userId?.rollNumber ? " (" + ticket.userId.rollNumber + ")" : ""}`,
      200,
      doc.y + 4,
    );
    if (ticket.orderId?.groupId) {
      doc.text("Group admission (1 student)", 200, doc.y + 4);
    } else {
      doc.text(
        `Order: ${ticket.orderId?.razorpayOrderId || "Direct"}`,
        200,
        doc.y + 4,
      );
      doc.text(
        `Amount: ${ticket.isFreePass || ticket.orderId?.amount === 0 ? "Free pass" : `INR ${ticket.orderId?.amount}`}`,
        200,
        doc.y + 4,
      );
    }
    doc.text(`Status: ${ticket.status.toUpperCase()}`, 200, doc.y + 4);

    const divider = Math.max(qrTop + 150, doc.y) + 20;
    doc
      .moveTo(32, divider)
      .lineTo(doc.page.width - 32, divider)
      .stroke("#C4C5D7");
    doc
      .fillColor("#444655")
      .fontSize(9)
      .text(
        "HMAC-SHA256 signed QR pass. Valid for one gate check-in only. Present your student ID alongside this ticket.",
        32,
        divider + 12,
        { width: doc.page.width - 64 },
      );

    doc.end();
  }),
);

export default router;
