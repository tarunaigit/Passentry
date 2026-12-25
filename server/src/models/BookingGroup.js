import mongoose from "mongoose";

const ref = (model) => ({
  type: mongoose.Schema.Types.ObjectId,
  ref: model,
  required: true,
});
const schema = new mongoose.Schema(
  {
    organizer: ref("User"),
    eventId: ref("Event"),
    demoCycleId: String,
    demoSnapshot: mongoose.Schema.Types.Mixed,
    members: [
      {
        _id: false,
        student: ref("User"),
        identifier: String,
        readAt: Date,
        response: {
          type: String,
          enum: ["pending", "confirmed", "declined"],
          default: "pending",
        },
      },
    ],
    cancelledByEvent: Boolean,
    state: {
      type: String,
      enum: ["inviting", "checkout", "booked", "cancelled", "expired"],
      default: "inviting",
    },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
  },
  { timestamps: true },
);
schema.index(
  { organizer: 1, eventId: 1 },
  {
    unique: true,
    partialFilterExpression: { state: { $in: ["inviting", "checkout"] } },
  },
);
schema.index({ "members.student": 1, state: 1 });
export const BookingGroup = mongoose.model("BookingGroup", schema);
