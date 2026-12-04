import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { MembershipService } from "../memberships/membership.service.js";
import { SalonService } from "./salon.service.js";

export class SalonController {
  constructor(
    private readonly salons = new SalonService(),
    private readonly memberships = new MembershipService(),
  ) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.salons.create(this.requireUserId(req), req.body);
    res.status(201).json({ success: true, data: { salon } });
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const salons = await this.salons.list(this.requireUserId(req));
    res.status(200).json({ success: true, data: { salons } });
  };

  getAdminSalon = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.salons.getById(this.requireUserId(req), this.requireParam(req));
    res.status(200).json({ success: true, data: { salon } });
  };

  updateAdminSalon = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.salons.update(
      this.requireUserId(req),
      this.requireParam(req),
      req.body,
    );
    res.status(200).json({ success: true, data: { salon } });
  };

  getProfile = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.salons.getForMember(
      this.requireUserId(req),
      this.requireTenantSalonId(req),
    );
    res.status(200).json({ success: true, data: { salon } });
  };

  updateProfile = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.salons.updateForOwner(
      this.requireUserId(req),
      this.requireTenantSalonId(req),
      req.body,
    );
    res.status(200).json({ success: true, data: { salon } });
  };

  listMemberships = async (req: Request, res: Response): Promise<void> => {
    const memberships = await this.memberships.listForSalon(
      this.requireUserId(req),
      this.requireTenantSalonId(req),
    );
    res.status(200).json({ success: true, data: { memberships } });
  };

  updateBarberMembership = async (req: Request, res: Response): Promise<void> => {
    if (typeof req.params.membershipId !== "string") {
      throw new AppError(404, "MEMBERSHIP_NOT_FOUND", "Barber membership not found");
    }
    const membership = await this.memberships.updateBarberStatus(
      this.requireUserId(req),
      this.requireTenantSalonId(req),
      req.params.membershipId,
      req.body.status,
    );
    res.status(200).json({ success: true, data: { membership } });
  };

  private requireUserId(req: Request): string {
    if (!req.auth) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    return req.auth.userId;
  }

  private requireParam(req: Request): string {
    if (typeof req.params.salonId !== "string") {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return req.params.salonId;
  }

  private requireTenantSalonId(req: Request): string {
    if (!req.tenant) {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return req.tenant.salonId;
  }
}
