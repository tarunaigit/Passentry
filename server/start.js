import { validateEnv } from "./src/config/env.js";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

try {
  validateEnv();
  await import("./src/index.js");
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
