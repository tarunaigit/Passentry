import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 100,
    },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    category: {
      type: String,
      required: true,
      enum: ["Tech", "Cultural", "Workshops", "Proshow", "Gaming", "Sports"],
    },
    venue: { type: String, required: true, trim: true },
    gate: { type: String, default: "Gate 2" },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    festDay: { type: String, enum: ["day1", "day2", "day3"], default: "day1" },
    capacity: { type: Number, required: true, min: 1, max: 10000 },
    bookedCount: { type: Number, default: 0, min: 0 },
    price: { type: Number, required: true, min: 0, max: 50000 },
    isDemo: Boolean,
    demoCycleId: String,
    registrationDeadline: Date,
    cancellationReason: String,
    cancelledAt: Date,
    status: {
      type: String,
      enum: ["Published", "Sold out", "Draft", "Completed", "Cancelled"],
      default: "Published",
    },
    posterUrl: { type: String, required: true },
    posterAlt: { type: String, default: "" },
    featured: { type: Boolean, default: false },
    assignedStaff: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    staffAssigned: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

eventSchema.virtual("seatsLeft").get(function () {
  if (this.status === "Cancelled" || this.status === "Sold out") return 0;
  return Math.max(0, this.capacity - this.bookedCount);
});

eventSchema.set("toJSON", { virtuals: true });

eventSchema.index({ status: 1, startsAt: 1 });
export const Event = mongoose.model("Event", eventSchema);
