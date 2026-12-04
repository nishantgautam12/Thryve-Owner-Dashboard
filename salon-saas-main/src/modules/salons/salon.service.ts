import { AppError } from "../../common/errors/app-error.js";
import { SalonMembershipModel } from "../memberships/salon-membership.model.js";
import { UserModel } from "../users/user.model.js";
import { SalonModel, createPublicSlug, type SalonDocument } from "./salon.model.js";

export interface CreateSalonInput {
  name: string;
  timezone?: string;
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
  operatingHours?: Record<string, { open: string; close: string; closed: boolean }>;
}

export type UpdateSalonInput = Partial<CreateSalonInput> & { status?: "ACTIVE" | "SUSPENDED" };

export class SalonService {
  async create(actorUserId: string, input: CreateSalonInput): Promise<SalonDocument> {
    await this.requirePlatformAdmin(actorUserId);
    try {
      return await SalonModel.create({
        ...input,
        slug: createPublicSlug(input.name),
        timezone: input.timezone ?? "Asia/Kolkata",
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, "SALON_SLUG_ALREADY_EXISTS", "A salon with this public slug already exists");
      }
      throw error;
    }
  }

  async list(actorUserId: string): Promise<SalonDocument[]> {
    await this.requirePlatformAdmin(actorUserId);
    return SalonModel.find().sort({ createdAt: -1 }).exec();
  }

  async getById(actorUserId: string, salonId: string): Promise<SalonDocument> {
    await this.requirePlatformAdmin(actorUserId);
    const salon = await SalonModel.findById(salonId).exec();
    if (!salon) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return salon;
  }

  async update(
    actorUserId: string,
    salonId: string,
    input: UpdateSalonInput,
  ): Promise<SalonDocument> {
    await this.requirePlatformAdmin(actorUserId);
    const salon = await SalonModel.findByIdAndUpdate(salonId, input, {
      returnDocument: "after",
      runValidators: true,
    }).exec();
    if (!salon) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return salon;
  }

  async getForMember(actorUserId: string, salonId: string): Promise<SalonDocument> {
    const [actor, membership, salon] = await Promise.all([
      UserModel.findOne({ _id: actorUserId, status: "ACTIVE" }).select("_id").exec(),
      SalonMembershipModel.findOne({
        userId: actorUserId,
        salonId,
        status: "ACTIVE",
      }).select("_id").exec(),
      SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).exec(),
    ]);
    if (!actor || !membership || !salon) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return salon;
  }

  async updateForOwner(
    actorUserId: string,
    salonId: string,
    input: CreateSalonInput,
  ): Promise<SalonDocument> {
    const [actor, membership] = await Promise.all([
      UserModel.findOne({ _id: actorUserId, status: "ACTIVE" }).select("_id").exec(),
      SalonMembershipModel.findOne({
        userId: actorUserId,
        salonId,
        role: "OWNER",
        status: "ACTIVE",
      }).select("_id").exec(),
    ]);
    if (!actor || !membership) {
      throw new AppError(403, "SALON_ROLE_FORBIDDEN", "Salon owner access is required");
    }
    const salon = await SalonModel.findOneAndUpdate(
      { _id: salonId, status: "ACTIVE" },
      input,
      { returnDocument: "after", runValidators: true },
    ).exec();
    if (!salon) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return salon;
  }

  private async requirePlatformAdmin(actorUserId: string): Promise<void> {
    const actor = await UserModel.findById(actorUserId).select("platformRole status").exec();
    if (!actor || actor.status !== "ACTIVE" || actor.platformRole !== "SUPER_ADMIN") {
      throw new AppError(403, "PLATFORM_ADMIN_REQUIRED", "Super Admin access is required");
    }
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
