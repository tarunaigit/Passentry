import mongoose from "mongoose";

const scanLogSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    demoCycleId: String,
    demoSnapshot: mongoose.Schema.Types.Mixed,
    ticketCode: { type: String, required: true },
    holderName: { type: String, default: "Unknown pass" },
    department: { type: String, default: "" },
    rollNumber: String,
    result: {
      type: String,
      enum: ["VALID", "ALREADY_USED", "WRONG_EVENT", "INVALID"],
      required: true,
    },
    message: { type: String, default: "" },
    gate: { type: String, default: "Gate 2" },
    scannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    scannedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

scanLogSchema.index({ eventId: 1, scannedAt: -1 });
export const ScanLog = mongoose.model("ScanLog", scanLogSchema);
