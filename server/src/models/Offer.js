import mongoose from "mongoose";

const discount = {
  mode: { type: String, enum: ["percent", "fixed"], required: true },
  value: { type: Number, required: true, min: 1 },
};
const schema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: String,
    kind: { type: String, enum: ["early", "group"], required: true },
    eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    active: Boolean,
    capPaise: Number,
    ticketLimit: Number,
    minSize: Number,
    maxSize: Number,
    tiers: [{ _id: false, from: Number, ...discount }],
    // A write serializes quota checks across all events sharing this offer.
    demoHistory: {
      type: [
        {
          _id: false,
          cycleId: String,
          startsAt: Date,
          expiresAt: Date,
          ticketLimit: Number,
          redeemed: Number,
          reservations: Number,
        },
      ],
      select: false,
      default: undefined,
    },
    demoWindow: {
      type: new mongoose.Schema(
        {
          cycleId: String,
          startsAt: Date,
          expiresAt: Date,
          reservations: Number,
          redeemed: Number,
        },
        { _id: false },
      ),
    },
    reservations: { type: Number, default: 0 },
    redeemed: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
    archivedAt: Date,
  },
  { timestamps: true },
);
schema.index({ eventIds: 1, active: 1, expiresAt: 1 });
export const Offer = mongoose.model("Offer", schema);
