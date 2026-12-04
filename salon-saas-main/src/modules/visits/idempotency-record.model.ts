import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IdempotencyRecord {
  salonId: Types.ObjectId;
  keyHash: string;
  requestHash: string;
  visitId: Types.ObjectId;
  createdAt: Date;
  expiresAt: Date;
}

export type IdempotencyRecordDocument = HydratedDocument<IdempotencyRecord>;

const idempotencyRecordSchema = new Schema<IdempotencyRecord>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    keyHash: { type: String, required: true },
    requestHash: { type: String, required: true },
    visitId: { type: Schema.Types.ObjectId, ref: "Visit", required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

idempotencyRecordSchema.index(
  { salonId: 1, keyHash: 1 },
  { unique: true, name: "idempotency_salon_key_unique" },
);
idempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyRecordModel = model<IdempotencyRecord>(
  "IdempotencyRecord",
  idempotencyRecordSchema,
);
