import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    demoCycleId: String,
    demoSnapshot: mongoose.Schema.Types.Mixed,
    amount: { type: Number, required: true, min: 0 },
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: "BookingGroup" },
    pricing: {
      type: new mongoose.Schema(
        {
          unitPaise: Number,
          quantity: Number,
          subtotalPaise: Number,
          savingsPaise: Number,
          totalPaise: Number,
          perStudentPaise: Number,
          discount: {
            type: new mongoose.Schema(
              {
                demoWindow: Boolean,
                offerId: { type: mongoose.Schema.Types.ObjectId, ref: "Offer" },
                title: String,
                kind: String,
                mode: String,
                value: Number,
                from: Number,
                capPaise: Number,
                expiresAt: Date,
                savingsPaise: Number,
              },
              { _id: false },
            ),
          },
        },
        { _id: false },
      ),
    },
    // Payment lifecycle stays independent of event cancellation.
    bookingStatus: { type: String, enum: ["Cancelled"] },
    status: {
      type: String,
      enum: [
        "pending_hold",
        "paid",
        "paid_unissued",
        "failed",
        "refund_pending",
        "refunded",
        "refund_failed",
      ],
      default: "pending_hold",
    },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    refundId: String,
    failedRefundIds: { type: [String], default: undefined },
    razorpaySignature: { type: String, default: null },
    holdExpiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

orderSchema.index(
  { userId: 1, eventId: 1, demoCycleId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["pending_hold", "paid"] } },
  },
);

orderSchema.index(
  { razorpayOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: { razorpayOrderId: { $type: "string" } },
  },
);
orderSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      amount: { $gt: 0 },
      razorpayPaymentId: { $type: "string" },
    },
  },
);
orderSchema.index({ eventId: 1, status: 1 });
orderSchema.index({ "pricing.discount.offerId": 1, status: 1 });

export const Order = mongoose.model("Order", orderSchema);
