import "dotenv/config";
import mongoose from "mongoose";
import { z } from "zod";
import { collegeEmail } from "../../../shared/email.mjs";

const origin = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && value === url.origin;
  } catch {
    return false;
  }
}, "expected an HTTP(S) origin without a trailing slash");

const schema = z
  .object({
    NODE_ENV: z.enum(["production", "development", "test"]),
    DEMO_MODE: z.enum(["true", "false"]).optional(),
    DEMO_ROLLOVER: z.enum(["true", "false"]).optional(),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).optional(),
    PORT: z.coerce.number().int().min(1).max(65535),
    MONGODB_URI: z.string().refine((value) => {
      try {
        new mongoose.mongo.MongoClient(value);
        return true;
      } catch {
        return false;
      }
    }, "expected a valid MongoDB connection string"),
    JWT_SECRET: z.string().min(32),
    QR_HMAC_SECRET: z.string().min(32),
    APP_URL: origin,
    CORS_ORIGINS: z
      .string()
      .transform((value) => value.split(",").map((x) => x.trim()))
      .pipe(z.array(origin).min(1)),
    RAZORPAY_KEY_ID: z.string().regex(/^rzp_(live|test)_[A-Za-z0-9]+$/),
    RAZORPAY_KEY_SECRET: z.string().min(1),
    RAZORPAY_WEBHOOK_SECRET: z.string().min(1),
    ALLOWED_EMAIL_DOMAIN: z
      .string()
      .regex(/^(?:[\w-]+\.)+[a-z]{2,}$/i)
      .default("example.edu"),
    UPLOAD_DIR: z.string().trim().min(1),
    ADMIN_EMAIL: z.email().optional(),
    ADMIN_PASSWORD: z.string().min(12).optional(),
  })
  .superRefine((env, ctx) => {
    if (!env.CORS_ORIGINS.includes(env.APP_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "include APP_URL for same-origin submissions",
      });
    }
    if (env.JWT_SECRET === env.QR_HMAC_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["QR_HMAC_SECRET"],
        message: "use an independent signing secret",
      });
    }
    if (
      Boolean(env.ADMIN_EMAIL) !== Boolean(env.ADMIN_PASSWORD) ||
      (env.ADMIN_EMAIL &&
        !collegeEmail(env.ADMIN_EMAIL, env.ALLOWED_EMAIL_DOMAIN))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ADMIN_EMAIL"],
        message: "supply a permitted college email and ADMIN_PASSWORD together",
      });
    }
    if (env.NODE_ENV === "production" && !env.APP_URL.startsWith("https://")) {
      ctx.addIssue({
        code: "custom",
        path: ["APP_URL"],
        message: "production requires HTTPS",
      });
    }
  });

export function validateEnv() {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    throw Error(
      "Fix server configuration:\n" +
        result.error.issues
          .map((i) => "  " + i.path.join(".") + ": " + i.message)
          .join("\n"),
    );
  }
  return result.data;
}
