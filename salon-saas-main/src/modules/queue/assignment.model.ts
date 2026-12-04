import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export type AssignmentStatus = "ACTIVE" | "COMPLETED" | "SKIPPED";

export interface Assignment {
  salonId: Types.ObjectId;
  visitId: Types.ObjectId;
  barberProfileId: Types.ObjectId;
  status: AssignmentStatus;
  assignedAt: Date;
  releasedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type AssignmentDocument = HydratedDocument<Assignment>;

const assignmentSchema = new Schema<Assignment>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    visitId: { type: Schema.Types.ObjectId, ref: "Visit", required: true },
    barberProfileId: { type: Schema.Types.ObjectId, ref: "BarberProfile", required: true },
    status: { type: String, enum: ["ACTIVE", "COMPLETED", "SKIPPED"], default: "ACTIVE", required: true },
    assignedAt: { type: Date, required: true },
    releasedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

assignmentSchema.index(
  { salonId: 1, visitId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "ACTIVE" }, name: "assignments_visit_active_unique" },
);
assignmentSchema.index(
  { salonId: 1, barberProfileId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "ACTIVE" }, name: "assignments_barber_active_unique" },
);
assignmentSchema.index({ salonId: 1, barberProfileId: 1, assignedAt: -1 });

export const AssignmentModel = model<Assignment>("Assignment", assignmentSchema);
