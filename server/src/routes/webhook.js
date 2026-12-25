import crypto from "node:crypto";
import { settlePayment, expireOrder } from "../services/payments.js";
import { Order } from "../models/Order.js";

export async function paymentWebhook(req, res, next) {
  if (!Buffer.isBuffer(req.body)) return res.sendStatus(400);
  const signature = req.get("x-razorpay-signature") || "";
  const mac = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(req.body)
    .digest();
  if (
    !/^[a-f0-9]{64}$/i.test(signature) ||
    !crypto.timingSafeEqual(mac, Buffer.from(signature, "hex"))
  ) {
    return res.sendStatus(401);
  }
  try {
    const { event, payload } = JSON.parse(req.body.toString("utf8"));
    if (event === "payment.failed" && payload.payment.entity.order_id) {
      const order = await Order.findOne({
        razorpayOrderId: payload.payment.entity.order_id,
        status: "pending_hold",
      });
      if (order) await expireOrder(order._id, true);
    }
    if (["payment.captured", "order.paid"].includes(event))
      await settlePayment(payload.payment.entity);
    res.sendStatus(200);
  } catch (error) {
    next(error);
  }
}
