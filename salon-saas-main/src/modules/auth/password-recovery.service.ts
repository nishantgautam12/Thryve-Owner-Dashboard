import argon2 from "argon2";
import { createHmac, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { normalizeEmail } from "../../common/utils/normalize-email.js";
import { UserModel } from "../users/user.model.js";
import { AuthSessionModel } from "./session.model.js";
import { PasswordResetTokenModel } from "./password-reset-token.model.js";

export interface PasswordRecoveryDeliveryProvider {
  sendPasswordReset(input: {
    email: string;
    token: string;
    expiresAt: Date;
  }): Promise<void>;
}

const RESET_TOKEN_TTL_MS = 60 * 60 * 1_000;

export class PasswordRecoveryService {
  constructor(
    private readonly refreshSecret: string,
    private readonly deliveryProvider: PasswordRecoveryDeliveryProvider,
  ) {}

  async requestReset(email: string): Promise<void> {
    const user = await UserModel.findOne({
      email: normalizeEmail(email),
      status: "ACTIVE",
    })
      .select("_id email")
      .exec();
    if (!user) {
      return;
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await PasswordResetTokenModel.create({
      userId: user._id,
      tokenHash: this.hash(token),
      expiresAt,
    });
    await this.deliveryProvider.sendPasswordReset({ email: user.email, token, expiresAt });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = this.hash(token);
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    const session = await mongoose.startSession();
    let consumed = false;
    try {
      await session.withTransaction(async () => {
        const resetToken = await PasswordResetTokenModel.findOneAndUpdate(
          { tokenHash, expiresAt: { $gt: new Date() }, usedAt: { $exists: false } },
          { $set: { usedAt: new Date() } },
          { returnDocument: "after", session },
        ).exec();
        if (!resetToken) {
          throw new AppError(400, "PASSWORD_RESET_TOKEN_INVALID", "Password reset token is invalid or expired");
        }
        const updatedUser = await UserModel.updateOne(
          { _id: resetToken.userId, status: "ACTIVE" },
          { $set: { passwordHash } },
          { session },
        );
        if (updatedUser.matchedCount !== 1) {
          throw new AppError(400, "PASSWORD_RESET_TOKEN_INVALID", "Password reset token is invalid or expired");
        }
        await AuthSessionModel.updateMany(
          { userId: resetToken.userId, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
          { session },
        );
        consumed = true;
      });
    } finally {
      await session.endSession();
    }
    if (!consumed) {
      throw new AppError(400, "PASSWORD_RESET_TOKEN_INVALID", "Password reset token is invalid or expired");
    }
  }

  private hash(token: string): string {
    return createHmac("sha256", this.refreshSecret).update(token).digest("hex");
  }
}
