import crypto from "crypto";

const QR_SECRET = process.env.QR_HMAC_SECRET;
const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET;

export function signQrPayload({ ticketCode, eventId, userId }) {
  const message = `${ticketCode}|${eventId}|${userId}`;
  const hmacSignature = crypto
    .createHmac("sha256", QR_SECRET)
    .update(message)
    .digest("hex");
  const qrPayload = JSON.stringify({
    v: 1,
    code: ticketCode,
    eid: String(eventId),
    uid: String(userId),
    sig: hmacSignature.slice(0, 24),
  });
  return { hmacSignature, qrPayload };
}

export function verifyQrSignature({
  ticketCode,
  eventId,
  userId,
  hmacSignature,
  providedSig,
}) {
  const expected = signQrPayload({ ticketCode, eventId, userId }).hmacSignature;
  if (hmacSignature && hmacSignature === expected) {
    if (!providedSig) return true;
    return providedSig === expected.slice(0, 24) || providedSig === expected;
  }
  return false;
}

export function computeRazorpaySignature(orderId, paymentId) {
  return crypto
    .createHmac("sha256", RAZORPAY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

export function verifyRazorpaySignature(orderId, paymentId, signature) {
  if (!orderId || !paymentId || !signature) return false;
  const expected = computeRazorpaySignature(orderId, paymentId);
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(signature, "utf8"),
    );
  } catch {
    return false;
  }
}

export function generateTicketCode() {
  const digits = crypto.randomInt(1000, 9999);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const suffix =
    chars[crypto.randomInt(0, chars.length)] +
    chars[crypto.randomInt(0, chars.length)];
  return `PE-${digits}-${suffix}`;
}
