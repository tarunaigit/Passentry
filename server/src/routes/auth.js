import { asyncHandler } from "../middleware/http.js";
import { collegeEmail } from "../../../shared/email.mjs";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import {
  requireAuth,
  setAuthCookie,
  signAuthToken,
} from "../middleware/auth.js";

const router = Router();

function validatePassword(password) {
  return (
    typeof password === "string" &&
    password.length >= 8 &&
    /[a-zA-Z]/.test(password) &&
    /\d/.test(password)
  );
}

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const { name, email, phone, department, rollNumber, password } =
      req.body || {};
    if (!name || !email || !phone || !department || !password) {
      return res.status(400).json({ error: "All fields are required." });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (
      !collegeEmail(
        normalizedEmail,
        process.env.ALLOWED_EMAIL_DOMAIN || "example.edu",
      )
    ) {
      return res
        .status(400)
        .json({ error: "Only college emails are allowed." });
    }
    if (!validatePassword(password)) {
      return res
        .status(400)
        .json({
          error:
            "Password must be 8+ characters with at least one letter and one number.",
        });
    }
    const user = await User.create({
      name,
      email: normalizedEmail,
      phone,
      department,
      rollNumber,
      passwordHash: await bcrypt.hash(password, 10),
      role: "student",
    });
    setAuthCookie(res, signAuthToken(user));
    return res.status(201).json({ user: user.toJSON() });
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res
        .status(400)
        .json({ error: "Email and password are required." });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res
        .status(401)
        .json({ error: "Invalid college email or password." });
    }
    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok || user.suspended) {
      return res
        .status(401)
        .json({ error: "Invalid college email or password." });
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({ user: user.toJSON() });
  }),
);

router.post("/logout", (_req, res) => {
  res.clearCookie("passentry_token");
  return res.json({ ok: true });
});

router.post(
  "/logout-all",
  requireAuth,
  asyncHandler(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    res.clearCookie("passentry_token").json({ ok: true });
  }),
);

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: req.user.toJSON() });
});

export default router;
