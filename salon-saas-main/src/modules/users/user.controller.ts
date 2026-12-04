import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { MembershipService } from "../memberships/membership.service.js";

export class UserController {
  constructor(private readonly memberships = new MembershipService()) {}

  createSalonUser = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth || typeof req.params.salonId !== "string") {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const result = await this.memberships.createWithNewUser(
      req.auth.userId,
      req.params.salonId,
      req.body,
    );
    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        membership: { id: result.membershipId, salonId: req.params.salonId },
      },
    });
  };

  createTenantMember = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth || !req.tenant) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const result = await this.memberships.createWithNewUser(
      req.auth.userId,
      req.tenant.salonId,
      { ...req.body, role: "BARBER" },
    );
    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        membership: { id: result.membershipId, salonId: req.tenant.salonId },
      },
    });
  };

  attachExistingMember = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth || typeof req.params.salonId !== "string") {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const membership = await this.memberships.attachExistingUser(
      req.auth.userId,
      req.params.salonId,
      req.body,
    );
    res.status(201).json({
      success: true,
      data: { membership: { id: membership.id, userId: membership.userId, salonId: membership.salonId, role: membership.role } },
    });
  };

  attachExistingTenantMember = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth || !req.tenant) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    const membership = await this.memberships.attachExistingUser(
      req.auth.userId,
      req.tenant.salonId,
      req.body,
    );
    res.status(201).json({
      success: true,
      data: { membership: { id: membership.id, userId: membership.userId, salonId: membership.salonId, role: membership.role } },
    });
  };
}
