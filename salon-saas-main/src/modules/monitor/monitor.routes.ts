import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate, authorizePlatformAdmin } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import { QueueService } from "../queue/queue.service.js";
import { MonitorController } from "./monitor.controller.js";
import { MonitorService } from "./monitor.service.js";
import { salonSlugParamsSchema } from "../public/public.validation.js";
import { z } from "zod";

const adminTokenParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
  tokenId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();
const adminSalonParamsSchema = adminTokenParamsSchema.pick({ salonId: true });

export function createMonitorRouter(authService: AuthService, queue: QueueService, tokenSecret: string): Router {
  const router = Router();
  const controller = new MonitorController(new MonitorService(tokenSecret, queue));
  const requireAuth = authenticate(authService);
  const monitorLimiter = rateLimit({
    windowMs: 5 * 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many monitor requests" },
        requestId: req.requestId,
      });
    },
  });
  router.post(
    "/admin/salons/:salonId/monitor-tokens",
    requireAuth,
    authorizePlatformAdmin,
    validateRequest({ params: adminSalonParamsSchema }),
    controller.createToken,
  );
  router.delete(
    "/admin/salons/:salonId/monitor-tokens/:tokenId",
    requireAuth,
    authorizePlatformAdmin,
    validateRequest({ params: adminTokenParamsSchema }),
    controller.revokeToken,
  );
  router.get(
    "/public/monitor/:slug",
    monitorLimiter,
    validateRequest({ params: salonSlugParamsSchema }),
    controller.getPublicState,
  );
  return router;
}
