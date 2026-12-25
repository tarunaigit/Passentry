import { parseArgs } from "node:util";
import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";
import { validateEnv } from "../src/config/env.js";
import { provisionUser } from "../src/config/users.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";

try {
  validateEnv();
  const { values } = parseArgs({
    options: {
      role: { type: "string" },
      email: { type: "string" },
      name: { type: "string" },
    },
  });
  if (!process.stdin.isTTY)
    throw Error("Run create-user in an interactive terminal.");
  const silent = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const prompt = createInterface({
    input: process.stdin,
    output: silent,
    terminal: true,
  });
  process.stdout.write("Password (hidden): ");
  let password;
  try {
    password = await prompt.question("");
  } finally {
    prompt.close();
    process.stdout.write("\n");
  }
  await connectDatabase();
  await provisionUser({ ...values, password });
  console.log("Account created.");
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
