import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export type NotificationChannel = "WEB_PUSH" | "WHATSAPP" | "SMS";
export type NotificationStatus = "QUEUED" | "PROCESSING" | "ACCEPTED" | "DELIVERED" | "FAILED";

export interface NotificationAttempt {
  channel: NotificationChannel;
  status: "ACCEPTED" | "DELIVERED" | "FAILED";
  providerReference?: string;
  failureCode?: string;
  attemptedAt: Date;
}

export interface Notification {
  salonId: Types.ObjectId;
  customerId: Types.ObjectId;
  visitId: Types.ObjectId;
  trigger: string;
  idempotencyKey: string;
  status: NotificationStatus;
  attempts: NotificationAttempt[];
  nextAttemptAt?: Date;
  lockedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;

const attemptSchema = new Schema<NotificationAttempt>(
  {
    channel: { type: String, enum: ["WEB_PUSH", "WHATSAPP", "SMS"], required: true },
    status: { type: String, enum: ["ACCEPTED", "DELIVERED", "FAILED"], required: true },
    providerReference: { type: String, maxlength: 200 },
    failureCode: { type: String, maxlength: 80 },
    attemptedAt: { type: Date, required: true },
  },
  { _id: false },
);

const notificationSchema = new Schema<Notification>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    visitId: { type: Schema.Types.ObjectId, ref: "Visit", required: true },
    trigger: { type: String, required: true, maxlength: 80 },
    idempotencyKey: { type: String, required: true },
    status: { type: String, enum: ["QUEUED", "PROCESSING", "ACCEPTED", "DELIVERED", "FAILED"], required: true },
    attempts: { type: [attemptSchema], default: [] },
    nextAttemptAt: { type: Date },
    lockedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

notificationSchema.index(
  { salonId: 1, idempotencyKey: 1 },
  { unique: true, name: "notifications_salon_idempotency_unique" },
);
notificationSchema.index({ salonId: 1, customerId: 1, createdAt: -1 });
notificationSchema.index({ status: 1, nextAttemptAt: 1 });

export const NotificationModel = model<Notification>("Notification", notificationSchema);
