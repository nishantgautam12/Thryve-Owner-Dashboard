import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { ServiceService } from "./service.service.js";
import { serviceSearchSchema } from "./service.validation.js";

export class ServiceController {
  constructor(private readonly services = new ServiceService()) {}

  listPublic = async (req: Request, res: Response): Promise<void> => {
    const services = await this.services.listPublic(this.requireTenantId(req));
    res.status(200).json({ success: true, data: { services } });
  };

  listOwner = async (req: Request, res: Response): Promise<void> => {
    const search = serviceSearchSchema.parse(req.query);
    const result = await this.services.listForOwner(
      this.requireUserId(req),
      this.requireTenantId(req),
      search,
    );
    res.status(200).json({ success: true, data: result });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const service = await this.services.create(
      this.requireUserId(req),
      this.requireTenantId(req),
      req.body,
    );
    res.status(201).json({ success: true, data: { service } });
  };

  get = async (req: Request, res: Response): Promise<void> => {
    const service = await this.services.get(
      this.requireUserId(req),
      this.requireTenantId(req),
      this.requireServiceId(req),
    );
    res.status(200).json({ success: true, data: { service } });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const service = await this.services.update(
      this.requireUserId(req),
      this.requireTenantId(req),
      this.requireServiceId(req),
      req.body,
    );
    res.status(200).json({ success: true, data: { service } });
  };

  private requireUserId(req: Request): string {
    if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    return req.auth.userId;
  }

  private requireTenantId(req: Request): string {
    if (!req.tenant) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    return req.tenant.salonId;
  }

  private requireServiceId(req: Request): string {
    if (typeof req.params.serviceId !== "string") {
      throw new AppError(404, "SERVICE_NOT_FOUND", "Service not found");
    }
    return req.params.serviceId;
  }
}
