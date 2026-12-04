import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface SalonService {
  salonId: Types.ObjectId;
  name: string;
  normalizedName: string;
  description?: string;
  price: number;
  estimatedDuration: number;
  category: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type SalonServiceDocument = HydratedDocument<SalonService>;

const salonServiceSchema = new Schema<SalonService>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    name: { type: String, trim: true, required: true, maxlength: 120 },
    normalizedName: { type: String, required: true, select: false },
    description: { type: String, trim: true, maxlength: 500 },
    price: { type: Number, required: true, min: 0, max: 1_000_000 },
    estimatedDuration: { type: Number, required: true, min: 1, max: 720 },
    category: { type: String, trim: true, required: true, maxlength: 80 },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, versionKey: false },
);

salonServiceSchema.index(
  { salonId: 1, normalizedName: 1 },
  { unique: true, name: "services_salon_name_unique" },
);
salonServiceSchema.index({ salonId: 1, active: 1, category: 1, name: 1 });

export const SalonServiceModel = model<SalonService>("SalonService", salonServiceSchema);
