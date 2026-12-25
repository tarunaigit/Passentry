import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const envFile = new URL("../server/.env", import.meta.url);
const configuredPort = existsSync(envFile)
  ? parseEnv(readFileSync(envFile, "utf8")).PORT
  : undefined;
const port = process.env.PORT || configuredPort || "5080";
const api = "http://127.0.0.1:" + port;
const children = new Set();
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}

function launch(folder, args) {
  const child = spawn(process.execPath, args, {
    cwd: fileURLToPath(new URL("../" + folder + "/", import.meta.url)),
    env: { ...process.env, PORT: port },
    stdio: "inherit",
  });
  children.add(child);
  child.once("exit", (code) => {
    children.delete(child);
    stop(code ?? 1);
  });
  child.once("error", (error) => {
    console.error(error.message);
    stop(1);
  });
}

async function online() {
  try {
    const response = await fetch(api + "/api/health", {
      signal: AbortSignal.timeout(1500),
    });
    if ((await response.json()).service !== "passentry-api")
      throw Error("Unexpected service");
    return true;
  } catch (error) {
    if (error.cause?.code === "ECONNREFUSED") return false;
    throw Error("Cannot reach Passentry on " + api + ". Check the API port.");
  }
}

process.once("SIGINT", () => stop(0));
process.once("SIGTERM", () => stop(0));

try {
  if (!(await online())) {
    launch("server", ["--watch", "start.js"]);
    const deadline = Date.now() + 120000;
    while (!stopping && !(await online())) {
      if (Date.now() > deadline)
        throw Error("MongoDB startup timed out. See the server output above.");
      await delay(350);
    }
  }
  if (!stopping) {
    const catalog = await fetch(api + "/api/events?limit=1", {
      signal: AbortSignal.timeout(10000),
    });
    if (!catalog.ok || !Array.isArray((await catalog.json()).events))
      throw Error(
        "Passentry cannot read its MongoDB event catalog. Check the server output.",
      );
    console.log("Passentry event API ready at " + api);
    launch("client", ["node_modules/vite/bin/vite.js"]);
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
