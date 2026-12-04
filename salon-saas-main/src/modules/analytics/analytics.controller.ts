import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { analyticsQuerySchema } from "./analytics.validation.js";
import { AnalyticsService } from "./analytics.service.js";

export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  dashboard = async (req: Request, res: Response): Promise<void> => {
    const dashboard = await this.analytics.dashboard(this.userId(req), this.salonId(req));
    res.status(200).json({ success: true, data: { dashboard } });
  };

  getAnalytics = async (req: Request, res: Response): Promise<void> => {
    const query = analyticsQuerySchema.parse(req.query);
    const analytics = await this.analytics.analytics(
      this.userId(req),
      this.salonId(req),
      query.from,
      query.to,
    );
    res.status(200).json({ success: true, data: { analytics } });
  };

  private userId(req: Request): string {
    if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    return req.auth.userId;
  }

  private salonId(req: Request): string {
    if (!req.tenant) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    return req.tenant.salonId;
  }
}
