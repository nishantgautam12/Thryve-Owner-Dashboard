import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export type SalonRole = "OWNER" | "BARBER";
export type MembershipStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";

export interface SalonMembership {
  userId: Types.ObjectId;
  salonId: Types.ObjectId;
  role: SalonRole;
  status: MembershipStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type SalonMembershipDocument = HydratedDocument<SalonMembership>;

const salonMembershipSchema = new Schema<SalonMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    role: { type: String, enum: ["OWNER", "BARBER"], required: true },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "SUSPENDED"],
      default: "ACTIVE",
      required: true,
    },
  },
  { timestamps: true, versionKey: false },
);

salonMembershipSchema.index(
  { userId: 1, salonId: 1 },
  { unique: true, name: "memberships_user_salon_unique" },
);
salonMembershipSchema.index({ salonId: 1, status: 1 });

export const SalonMembershipModel = model<SalonMembership>(
  "SalonMembership",
  salonMembershipSchema,
);
