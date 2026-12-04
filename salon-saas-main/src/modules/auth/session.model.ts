import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface AuthSession {
  userId: Types.ObjectId;
  refreshTokenHash: string;
  usedRefreshTokenHashes: string[];
  refreshRotationCount: number;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type AuthSessionDocument = HydratedDocument<AuthSession>;

const authSessionSchema = new Schema<AuthSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    refreshTokenHash: { type: String, required: true, select: false },
    usedRefreshTokenHashes: { type: [String], default: [], select: false },
    refreshRotationCount: { type: Number, default: 0, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authSessionSchema.index({ refreshTokenHash: 1 }, { unique: true });

export const AuthSessionModel = model<AuthSession>("AuthSession", authSessionSchema);
