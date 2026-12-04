import mongoose from "mongoose";
import argon2 from "argon2";
import { AppError } from "../../common/errors/app-error.js";
import { isDuplicateKey } from "../users/user.service.js";
import { UserModel, toPublicUser } from "../users/user.model.js";
import { SalonModel } from "../salons/salon.model.js";
import {
  SalonMembershipModel,
  type MembershipStatus,
  type SalonRole,
} from "./salon-membership.model.js";
import { BarberProfileModel } from "../barbers/barber-profile.model.js";
import { AuditEventModel } from "../audit/audit-event.model.js";

export interface CreateMembershipInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: SalonRole;
}

export interface AttachMembershipInput {
  userId: string;
  role: SalonRole;
}

export class MembershipService {
  async attachExistingUser(
    actorUserId: string,
    salonId: string,
    input: AttachMembershipInput,
  ) {
    const actor = await UserModel.findById(actorUserId).select("platformRole status").exec();
    if (!actor) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    if (actor.status !== "ACTIVE") {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const platformAdmin = actor.platformRole === "SUPER_ADMIN";
    if (!platformAdmin) {
      const ownerMembership = await SalonMembershipModel.findOne({
        userId: actorUserId,
        salonId,
        role: "OWNER",
        status: "ACTIVE",
      })
        .select("_id")
        .exec();
      if (!ownerMembership || input.role !== "BARBER") {
        throw new AppError(403, "SALON_ROLE_FORBIDDEN", "This salon role cannot manage the requested membership");
      }
    }
    const salon = await SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).select("_id").exec();
    if (!salon) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    const user = await UserModel.findOne({ _id: input.userId, status: "ACTIVE" })
      .select("_id")
      .exec();
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "Active user not found");
    }
    const session = await mongoose.startSession();
    let membershipId: string | undefined;
    try {
      await session.withTransaction(async () => {
        const [membership] = await SalonMembershipModel.create([{
          userId: user._id,
          salonId,
          role: input.role,
          status: "ACTIVE",
        }], { session });
        if (!membership) throw new Error("Membership creation did not return a document");
        if (input.role === "BARBER") {
          await BarberProfileModel.create([{
            salonId,
            userId: user._id,
            membershipId: membership._id,
            availability: "OFFLINE",
          }], { session });
        }
        await AuditEventModel.create([{
          salonId,
          actorId: actorUserId,
          action: "MEMBERSHIP_CREATED",
          entityType: "SalonMembership",
          entityId: membership._id,
          metadata: { role: input.role },
        }], { session });
        membershipId = membership.id;
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, "MEMBERSHIP_ALREADY_EXISTS", "This user is already a member of this salon");
      }
      throw error;
    } finally {
      await session.endSession();
    }
    if (!membershipId) throw new Error("Membership transaction completed without a result");
    const membership = await SalonMembershipModel.findById(membershipId).exec();
    if (!membership) throw new Error("Created membership could not be reloaded");
    return membership;
  }

  async createWithNewUser(
    actorUserId: string,
    salonId: string,
    input: CreateMembershipInput,
  ) {
    const actor = await UserModel.findById(actorUserId).select("platformRole status").exec();
    const platformAdmin = actor?.platformRole === "SUPER_ADMIN";
    if (!actor || actor.status !== "ACTIVE") {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const salon = await SalonModel.findById(salonId).select("_id status").exec();
    if (!salon) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    if (salon.status !== "ACTIVE") {
      throw new AppError(409, "SALON_INACTIVE", "Memberships cannot be added to an inactive salon");
    }

    if (!platformAdmin) {
      const ownerMembership = await SalonMembershipModel.findOne({
        userId: actorUserId,
        salonId,
        role: "OWNER",
        status: "ACTIVE",
      })
        .select("_id")
        .exec();
      if (!ownerMembership || input.role !== "BARBER") {
        throw new AppError(403, "SALON_ROLE_FORBIDDEN", "This salon role cannot manage the requested membership");
      }
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    if (await UserModel.exists({ email: normalizedEmail })) {
      throw new AppError(409, "EMAIL_ALREADY_EXISTS", "An account with this email already exists");
    }
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

    const session = await mongoose.startSession();
    let result: { user: ReturnType<typeof toPublicUser>; membershipId: string } | undefined;
    try {
      await session.withTransaction(async () => {
        const [user] = await UserModel.create(
          [{
            email: normalizedEmail,
            passwordHash,
            firstName: input.firstName,
            lastName: input.lastName,
            ...(input.phone ? { phone: input.phone } : {}),
          }],
          { session },
        );
        if (!user) {
          throw new Error("User creation did not return a document");
        }
        const [membership] = await SalonMembershipModel.create(
          [{ userId: user._id, salonId, role: input.role, status: "ACTIVE" }],
          { session },
        );
        if (!membership) {
          throw new Error("Membership creation did not return a document");
        }
        if (input.role === "BARBER") {
          await BarberProfileModel.create([{
            salonId,
            userId: user._id,
            membershipId: membership._id,
            availability: "OFFLINE",
          }], { session });
        }
        await AuditEventModel.create([{
          salonId,
          actorId: actorUserId,
          action: "MEMBERSHIP_CREATED",
          entityType: "SalonMembership",
          entityId: membership._id,
          metadata: { role: input.role },
        }], { session });
        result = { user: toPublicUser(user), membershipId: membership.id };
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, "EMAIL_ALREADY_EXISTS", "An account with this email already exists");
      }
      throw error;
    } finally {
      await session.endSession();
    }

    if (!result) {
      throw new Error("Membership transaction completed without a result");
    }
    return result;
  }

  async listForSalon(actorUserId: string, salonId: string) {
    const [actor, salon, membership] = await Promise.all([
      UserModel.findOne({ _id: actorUserId, status: "ACTIVE" }).select("_id").exec(),
      SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).select("_id").exec(),
      SalonMembershipModel.findOne({
        userId: actorUserId,
        salonId,
        role: "OWNER",
        status: "ACTIVE",
      }).select("_id").exec(),
    ]);
    if (!actor || !salon || !membership) {
      throw new AppError(403, "SALON_ROLE_FORBIDDEN", "Salon owner access is required");
    }
    return SalonMembershipModel.find({ salonId })
      .populate("userId", "email firstName lastName phone status")
      .sort({ createdAt: 1 })
      .exec();
  }

  async updateBarberStatus(
    actorUserId: string,
    salonId: string,
    membershipId: string,
    status: MembershipStatus,
  ) {
    const [actor, salon, ownerMembership] = await Promise.all([
      UserModel.findOne({ _id: actorUserId, status: "ACTIVE" }).select("_id").exec(),
      SalonModel.findOne({ _id: salonId, status: "ACTIVE" }).select("_id").exec(),
      SalonMembershipModel.findOne({
        userId: actorUserId,
        salonId,
        role: "OWNER",
        status: "ACTIVE",
      }).select("_id").exec(),
    ]);
    if (!actor || !salon || !ownerMembership) {
      throw new AppError(403, "SALON_ROLE_FORBIDDEN", "Salon owner access is required");
    }

    const session = await mongoose.startSession();
    let updatedId: string | undefined;
    try {
      await session.withTransaction(async () => {
        const membership = await SalonMembershipModel.findOneAndUpdate(
          { _id: membershipId, salonId, role: "BARBER" },
          { $set: { status } },
          { returnDocument: "after", runValidators: true, session },
        ).exec();
        if (!membership) {
          throw new AppError(404, "MEMBERSHIP_NOT_FOUND", "Barber membership not found");
        }
        const profile = await BarberProfileModel.findOne({ membershipId: membership._id }).session(session).exec();
        if (profile?.activeVisitId && status !== "ACTIVE") {
          throw new AppError(409, "BARBER_BUSY", "A barber with an active visit cannot be deactivated");
        }
        if (profile) {
          profile.availability = "OFFLINE";
          profile.set("activeVisitId", undefined);
          await profile.save({ session });
        }
        await AuditEventModel.create([{
          salonId,
          actorId: actorUserId,
          action: "MEMBERSHIP_STATUS_UPDATED",
          entityType: "SalonMembership",
          entityId: membership._id,
          metadata: { status },
        }], { session });
        updatedId = membership.id;
      });
    } finally {
      await session.endSession();
    }
    if (!updatedId) throw new Error("Membership update transaction completed without a result");
    const updated = await SalonMembershipModel.findById(updatedId).exec();
    if (!updated) throw new Error("Updated membership could not be reloaded");
    return updated;
  }
}
