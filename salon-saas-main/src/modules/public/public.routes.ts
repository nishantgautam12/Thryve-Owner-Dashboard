import { Router } from "express";
import rateLimit from "express-rate-limit";
import { validateRequest } from "../../common/middleware/validate-request.js";
import { QueueService } from "../queue/queue.service.js";
import { VisitService } from "../visits/visit.service.js";
import { PublicController } from "./public.controller.js";
import { publicQueueJoinSchema, salonSlugParamsSchema, trackingTokenSchema } from "./public.validation.js";

export function createPublicRouter(queue: QueueService, visits: VisitService): Router {
  const router = Router();
  const controller = new PublicController(queue, visits);
  const publicLimiter = rateLimit({
    windowMs: 5 * 60_000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many public requests" },
        requestId: req.requestId,
      });
    },
  });
  router.get(
    "/public/salons/:slug",
    publicLimiter,
    validateRequest({ params: salonSlugParamsSchema }),
    controller.getSalon,
  );
  router.get(
    "/public/salons/:slug/services",
    publicLimiter,
    validateRequest({ params: salonSlugParamsSchema }),
    controller.getServices,
  );
  router.get(
    "/public/salons/:slug/queue",
    publicLimiter,
    validateRequest({ params: salonSlugParamsSchema }),
    controller.getQueueAvailability,
  );
  router.post(
    "/public/salons/:slug/visits",
    publicLimiter,
    validateRequest({ params: salonSlugParamsSchema, body: publicQueueJoinSchema }),
    controller.joinQueue,
  );
  router.post(
    "/public/tracking/status",
    publicLimiter,
    validateRequest({ body: trackingTokenSchema }),
    controller.trackVisit,
  );
  router.post(
    "/public/tracking/rejoin",
    publicLimiter,
    validateRequest({ body: trackingTokenSchema }),
    controller.rejoinSkipped,
  );
  return router;
}
