import { demoBinary } from "./demo-binary.js";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const dbDir = process.env.DEMO_DB_DIR
  ? path.resolve(process.env.DEMO_DB_DIR)
  : path.join(rootDir, ".demo-db");
const uploadsDir = path.join(dbDir, "uploads");

fs.mkdirSync(dbDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

// Separate local development environment — never reads or modifies server/.env.
process.env.DOTENV_CONFIG_PATH =
  process.platform === "win32" ? "NUL" : "/dev/null";
process.env.NODE_ENV = "development";
process.env.DEMO_MODE = "true";
process.env.PORT = process.env.DEMO_PORT || "5080";
process.env.APP_URL = process.env.DEMO_APP_URL || "http://localhost:5173";
process.env.CORS_ORIGINS =
  process.env.DEMO_CORS_ORIGINS ||
  "http://localhost:5173,http://127.0.0.1:5173";
// Persist local signing keys across restarts without sharing them with deployed servers.
const keyDir = process.env.DEMO_DB_DIR
  ? dbDir
  : path.join(rootDir, ".demo-local");
fs.mkdirSync(keyDir, { recursive: true });
const keyFile = path.join(keyDir, "signing.json");
const secret = () => randomBytes(32).toString("hex");
if (!fs.existsSync(keyFile)) {
  fs.writeFileSync(keyFile, JSON.stringify({ jwt: secret(), qr: secret() }), {
    flag: "wx",
    mode: 0o600,
  });
}
const keys = JSON.parse(fs.readFileSync(keyFile, "utf8"));
process.env.JWT_SECRET = keys.jwt;
process.env.QR_HMAC_SECRET = keys.qr;
process.env.RAZORPAY_KEY_ID =
  process.env.DEMO_RAZORPAY_KEY_ID || "rzp_test_LocalDemoDevKey";
process.env.RAZORPAY_KEY_SECRET =
  process.env.DEMO_RAZORPAY_KEY_SECRET || secret();
process.env.RAZORPAY_WEBHOOK_SECRET =
  process.env.DEMO_RAZORPAY_WEBHOOK_SECRET || secret();
process.env.ALLOWED_EMAIL_DOMAIN = "example.edu";
process.env.UPLOAD_DIR = uploadsDir;

console.log("Starting persistent local demo MongoDB replica set at:", dbDir);
const mongo = await MongoMemoryReplSet.create({
  replSet: {
    count: 1,
    name: "passentry-demo",
    storageEngine: "wiredTiger",
  },
  instanceOpts: [
    {
      dbPath: dbDir,
      port: Number(process.env.DEMO_MONGO_PORT || 27018),
    },
  ],
  binary: demoBinary,
});

const uri = mongo.getUri("passentry_demo_dev");
process.env.MONGODB_URI = uri;

const { connectDatabase, disconnectDatabase } =
  await import("../src/config/db.js");
const { User } = await import("../src/models/User.js");
const { Event } = await import("../src/models/Event.js");
const { default: app } = await import("../src/app.js");

await connectDatabase();

// Provision local demo accounts if missing (never touches any real DB).
async function ensureDemoUsers() {
  const accounts = [
    {
      name: "Demo Admin",
      email: "admin@example.edu",
      role: "admin",
      rollNumber: "ADM-001",
      department: "CSE",
      phone: "9000000001",
    },
    {
      name: "Demo Gatekeeper",
      email: "gate@example.edu",
      role: "staff",
      rollNumber: "STF-001",
      department: "CSE",
      phone: "9000000002",
      assignedGates: ["Gate 1", "Gate 2", "Gate 3"],
    },
    {
      name: "Demo Student",
      email: "student@example.edu",
      role: "student",
      rollNumber: "2024CS001",
      department: "CSE",
      phone: "9000000003",
    },
  ];
  const passwordHash = await bcrypt.hash("DemoPass123!", 10);
  for (const acc of accounts) {
    const exists = await User.exists({ email: acc.email });
    if (!exists) await User.create({ ...acc, passwordHash });
  }
}

await ensureDemoUsers();

// Idempotently seed the 15 demo events (offers are admin-managed only).
execFileSync(
  process.execPath,
  [path.join(rootDir, "server/scripts/seed-demo.js")],
  {
    cwd: rootDir,
    env: { ...process.env, MONGODB_URI: uri },
    stdio: "inherit",
  },
);

const count = await Event.countDocuments({ isDemo: true });
const port = Number(process.env.PORT);
const server = app.listen(port, "127.0.0.1", () => {
  console.log(`\nLocal demo backend running on http://localhost:${port}`);
  console.log(`Database persisted at: ${dbDir} (${count} demo events ready)`);
  console.log("\nDemo test logins (isolated dev DB only):");
  console.log("  Admin      : admin@example.edu   / DemoPass123!");
  console.log("  Gatekeeper : gate@example.edu    / DemoPass123!");
  console.log("  Student    : student@example.edu / DemoPass123!\n");
  console.log(
    "Production server/.env and real MongoDB were NOT accessed or modified.",
  );
});

async function shutdown() {
  console.log(
    "\nShutting down local demo backend (data preserved in .demo-db/)...",
  );
  server.close();
  await disconnectDatabase();
  await mongo.stop();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
