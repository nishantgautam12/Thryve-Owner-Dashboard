import type { Request, Response } from "express";
import { AppError } from "../../common/errors/app-error.js";
import { QueueService } from "../queue/queue.service.js";
import { VisitService } from "./visit.service.js";
import { visitListQuerySchema } from "./operations.validation.js";

export class OperationsController {
  constructor(
    private readonly queue: QueueService,
    private readonly visits: VisitService,
  ) {}

  getQueue = async (req: Request, res: Response): Promise<void> => {
    const state = await this.queue.getQueueState(this.salonId(req));
    res.status(200).json({ success: true, data: { queue: state } });
  };

  createWalkIn = async (req: Request, res: Response): Promise<void> => {
    const result = await this.queue.createManualWalkIn(
      this.userId(req),
      this.salonId(req),
      req.body,
      this.idempotencyKey(req),
    );
    res.status(201).json({ success: true, data: result });
  };

  listVisits = async (req: Request, res: Response): Promise<void> => {
    const query = visitListQuerySchema.parse(req.query);
    const result = await this.visits.listForStaff(
      this.userId(req),
      this.salonId(req),
      query.status,
      query.page,
      query.pageSize,
    );
    res.status(200).json({ success: true, data: result });
  };

  getVisit = async (req: Request, res: Response): Promise<void> => {
    const visit = await this.visits.getForStaff(this.userId(req), this.salonId(req), this.visitId(req));
    res.status(200).json({ success: true, data: { visit } });
  };

  setAvailability = async (req: Request, res: Response): Promise<void> => {
    const profile = await this.queue.setBarberAvailability(
      this.userId(req),
      this.salonId(req),
      req.body.availability,
    );
    res.status(200).json({
      success: true,
      data: { availability: profile.availability },
    });
  };

  addService = async (req: Request, res: Response): Promise<void> => {
    const visit = await this.visits.addService(
      this.userId(req),
      this.salonId(req),
      this.visitId(req),
      req.body.serviceId,
    );
    res.status(200).json({ success: true, data: { visit } });
  };

  startVisit = async (req: Request, res: Response): Promise<void> => {
    const visit = await this.visits.start(this.userId(req), this.salonId(req), this.visitId(req));
    res.status(200).json({ success: true, data: { visit } });
  };

  completeVisit = async (req: Request, res: Response): Promise<void> => {
    const visit = await this.visits.complete(this.userId(req), this.salonId(req), this.visitId(req));
    res.status(200).json({ success: true, data: { visit } });
  };

  skipVisit = async (req: Request, res: Response): Promise<void> => {
    const visit = await this.visits.skip(this.userId(req), this.salonId(req), this.visitId(req));
    res.status(200).json({ success: true, data: { visit } });
  };

  rotateTrackingToken = async (req: Request, res: Response): Promise<void> => {
    const token = await this.visits.rotateTrackingToken(
      this.userId(req),
      this.salonId(req),
      this.visitId(req),
    );
    res.status(200).json({ success: true, data: token });
  };

  private userId(req: Request): string {
    if (!req.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    return req.auth.userId;
  }

  private salonId(req: Request): string {
    if (!req.tenant) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    return req.tenant.salonId;
  }

  private visitId(req: Request): string {
    if (typeof req.params.visitId !== "string") {
      throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
    }
    return req.params.visitId;
  }

  private idempotencyKey(req: Request): string {
    const key = req.get("Idempotency-Key");
    if (!key) throw new AppError(400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
    return key;
  }
}
