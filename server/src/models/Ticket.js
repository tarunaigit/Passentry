import mongoose from "mongoose";

function issued() {
  return this.status === "valid" || this.status === "used";
}

const ticketSchema = new mongoose.Schema(
  {
    ticketCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    demoCycleId: String,
    demoSnapshot: mongoose.Schema.Types.Mixed,
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    qrPayload: { type: String, required: issued },
    hmacSignature: { type: String, required: issued },
    status: {
      type: String,
      enum: ["valid", "used", "pending_hold", "cancelled", "expired"],
      default: "valid",
    },
    isFreePass: { type: Boolean, default: false },
    checkedInAt: { type: Date, default: null },
    checkedInGate: { type: String, default: null },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true },
);

ticketSchema.index({ eventId: 1, status: 1 });
ticketSchema.index({ userId: 1 });
export const Ticket = mongoose.model("Ticket", ticketSchema);
