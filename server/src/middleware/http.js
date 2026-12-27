import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const text = z.string().trim().min(1).max(2000);
const email = z.email().max(254);
const password = z.string().min(1).max(72);
const size = z.number().int().min(2).max(100);
const participant = z.string().trim().min(1).max(254);
const positive = z.number().int().min(1).max(500000000);
const tier = z
  .object({
    from: z.number().int().min(1).max(100),
    mode: z.enum(["percent", "fixed"]),
    value: positive,
  })
  .refine((t) => t.mode !== "percent" || t.value <= 100);
const offer = z
  .object({
    title: text.max(100),
    description: z.string().trim().max(1000),
    kind: z.enum(["early", "group"]),
    active: z.boolean(),
    eventIds: z.array(id).min(1).max(500),
    startsAt: z.iso.datetime({ offset: true }),
    expiresAt: z.iso.datetime({ offset: true }),
    capPaise: positive.nullish(),
    ticketLimit: positive.nullish(),
    minSize: size.optional(),
    maxSize: size.optional(),
    tiers: z.array(tier).min(1).max(100),
  })
  .refine((o) => Date.parse(o.expiresAt) > Date.parse(o.startsAt), {
    path: ["expiresAt"],
  })
  .refine(
    (o) =>
      o.kind === "early"
        ? o.tiers.length === 1 && o.tiers[0].from === 1
        : !o.ticketLimit &&
          o.minSize <= o.maxSize &&
          o.tiers.every(
            (t, i) =>
              t.from >= o.minSize &&
              t.from <= o.maxSize &&
              (!i || t.from > o.tiers[i - 1].from),
          ),
    { path: ["tiers"] },
  );
const event = z.object({
  title: text.max(100),
  description: text,
  category: z.enum([
    "Tech",
    "Cultural",
    "Workshops",
    "Proshow",
    "Gaming",
    "Sports",
  ]),
  venue: text,
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  registrationDeadline: z.iso.datetime({ offset: true }).nullish(),
  capacity: z.number().int().min(1).max(10000),
  price: z
    .number()
    .nonnegative()
    .max(50000)
    .refine((v) => Math.round(v * 100) / 100 === v),
  status: z.enum(["Draft", "Published", "Sold out", "Completed"]).optional(),
  gate: text.optional(),
  assignedStaff: z.array(id).optional(),
  posterUrl: z
    .string()
    .regex(/^\/(uploads|posters|posters\/demo)\/[\w.-]+$/)
    .optional(),
});
const schemas = [
  [
    /^POST \/auth\/register$/,
    z.object({
      name: text.max(80),
      email,
      phone: text.max(30),
      department: text.max(40),
      rollNumber: z.string().max(40).optional(),
      password,
    }),
  ],
  [/^POST \/auth\/login$/, z.object({ email, password })],
  [
    /^POST \/orders\/create$/,
    z.object({
      eventId: id,
      demoCycleId: text.optional(),
      groupId: id.optional(),
      expectedPaise: z.number().int().nonnegative().optional(),
    }),
  ],
  [
    /^POST \/orders\/quote$/,
    z.object({ eventId: id, quantity: z.number().int().min(1).max(100) }),
  ],
  [/^POST \/groups\/lookup$/, z.object({ identifier: participant })],
  [
    /^POST \/groups$/,
    z.object({
      eventId: id,
      demoCycleId: text.optional(),
      participants: z.array(participant).min(1).max(99),
    }),
  ],
  [
    /^POST \/groups\/[^/]+\/respond$/,
    z.union([
      z.object({ accept: z.boolean() }).strict(),
      z.object({ withdraw: z.literal(true) }).strict(),
    ]),
  ],
  [/^(POST \/admin\/offers|PUT \/admin\/offers\/[^/]+)$/, offer],
  [
    /^PATCH \/admin\/users\/[^/]+\/status$/,
    z.object({ suspended: z.boolean() }).strict(),
  ],
  [/^PATCH \/admin\/offers\/[^/]+$/, z.object({ active: z.boolean() })],
  [
    /^POST \/admin\/offers\/resolve-duplicates$/,
    z.object({
      eventId: id,
      kind: z.enum(["early", "group"]),
      keepOfferId: id,
    }),
  ],
  [
    /^POST \/orders\/verify$/,
    z.object({
      razorpayOrderId: text,
      razorpayPaymentId: text,
      razorpaySignature: text,
    }),
  ],
  [
    /^POST \/scanner\/verify$/,
    z.object({ eventId: id, input: text, gate: text.optional() }),
  ],
  [
    /^POST \/events\/[^/]+\/cancel$/,
    z.object({ reason: text.max(500), confirmed: z.literal(true) }),
  ],
  [/^POST \/events\/?$/, event],
  [/^PUT \/events\/[^/]+$/, event.partial()],
];

export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

export function installSecurity(app) {
  const origins = (process.env.CORS_ORIGINS || process.env.APP_URL)
    .split(",")
    .map((v) => v.trim());
  const isDevLocalOrigin = (origin) =>
    process.env.NODE_ENV !== "production" &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || "");
  const isTrustedOrigin = (origin) =>
    origins.includes(origin) || isDevLocalOrigin(origin);
  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", "https://checkout.razorpay.com"],
          frameSrc: ["'self'", "https://*.razorpay.com"],
          connectSrc: ["'self'", "https://*.razorpay.com", ...origins],
          imgSrc: ["'self'", "data:", "blob:", "https://*.razorpay.com"],
          fontSrc: ["'self'", "data:"],
          upgradeInsecureRequests:
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
    }),
  );
  app.use(
    compression(),
    cors({
      origin: (origin, cb) => cb(null, !origin || isTrustedOrigin(origin)),
      credentials: true,
    }),
  );
  app.use("/api", (req, res, next) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.path !== "/payments/webhook" &&
      !isTrustedOrigin(req.get("origin"))
    ) {
      return res.status(403).json({ error: "Untrusted request origin." });
    }
    next();
  });
  const limiter = (limit) =>
    rateLimit({
      windowMs: 60000,
      limit,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "Too many requests. Please try again shortly." },
    });
  app.use(["/api/auth/login", "/api/auth/register"], limiter(12));
  app.use("/api/scanner/verify", limiter(90));
  app.use("/api/groups/lookup", limiter(100));
}

export function validateRequest(req, res, next) {
  const action = req.method + " " + req.path.toLowerCase().replace(/\/$/, "");
  const schema = schemas.find(([pattern]) => pattern.test(action))?.[1];
  if (schema) {
    const result = schema.safeParse(req.body);
    if (!result.success)
      return res
        .status(400)
        .json({
          error:
            "Check the following fields: " +
            result.error.issues.map((i) => i.path.join(".")).join(", "),
        });
    req.body = result.data;
  } else if (
    req.body &&
    Object.keys(req.body).length &&
    !["GET", "HEAD"].includes(req.method)
  ) {
    return res.status(400).json({ error: "Unexpected request fields." });
  }
  if (
    Object.values(req.query).some((v) => typeof v !== "string") ||
    (req.query.eventId &&
      req.query.eventId !== "all" &&
      !id.safeParse(req.query.eventId).success)
  ) {
    return res.status(400).json({ error: "Invalid query parameters." });
  }
  next();
}

export function validId(_req, res, next, value) {
  if (!id.safeParse(value).success)
    return res.status(400).json({ error: "Invalid record ID." });
  next();
}

export function handleError(err, req, res, next) {
  console.error(
    JSON.stringify({ method: req.method, path: req.path, error: err.name }),
  );
  if (res.headersSent) return next(err);
  const status =
    err.code === "LIMIT_FILE_SIZE"
      ? 413
      : err.code === 11000
        ? 409
        : err.name === "ValidationError" || err.name === "CastError"
          ? 400
          : err.status || 500;
  if (err.publicMessage)
    return res.status(status).json({ error: err.publicMessage });
  res
    .status(status)
    .json({
      error:
        status === 409
          ? "Record already exists."
          : status === 413
            ? "Request too large."
            : status === 400
              ? err.publicMessage || "Invalid request."
              : "The request could not be completed.",
    });
}
