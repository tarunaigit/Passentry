import { configureDemo } from "./services/demoFestival.js";
import app from "./app.js";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { bootstrapAdmin } from "./config/users.js";
import { expireHolds } from "./routes/orders.js";

const PORT = Number(process.env.PORT);
async function start() {
  try {
    await connectDatabase();
    await Promise.all(
      Object.values(mongoose.models).map((model) => model.init()),
    );
    await configureDemo();
    await bootstrapAdmin();
    await expireHolds();
    const cleanup = setInterval(
      () =>
        expireHolds().catch((err) =>
          console.error("[Passentry holds]", err.message),
        ),
      30000,
    ).unref();
    const server = app.listen(
      PORT,
      process.env.HOST ||
        (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
      () => {
        console.log(`[Passentry API] Listening on http://localhost:${PORT}`);
      },
    );
    const stop = () => {
      clearInterval(cleanup);
      server.close(() => disconnectDatabase().then(() => process.exit(0)));
      setTimeout(() => process.exit(1), 15000).unref();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  } catch (err) {
    console.error("[Passentry API] Failed to start:", err);
    process.exit(1);
  }
}

start();
