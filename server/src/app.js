import { refreshDemoFestival } from "./services/demoFestival.js";
import { paymentWebhook } from "./routes/webhook.js";
import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import {
  asyncHandler,
  installSecurity,
  validateRequest,
  handleError,
} from "./middleware/http.js";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import authRoutes from "./routes/auth.js";
import eventsRoutes from "./routes/events.js";
import ordersRoutes from "./routes/orders.js";
import ticketsRoutes from "./routes/tickets.js";
import adminRoutes from "./routes/admin.js";
import scannerRoutes from "./routes/scanner.js";
import { adminOffers, listOffers } from "./routes/offers.js";
import groups from "./routes/groups.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.disable("x-powered-by");
if (process.env.TRUST_PROXY_HOPS)
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
app.use((req, res, next) => {
  const start = Date.now();
  const requestPath = req.path;
  res.on("finish", () =>
    console.log(
      JSON.stringify({
        method: req.method,
        path: requestPath,
        status: res.statusCode,
        ms: Date.now() - start,
      }),
    ),
  );
  next();
});
installSecurity(app);
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json", limit: "100kb" }),
  paymentWebhook,
);
app.use(express.json({ limit: "100kb" }));
app.use("/api", validateRequest);
app.use(cookieParser());
app.use("/api", asyncHandler(refreshDemoFestival));

const uploadsDir = path.resolve(process.env.UPLOAD_DIR);
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use(
  "/uploads",
  express.static(uploadsDir, {
    maxAge: "30d",
    immutable: true,
  }),
);

app.get("/api/health", async (_req, res) => {
  let ok = false;
  try {
    if (mongoose.connection.readyState === 1)
      ok = (await mongoose.connection.db.admin().ping()).ok === 1;
  } catch {}
  res
    .status(ok ? 200 : 503)
    .json({
      ok,
      service: "passentry-api",
      allowedEmailDomain: process.env.ALLOWED_EMAIL_DOMAIN || "example.edu",
      fest: "Elysium '26",
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/events", eventsRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/tickets", ticketsRoutes);
app.get("/api/offers", listOffers);
app.use("/api/admin/offers", adminOffers);
app.use("/api/groups", groups);
app.use("/api/admin", adminRoutes);
app.use("/api/scanner", scannerRoutes);
app.use(handleError);

// Serve built client in production if present
const clientDist = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (filePath.startsWith(path.join(clientDist, "posters") + path.sep))
          res.setHeader("Cache-Control", "public, max-age=3600");
        if (filePath.includes(path.sep + "assets" + path.sep))
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        if (
          filePath.endsWith("index.html") ||
          filePath.endsWith("sw.js") ||
          filePath.endsWith("sw-nav.js") ||
          filePath.endsWith("registerSW.js") ||
          filePath.endsWith("manifest.webmanifest")
        ) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        }
      },
    }),
  );
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

export default app;
