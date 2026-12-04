import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export type BarberAvailability = "OFFLINE" | "AVAILABLE" | "BUSY";

export interface BarberProfile {
  salonId: Types.ObjectId;
  userId: Types.ObjectId;
  membershipId: Types.ObjectId;
  availability: BarberAvailability;
  activeVisitId?: Types.ObjectId;
  lastAvailableAt?: Date;
  lastAssignedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type BarberProfileDocument = HydratedDocument<BarberProfile>;

const barberProfileSchema = new Schema<BarberProfile>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    membershipId: { type: Schema.Types.ObjectId, ref: "SalonMembership", required: true },
    availability: {
      type: String,
      enum: ["OFFLINE", "AVAILABLE", "BUSY"],
      default: "OFFLINE",
      required: true,
    },
    activeVisitId: { type: Schema.Types.ObjectId, ref: "Visit" },
    lastAvailableAt: { type: Date },
    lastAssignedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

barberProfileSchema.index({ salonId: 1, userId: 1 }, { unique: true, name: "barbers_salon_user_unique" });
barberProfileSchema.index({ salonId: 1, availability: 1, lastAssignedAt: 1 });
barberProfileSchema.index(
  { salonId: 1, activeVisitId: 1 },
  { unique: true, partialFilterExpression: { activeVisitId: { $exists: true } }, name: "barbers_one_active_visit" },
);

export const BarberProfileModel = model<BarberProfile>("BarberProfile", barberProfileSchema);
