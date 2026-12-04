import { Router } from "express";
import { authenticate, authorizeSalonRole, requireSalonMembership } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import { QueueService } from "../queue/queue.service.js";
import { AnalyticsController } from "./analytics.controller.js";
import { analyticsParamsSchema, analyticsQuerySchema } from "./analytics.validation.js";
import { AnalyticsService } from "./analytics.service.js";

export function createAnalyticsRouter(authService: AuthService, queue: QueueService): Router {
  const router = Router();
  const controller = new AnalyticsController(new AnalyticsService(queue));
  const requireAuth = authenticate(authService);
  router.get(
    "/salons/:salonId/owner/dashboard",
    requireAuth,
    validateRequest({ params: analyticsParamsSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.dashboard,
  );
  router.get(
    "/salons/:salonId/owner/analytics",
    requireAuth,
    validateRequest({ params: analyticsParamsSchema, query: analyticsQuerySchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.getAnalytics,
  );
  return router;
}
