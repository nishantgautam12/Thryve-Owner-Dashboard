import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface QueueCounter {
  salonId: Types.ObjectId;
  nextSequence: number;
  updatedAt: Date;
}

const queueCounterSchema = new Schema<QueueCounter>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    nextSequence: { type: Number, min: 0, default: 0, required: true },
  },
  { timestamps: { createdAt: false, updatedAt: true }, versionKey: false },
);

queueCounterSchema.index({ salonId: 1 }, { unique: true, name: "queue_counters_salon_unique" });

export const QueueCounterModel = model<QueueCounter>("QueueCounter", queueCounterSchema);
export type QueueCounterDocument = HydratedDocument<QueueCounter>;
