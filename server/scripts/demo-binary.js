import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Reuse the previous Windows cache name when running offline after an upgrade.
const version = "7.0.24";
const downloadDir = fileURLToPath(
  new URL("../../node_modules/.cache/mongodb-memory-server/", import.meta.url),
);
const cached = path.join(downloadDir, "mongod-x64-win32-" + version + ".exe");
const systemBinary =
  process.env.MONGOMS_SYSTEM_BINARY ||
  (process.platform === "win32" && process.arch === "x64" && existsSync(cached)
    ? cached
    : undefined);
export const demoBinary = { version, downloadDir, systemBinary };
