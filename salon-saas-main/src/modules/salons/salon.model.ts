import { Schema, model, type HydratedDocument } from "mongoose";

export type SalonStatus = "ACTIVE" | "SUSPENDED";

export interface OperatingPeriod {
  open: string;
  close: string;
  closed: boolean;
}

export type OperatingHours = Record<string, OperatingPeriod>;

export interface Salon {
  name: string;
  slug: string;
  status: SalonStatus;
  timezone: string;
  contactEmail?: string;
  phone?: string;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  operatingHours: OperatingHours;
  queueIntakeEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type SalonDocument = HydratedDocument<Salon>;

const salonSchema = new Schema<Salon>(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE", required: true },
    timezone: { type: String, required: true, default: "Asia/Kolkata" },
    contactEmail: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true, maxlength: 30 },
    address: {
      line1: { type: String, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      postalCode: { type: String, trim: true },
      country: { type: String, trim: true },
    },
    operatingHours: { type: Schema.Types.Mixed, default: {} },
    queueIntakeEnabled: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, versionKey: false },
);

salonSchema.index({ slug:  1 }, { unique: true, name: "salons_slug_unique" });

export const SalonModel = model<Salon>("Salon", salonSchema);

export function createPublicSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "salon";
}
