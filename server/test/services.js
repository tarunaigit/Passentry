import crypto from "node:crypto";

// CI deployment variables must not opt the isolated database into rollover.
delete process.env.VERCEL_ENV;
delete process.env.DEMO_ROLLOVER;

Object.assign(process.env, {
  DOTENV_CONFIG_PATH: process.platform === "win32" ? "NUL" : "/dev/null",
  CORS_ORIGINS: "http://localhost:5080",
  NODE_ENV: "test",
  DEMO_MODE: "false",
  ALLOWED_EMAIL_DOMAIN: "example.edu",
  APP_URL: "http://localhost:5080",
  RAZORPAY_KEY_ID: "rzp_test_verify",
  RAZORPAY_KEY_SECRET: crypto.randomBytes(32).toString("hex"),
  RAZORPAY_WEBHOOK_SECRET: crypto.randomBytes(32).toString("hex"),
  JWT_SECRET: crypto.randomBytes(32).toString("hex"),
  QR_HMAC_SECRET: crypto.randomBytes(32).toString("hex"),
});
const payments = new Map();
export function capture(order) {
  const id = "pay_" + crypto.randomUUID();
  payments.set(id, {
    id,
    order_id: order.razorpayOrderId,
    amount: Math.round(order.amount * 100),
    currency: "INR",
    status: "captured",
  });
  return id;
}
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://api.razorpay.com/v1/"))
    return nativeFetch(url, options);
  const path = String(url).split("/v1/")[1];
  if (path === "orders")
    return Response.json({ id: "order_" + crypto.randomUUID() });
  if (/^payments\/[^/]+$/.test(path) && payments.has(path.split("/")[1]))
    return Response.json(payments.get(path.split("/")[1]));
  throw Error("Unexpected payment service call: " + path);
};
