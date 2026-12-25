import jwt from "jsonwebtoken";
import { User } from "../models/User.js";

const JWT_SECRET = process.env.JWT_SECRET;

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      role: user.role,
      ver: user.tokenVersion,
    },
    JWT_SECRET,
    { expiresIn: "7d" },
  );
}

export function setAuthCookie(res, token) {
  res.cookie("passentry_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function extractToken(req) {
  return req.cookies?.passentry_token || null;
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (user && !user.suspended && payload.ver === user.tokenVersion)
      req.user = user;
  } catch {
    // Invalid or expired token treated as anonymous
  }
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res
        .status(401)
        .json({ error: "Authentication required. Please log in." });
    }
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || user.suspended || payload.ver !== user.tokenVersion) {
      return res
        .status(401)
        .json({ error: "Session expired. Please log in again." });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session token." });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: `Requires ${roles.join(" or ")} access.` });
    }
    next();
  };
}
