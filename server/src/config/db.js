import dns from "node:dns";
import mongoose from "mongoose";

export async function connectDatabase() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");

  const servers = (process.env.DNS_SERVERS ?? "8.8.8.8,8.8.4.4")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (servers.length) dns.setServers(servers);

  await mongoose.connect(process.env.MONGODB_URI);
}

export const disconnectDatabase = () => mongoose.disconnect();
