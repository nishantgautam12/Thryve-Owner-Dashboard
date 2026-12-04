import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface AuditEvent {
  salonId?: Types.ObjectId;
  actorId?: Types.ObjectId;
  action: string;
  entityType: string;
  entityId: Types.ObjectId;
  metadata: Record<string, unknown>;
  occurredAt: Date;
}

export type AuditEventDocument = HydratedDocument<AuditEvent>;

const auditEventSchema = new Schema<AuditEvent>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon" },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true, maxlength: 80 },
    entityType: { type: String, required: true, maxlength: 80 },
    entityId: { type: Schema.Types.ObjectId, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    occurredAt: { type: Date, default: Date.now, required: true },
  },
  { versionKey: false },
);

auditEventSchema.index({ salonId: 1, occurredAt: -1 });
auditEventSchema.index({ entityType: 1, entityId: 1, occurredAt: -1 });

export const AuditEventModel = model<AuditEvent>("AuditEvent", auditEventSchema);
