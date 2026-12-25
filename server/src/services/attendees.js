import mongoose from "mongoose";

export function attendeePipeline({ eventId, status, search, demoCycleId }) {
  const pipeline = [
    {
      $match: demoCycleId
        ? { demoCycleId }
        : { demoSnapshot: { $exists: false } },
    },
  ];
  if (eventId && eventId !== "all")
    pipeline.push({
      $match: { eventId: new mongoose.Types.ObjectId(eventId) },
    });
  pipeline.push({ $sort: { createdAt: -1, _id: -1 } });
  for (const [from, localField, as] of [
    ["users", "userId", "user"],
    ["events", "eventId", "event"],
    ["orders", "orderId", "order"],
  ]) {
    pipeline.push(
      { $lookup: { from, localField, foreignField: "_id", as } },
      { $unwind: { path: "$" + as, preserveNullAndEmptyArrays: true } },
    );
  }
  if (demoCycleId)
    pipeline.push({
      $set: {
        event: { $ifNull: ["$demoSnapshot", "$event"] },
        status: { $ifNull: ["$demoSnapshot.ticketStatus", "$status"] },
      },
    });
  pipeline.push({
    $project: {
      ticketCode: 1,
      eventId: 1,
      checkedInAt: 1,
      department: "$user.department",
      email: "$user.email",
      name: "$user.name",
      eventTitle: "$event.title",
      paymentId: {
        $ifNull: ["$order.razorpayPaymentId", "$order.razorpayOrderId"],
      },
      status: {
        $switch: {
          branches: [
            { case: { $eq: ["$status", "used"] }, then: "checked_in" },
            { case: { $eq: ["$status", "cancelled"] }, then: "cancelled" },
            {
              case: { $eq: ["$status", "pending_hold"] },
              then: "pending_payment",
            },
            { case: { $lt: ["$event.endsAt", "$$NOW"] }, then: "no_show" },
          ],
          default: "paid",
        },
      },
    },
  });
  if (status && status !== "all") pipeline.push({ $match: { status } });
  if (search?.trim()) {
    const rx = new RegExp(
      search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    pipeline.push({
      $match: {
        $or: ["name", "email", "ticketCode", "paymentId"].map((field) => ({
          [field]: rx,
        })),
      },
    });
  }
  return pipeline;
}

export function csvCell(value) {
  const text = String(value ?? "");
  return (
    '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text.replace(/"/g, '""') + '"'
  );
}
