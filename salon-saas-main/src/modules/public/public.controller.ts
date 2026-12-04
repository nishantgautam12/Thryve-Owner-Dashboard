import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { SalonModel } from "../salons/salon.model.js";
import { SalonServiceModel } from "../services/service.model.js";
import { QueueService } from "../queue/queue.service.js";
import { VisitService } from "../visits/visit.service.js";
import { getOperatingWindow } from "../queue/operating-hours.service.js";

export class PublicController {
  constructor(
    private readonly queue: QueueService,
    private readonly visits: VisitService,
  ) {}

  getSalon = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.getActiveSalon(this.requireSlug(req));
    res.status(200).json({
      success: true,
      data: {
        salon: {
          name: salon.name,
          slug: salon.slug,
          timezone: salon.timezone,
          ...(salon.address ? { address: salon.address } : {}),
          operatingHours: salon.operatingHours,
          queueIntakeEnabled: salon.queueIntakeEnabled,
        },
      },
    });
  };

  getServices = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.getActiveSalon(this.requireSlug(req));
    const services = await SalonServiceModel.find({ salonId: salon._id, active: true })
      .select("name description price estimatedDuration category")
      .sort({ category: 1, name: 1 })
      .lean()
      .exec();
    res.status(200).json({
      success: true,
      data: {
        services: services.map((service) => ({
          id: service._id.toString(),
          name: service.name,
          ...(service.description ? { description: service.description } : {}),
          price: service.price,
          estimatedDuration: service.estimatedDuration,
          category: service.category,
        })),
      },
    });
  };

  getQueueAvailability = async (req: Request, res: Response): Promise<void> => {
    const salon = await this.getActiveSalon(this.requireSlug(req));
    const queue = await this.queue.getQueueState(salon.id);
    let open = false;
    try {
      open = getOperatingWindow(salon).acceptsNow;
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== "SALON_CLOSED") throw error;
    }
    res.status(200).json({
      success: true,
      data: {
        acceptingEntries: salon.queueIntakeEnabled && open,
        waitingCount: queue.waitingCount,
        availableBarbers: queue.availableBarbers,
      },
    });
  };

  joinQueue = async (req: Request, res: Response): Promise<void> => {
    const result = await this.queue.joinPublic(
      this.requireSlug(req),
      req.body,
      this.requireIdempotencyKey(req),
    );
    res.status(201).json({ success: true, data: result });
  };

  trackVisit = async (req: Request, res: Response): Promise<void> => {
    const result = await this.visits.getPublicTracking(req.body.token);
    res.status(200).json({ success: true, data: { visit: result } });
  };

  rejoinSkipped = async (req: Request, res: Response): Promise<void> => {
    const result = await this.queue.rejoinSkipped(req.body.token, this.requireIdempotencyKey(req));
    res.status(200).json({ success: true, data: result });
  };

  private async getActiveSalon(slug: string) {
    const salon = await SalonModel.findOne({ slug, status: "ACTIVE" })
      .select("name slug timezone address operatingHours queueIntakeEnabled")
      .exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    return salon;
  }

  private requireSlug(req: Request): string {
    if (typeof req.params.slug !== "string") {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    return req.params.slug;
  }

  private requireIdempotencyKey(req: Request): string {
    const key = req.get("Idempotency-Key");
    if (!key) throw new AppError(400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
    return key;
  }
}
