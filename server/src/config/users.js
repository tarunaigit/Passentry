import bcrypt from "bcryptjs";
import { User } from "../models/User.js";

export async function provisionUser({ role, email, name, password }) {
  if (!["admin", "staff"].includes(role) || !name || password.length < 12) {
    throw Error(
      "Supply an admin or staff role, a name and a password of at least 12 characters.",
    );
  }
  return User.create({
    role,
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
  });
}

export async function bootstrapAdmin() {
  await User.updateMany({ department: "MECH" }, { department: "Mechanical" });
  await User.updateMany({ department: "CIVIL" }, { department: "Civil" });
  if (!process.env.ADMIN_EMAIL || (await User.exists({ role: "admin" })))
    return;
  try {
    await provisionUser({
      role: "admin",
      name: "Festival administrator",
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });
  } catch (err) {
    if (err.code !== 11000 || !(await User.exists({ role: "admin" })))
      throw err;
  }
}
