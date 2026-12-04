import { Router } from "express";
import type { Logger } from "pino";
import type { AuthConfiguration } from "../app.js";
import { createAuthRouter } from "../modules/auth/auth.routes.js";
import { AuthService } from "../modules/auth/auth.service.js";
import { createSalonRouter } from "../modules/salons/salon.routes.js";
import { createAdminUserRouter } from "../modules/users/user.routes.js";
import { openApiDocument } from "../openapi/openapi.js";
import { createServiceRouter } from "../modules/services/service.routes.js";
import { createCustomerRouter } from "../modules/customers/customer.routes.js";
import { QueueService } from "../modules/queue/queue.service.js";
import { VisitService } from "../modules/visits/visit.service.js";
import { createPublicRouter } from "../modules/public/public.routes.js";
import { silentEventPublisher, type EventPublisher } from "../modules/realtime/event-publisher.js";
import { createOperationsRouter } from "../modules/visits/operations.routes.js";
import { createMonitorRouter } from "../modules/monitor/monitor.routes.js";
import { createAnalyticsRouter } from "../modules/analytics/analytics.routes.js";

export function apiRouter(
  logger: Logger,
  configuration: AuthConfiguration,
  eventPublisher: EventPublisher = silentEventPublisher,
): Router {
  const router = Router();
  const authService = new AuthService(configuration);
  const queueService = new QueueService(configuration.refreshSecret, eventPublisher);
  const visitService = new VisitService(configuration.refreshSecret, queueService, eventPublisher);
  router.use(createAuthRouter(configuration));
  router.use(createSalonRouter(authService));
  router.use(createServiceRouter(authService));
  router.use(createCustomerRouter(authService));
  router.use(createPublicRouter(queueService, visitService));
  router.use(createOperationsRouter(authService, queueService, visitService));
  router.use(createMonitorRouter(authService, queueService, configuration.refreshSecret));
  router.use(createAnalyticsRouter(authService, queueService));
  router.use(createAdminUserRouter(authService));
  router.get("/openapi.json", (_req, res) => {
    res.status(200).json(openApiDocument);
  });
  logger.debug("Stage 4 API routes registered");
  return router;
}
