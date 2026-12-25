import { collegeEmail } from "../../../shared/email.mjs";
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) =>
          collegeEmail(v, process.env.ALLOWED_EMAIL_DOMAIN || "example.edu"),
        message: "Only college email addresses are allowed.",
      },
    },
    phone: {
      type: String,
      required() {
        return this.role === "student";
      },
      trim: true,
    },
    department: {
      type: String,
      required: true,
      enum: [
        "CSE",
        "ECE",
        "IT",
        "Mechanical",
        "Civil",
        "EEE",
        "Chemical",
        "Meta",
      ],
      default: "CSE",
    },
    rollNumber: { type: String, trim: true, maxlength: 40 },
    tokenVersion: { type: Number, default: 0 },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["student", "staff", "admin"],
      default: "student",
    },
    suspended: { type: Boolean, default: false },
  },
  { timestamps: true },
);

userSchema.virtual("initials").get(function () {
  const parts = (this.name || "AK").trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
});

userSchema.set("toJSON", {
  virtuals: true,
  transform: (_, ret) => {
    delete ret.passwordHash;
    delete ret.isVerified;
    delete ret.verificationToken;
    delete ret.resetPasswordToken;
    delete ret.resetPasswordExpires;
    return ret;
  },
});

export const User = mongoose.model("User", userSchema);
