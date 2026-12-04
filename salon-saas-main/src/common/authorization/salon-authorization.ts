import mongoose from "mongoose";
import { AppError } from "../errors/app-error.js";
import { SalonMembershipModel, type SalonRole } from "../../modules/memberships/salon-membership.model.js";
import { SalonModel } from "../../modules/salons/salon.model.js";
import { UserModel } from "../../modules/users/user.model.js";

export async function requireActiveSalonMembership(
  userId: string,
  salonId: string,
  roles?: readonly SalonRole[],
) {
  if (!mongoose.isValidObjectId(salonId)) {
    throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
  }
  const [user, salon, membership] = await Promise.all([
    UserModel.findOne({ _id: userId, status: "ACTIVE" }).select("_id").exec(),
    SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).select("_id").exec(),
    SalonMembershipModel.findOne({ userId, salonId, status: "ACTIVE" }).exec(),
  ]);
  if (!user || !salon || !membership) {
    throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
  }
  if (roles && !roles.includes(membership.role)) {
    throw new AppError(403, "SALON_ROLE_FORBIDDEN", "This salon role is not authorized");
  }
  return membership;
}

export async function requirePlatformAdmin(userId: string): Promise<void> {
  const user = await UserModel.findOne({
    _id: userId,
    status: "ACTIVE",
    platformRole: "SUPER_ADMIN",
  }).select("_id").exec();
  if (!user) {
    throw new AppError(403, "PLATFORM_ADMIN_REQUIRED", "Super Admin access is required");
  }
}
