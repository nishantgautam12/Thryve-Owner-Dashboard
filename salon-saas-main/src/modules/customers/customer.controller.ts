import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { CustomerService } from "./customer.service.js";
import { customerSearchSchema } from "./customer.validation.js";

export class CustomerController {
  constructor(private readonly customers = new CustomerService()) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const search = customerSearchSchema.parse(req.query);
    const result = await this.customers.listForOwner(
      this.requireUserId(req),
      this.requireTenantId(req),
      search,
    );
    res.status(200).json({ success: true, data: result });
  };

  getProfile = async (req: Request, res: Response): Promise<void> => {
    const result = await this.customers.getProfile(
      this.requireUserId(req),
      this.requireTenantId(req),
      this.requireCustomerId(req),
    );
    res.status(200).json({ success: true, data: { customer: result } });
  };

  getHistory = async (req: Request, res: Response): Promise<void> => {
    const query = customerSearchSchema.pick({ page: true, pageSize: true }).parse(req.query);
    const result = await this.customers.getVisitHistory(
      this.requireUserId(req),
      this.requireTenantId(req),
      this.requireCustomerId(req),
      query.page,
      query.pageSize,
    );
    res.status(200).json({ success: true, data: result });
  };

  private requireUserId(req: Request): string {
    if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    return req.auth.userId;
  }

  private requireTenantId(req: Request): string {
    if (!req.tenant) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    return req.tenant.salonId;
  }

  private requireCustomerId(req: Request): string {
    if (typeof req.params.customerId !== "string") {
      throw new AppError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
    }
    return req.params.customerId;
  }
}
