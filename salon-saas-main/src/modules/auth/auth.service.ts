import argon2 from "argon2";
import { createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { normalizeEmail } from "../../common/utils/normalize-email.js";
import { AuthSessionModel } from "./session.model.js";
import { UserModel, type UserDocument } from "../users/user.model.js";
import { UserRepository } from "../users/user.repository.js";

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const MAX_REFRESH_ROTATIONS = 1_000;
const AUTH_FAILURE = "Email or password is incorrect";

export interface AuthConfiguration {
  accessSecret: string;
  refreshSecret: string;
}

export interface AuthPrincipal {
  userId: string;
  sessionId: string;
  platformRole?: "SUPER_ADMIN";
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export class AuthService {
  private dummyPasswordHash: Promise<string> | undefined;

  constructor(
    private readonly config: AuthConfiguration,
    private readonly users = new UserRepository(),
  ) {}

  async login(email: string, password: string): Promise<TokenPair> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    const passwordHash = user?.passwordHash ?? (await this.getDummyPasswordHash());
    const matches = await argon2.verify(passwordHash, password);
    if (!user || !matches || user.status !== "ACTIVE") {
      throw new AppError(401, "INVALID_CREDENTIALS", AUTH_FAILURE);
    }

    const refreshToken = randomBytes(32).toString("base64url");
    const session = await AuthSessionModel.create({
      userId: user._id,
      refreshTokenHash: this.hashRefreshToken(refreshToken),
      usedRefreshTokenHashes: [],
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return this.createTokenPair(user, session.id, refreshToken);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const oldHash = this.hashRefreshToken(refreshToken);
    const session = await AuthSessionModel.findOne({
      $or: [{ refreshTokenHash: oldHash }, { usedRefreshTokenHashes: oldHash }],
    })
      .select("+refreshTokenHash +usedRefreshTokenHashes")
      .exec();

    if (!session) {
      throw invalidRefreshToken();
    }
    if (session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw invalidRefreshToken();
    }
    if (session.refreshRotationCount >= MAX_REFRESH_ROTATIONS) {
      await AuthSessionModel.updateOne(
        { _id: session._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      );
      throw invalidRefreshToken();
    }

    const user = await UserModel.findById(session.userId).exec();
    if (!user || user.status !== "ACTIVE") {
      await AuthSessionModel.updateOne({ _id: session._id }, { $set: { revokedAt: new Date() } });
      throw invalidRefreshToken();
    }

    if (session.refreshTokenHash !== oldHash) {
      await AuthSessionModel.updateOne(
        { _id: session._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      );
      throw invalidRefreshToken();
    }

    const nextRefreshToken = randomBytes(32).toString("base64url");
    const nextHash = this.hashRefreshToken(nextRefreshToken);
    const rotated = await AuthSessionModel.findOneAndUpdate(
      {
        _id: session._id,
        refreshTokenHash: oldHash,
        revokedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
        refreshRotationCount: { $lt: MAX_REFRESH_ROTATIONS },
      },
      {
        $set: { refreshTokenHash: nextHash },
        $addToSet: { usedRefreshTokenHashes: oldHash },
        $inc: { refreshRotationCount: 1 },
      },
      { returnDocument: "after" },
    ).exec();

    if (!rotated) {
      const reused = await AuthSessionModel.exists({
        _id: session._id,
        usedRefreshTokenHashes: oldHash,
        revokedAt: { $exists: false },
      });
      if (reused) {
        await AuthSessionModel.updateOne(
          { _id: session._id, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
        );
      }
      throw invalidRefreshToken();
    }
    return this.createTokenPair(user, rotated.id, nextRefreshToken);
  }

  async authenticateAccessToken(token: string): Promise<AuthPrincipal> {
    let subject: string;
    let sessionId: string;
    try {
      const verified = jwt.verify(token, this.config.accessSecret, {
        algorithms: ["HS256"],
        audience: "salon-saas-api",
        issuer: "salon-saas",
      });
      if (typeof verified === "string" || typeof verified.sub !== "string" || typeof verified.sid !== "string") {
        throw new Error("Invalid access token claims");
      }
      subject = verified.sub;
      sessionId = verified.sid;
    } catch {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }

    const session = await AuthSessionModel.findById(sessionId).exec();
    const user = await this.users.findById(subject);
    if (
      !session ||
      session.userId.toString() !== subject ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now() ||
      !user ||
      user.status !== "ACTIVE"
    ) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    return {
      userId: user.id,
      sessionId: session.id,
      ...(user.platformRole ? { platformRole: user.platformRole } : {}),
    };
  }

  async logout(sessionId: string): Promise<void> {
    await AuthSessionModel.updateOne(
      { _id: sessionId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
  }

  async logoutAll(userId: string): Promise<void> {
    await AuthSessionModel.updateMany(
      { userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.users.findByIdWithPassword(userId);
    if (!user || !(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new AppError(400, "CURRENT_PASSWORD_INVALID", "Current password is incorrect");
    }
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await UserModel.updateOne({ _id: userId }, { $set: { passwordHash } }, { session });
        await AuthSessionModel.updateMany(
          { userId, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
  }

  private createTokenPair(user: UserDocument, sessionId: string, refreshToken: string): TokenPair {
    const accessToken = jwt.sign({ sid: sessionId }, this.config.accessSecret, {
      algorithm: "HS256",
      subject: user.id,
      audience: "salon-saas-api",
      issuer: "salon-saas",
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer",
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  private hashRefreshToken(token: string): string {
    return createHmac("sha256", this.config.refreshSecret).update(token).digest("hex");
  }

  private getDummyPasswordHash(): Promise<string> {
    this.dummyPasswordHash ??= argon2.hash(randomBytes(32).toString("hex"), {
      type: argon2.argon2id,
    });
    return this.dummyPasswordHash;
  }
}

function invalidRefreshToken(): AppError {
  return new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
}
