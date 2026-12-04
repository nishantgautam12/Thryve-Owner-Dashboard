import argon2 from "argon2";
import { AppError } from "../../common/errors/app-error.js";
import { normalizeEmail } from "../../common/utils/normalize-email.js";
import { UserModel } from "./user.model.js";

export async function bootstrapSuperAdmin(email: string, password: string): Promise<void> {
  const normalizedEmail = normalizeEmail(email);
  const existing = await UserModel.findOne({
    $or: [{ email: normalizedEmail }, { platformRole: "SUPER_ADMIN" }],
  })
    .select("_id")
    .exec();
  if (existing) {
    throw new AppError(409, "BOOTSTRAP_ALREADY_COMPLETED", "A bootstrap administrator or matching account already exists");
  }

  try {
    await UserModel.create({
      email: normalizedEmail,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      firstName: "Platform",
      lastName: "Administrator",
      status: "ACTIVE",
      platformRole: "SUPER_ADMIN",
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new AppError(409, "BOOTSTRAP_ALREADY_COMPLETED", "A bootstrap administrator or matching account already exists");
    }
    throw error;
  }
}
