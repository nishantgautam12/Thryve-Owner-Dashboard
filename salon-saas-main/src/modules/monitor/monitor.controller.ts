import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { MonitorService } from "./monitor.service.js";

export class MonitorController {
  constructor(private readonly monitors: MonitorService) {}

  createToken = async (req: Request, res: Response): Promise<void> => {
    const token = await this.monitors.create(this.userId(req), this.salonId(req));
    res.status(201).json({ success: true, data: token });
  };

  revokeToken = async (req: Request, res: Response): Promise<void> => {
    await this.monitors.revoke(this.userId(req), this.salonId(req), this.tokenId(req));
    res.status(200).json({ success: true, data: { revoked: true } });
  };

  getPublicState = async (req: Request, res: Response): Promise<void> => {
    const token = req.get("X-Monitor-Token");
    if (!token) throw new AppError(401, "INVALID_MONITOR_TOKEN", "Monitor token is required");
    const state = await this.monitors.getPublicState(this.slug(req), token);
    res.status(200).json({ success: true, data: state });
  };

  private userId(req: Request): string {
    if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    return req.auth.userId;
  }

  private salonId(req: Request): string {
    if (typeof req.params.salonId !== "string") {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return req.params.salonId;
  }

  private tokenId(req: Request): string {
    if (typeof req.params.tokenId !== "string") {
      throw new AppError(404, "MONITOR_TOKEN_NOT_FOUND", "Monitor token not found");
    }
    return req.params.tokenId;
  }

  private slug(req: Request): string {
    if (typeof req.params.slug !== "string") {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return req.params.slug;
  }
}
