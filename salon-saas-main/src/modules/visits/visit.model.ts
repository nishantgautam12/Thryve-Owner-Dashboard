import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export type VisitStatus = "WAITING" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
export type VisitSource = "QR" | "WALK_IN" | "REENTRY";
export type VisitServiceKind = "REQUESTED" | "ADDITIONAL";

export interface VisitServiceSnapshot {
  serviceId: Types.ObjectId;
  serviceName: string;
  priceSnapshot: number;
  durationSnapshot: number;
  addedBy?: Types.ObjectId;
  addedByType: "CUSTOMER" | "USER";
  addedAt: Date;
  kind: VisitServiceKind;
}

export interface AssignmentSnapshot {
  barberProfileId: Types.ObjectId;
  assignedAt: Date;
  releasedAt?: Date;
  reason: "AUTO" | "COMPLETED" | "SKIPPED";
}

export interface Visit {
  salonId: Types.ObjectId;
  customerId: Types.ObjectId;
  queueSequence: number;
  tokenNumber: number;
  source: VisitSource;
  queuePriority: number;
  trackingTokenHash: string;
  trackingTokenVersion: number;
  services: VisitServiceSnapshot[];
  status: VisitStatus;
  requestedBarberProfileId?: Types.ObjectId;
  assignedBarberProfileId?: Types.ObjectId;
  serviceTotal: number;
  estimatedWaitMin: number;
  estimatedWaitMax: number;
  estimateUpdatedAt?: Date;
  assignments: AssignmentSnapshot[];
  createdBy?: Types.ObjectId;
  startedAt?: Date;
  completedAt?: Date;
  skippedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type VisitDocument = HydratedDocument<Visit>;

const visitServiceSchema = new Schema<VisitServiceSnapshot>(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: "SalonService", required: true },
    serviceName: { type: String, required: true },
    priceSnapshot: { type: Number, required: true, min: 0 },
    durationSnapshot: { type: Number, required: true, min: 0 },
    addedBy: { type: Schema.Types.ObjectId, ref: "User" },
    addedByType: { type: String, enum: ["CUSTOMER", "USER"], required: true },
    addedAt: { type: Date, required: true },
    kind: { type: String, enum: ["REQUESTED", "ADDITIONAL"], required: true },
  },
  { _id: false },
);

const assignmentSchema = new Schema<AssignmentSnapshot>(
  {
    barberProfileId: { type: Schema.Types.ObjectId, ref: "BarberProfile", required: true },
    assignedAt: { type: Date, required: true },
    releasedAt: { type: Date },
    reason: { type: String, enum: ["AUTO", "COMPLETED", "SKIPPED"], required: true },
  },
  { _id: false },
);

const visitSchema = new Schema<Visit>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    queueSequence: { type: Number, required: true, min: 1 },
    tokenNumber: { type: Number, required: true, min: 1 },
    source: { type: String, enum: ["QR", "WALK_IN", "REENTRY"], required: true },
    queuePriority: { type: Number, enum: [0, 1], required: true },
    trackingTokenHash: { type: String, required: true, select: false },
    trackingTokenVersion: { type: Number, default: 1, required: true },
    services: { type: [visitServiceSchema], required: true, default: [] },
    status: {
      type: String,
      enum: ["WAITING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "SKIPPED"],
      required: true,
    },
    requestedBarberProfileId: { type: Schema.Types.ObjectId, ref: "BarberProfile" },
    assignedBarberProfileId: { type: Schema.Types.ObjectId, ref: "BarberProfile" },
    serviceTotal: { type: Number, required: true, min: 0 },
    estimatedWaitMin: { type: Number, required: true, min: 0 },
    estimatedWaitMax: { type: Number, required: true, min: 0 },
    estimateUpdatedAt: { type: Date },
    assignments: { type: [assignmentSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    startedAt: { type: Date },
    completedAt: { type: Date },
    skippedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

visitSchema.index({ salonId: 1, queueSequence: 1 }, { unique: true, name: "visits_salon_sequence_unique" });
visitSchema.index({ salonId: 1, tokenNumber: 1 }, { unique: true, name: "visits_salon_token_unique" });
visitSchema.index({ salonId: 1, status: 1, queuePriority: 1, queueSequence: 1 });
visitSchema.index({ salonId: 1, assignedBarberProfileId: 1, status: 1 });
visitSchema.index({ trackingTokenHash: 1 }, { unique: true, name: "visits_tracking_hash_unique" });
visitSchema.index({ salonId: 1, customerId: 1, createdAt: -1 });

export const VisitModel = model<Visit>("Visit", visitSchema);

export interface VisitService extends VisitServiceSnapshot {}
