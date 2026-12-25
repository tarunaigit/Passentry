import crypto from "node:crypto";

async function request(path, options = {}) {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!/^rzp_(live|test)_/.test(key) || !secret)
    throw new Error("Razorpay keys are required.");
  const response = await fetch("https://api.razorpay.com/v1/" + path, {
    ...options,
    headers: {
      Authorization:
        "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
      "Content-Type": "application/json",
      ...options.headers,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Razorpay could not complete the request.");
  return response.json();
}

export async function createPaymentOrder(amountPaise) {
  const receipt = crypto.randomUUID();
  const order = await request("orders", {
    method: "POST",
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt }),
  });
  return order.id;
}

export function fetchPayment(id) {
  return request("payments/" + encodeURIComponent(id));
}
