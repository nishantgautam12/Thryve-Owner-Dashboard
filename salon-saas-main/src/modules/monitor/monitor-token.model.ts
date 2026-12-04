import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface MonitorToken {
  salonId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  revokedAt?: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

export type MonitorTokenDocument = HydratedDocument<MonitorToken>;

const monitorTokenSchema = new Schema<MonitorToken>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

monitorTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
monitorTokenSchema.index({ salonId: 1, revokedAt: 1 });

export const MonitorTokenModel = model<MonitorToken>("MonitorToken", monitorTokenSchema);
