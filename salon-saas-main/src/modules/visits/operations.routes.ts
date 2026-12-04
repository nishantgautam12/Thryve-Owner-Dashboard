import { Router } from "express";
import { authenticate, authorizeSalonRole, requireSalonMembership } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import { QueueService } from "../queue/queue.service.js";
import { OperationsController } from "./operations.controller.js";
import {
  addVisitServiceSchema,
  barberAvailabilitySchema,
  salonOperationsParamsSchema,
  visitListQuerySchema,
  visitParamsSchema,
  walkInSchema,
} from "./operations.validation.js";
import { VisitService } from "./visit.service.js";

export function createOperationsRouter(
  authService: AuthService,
  queue: QueueService,
  visits: VisitService,
): Router {
  const router = Router();
  const controller = new OperationsController(queue, visits);
  const requireAuth = authenticate(authService);
  const requireTenant = [requireAuth, requireSalonMembership];

  router.get(
    "/salons/:salonId/queue",
    ...requireTenant,
    validateRequest({ params: salonOperationsParamsSchema }),
    authorizeSalonRole("OWNER", "BARBER"),
    controller.getQueue,
  );
  router.post(
    "/salons/:salonId/walk-ins",
    ...requireTenant,
    validateRequest({ params: salonOperationsParamsSchema, body: walkInSchema }),
    authorizeSalonRole("OWNER", "BARBER"),
    controller.createWalkIn,
  );
  router.get(
    "/salons/:salonId/visits",
    ...requireTenant,
    validateRequest({ params: salonOperationsParamsSchema, query: visitListQuerySchema }),
    authorizeSalonRole("OWNER", "BARBER"),
    controller.listVisits,
  );
  router.get(
    "/salons/:salonId/visits/:visitId",
    ...requireTenant,
    validateRequest({ params: visitParamsSchema }),
    authorizeSalonRole("OWNER", "BARBER"),
    controller.getVisit,
  );
  router.post(
    "/salons/:salonId/visits/:visitId/skip",
    ...requireTenant,
    validateRequest({ params: visitParamsSchema }),
    authorizeSalonRole("OWNER", "BARBER"),
    controller.skipVisit,
  );
  router.post(
    "/salons/:salonId/visits/:visitId/tracking-token",
    ...requireTenant,
    validateRequest({ params: visitParamsSchema }),
    authorizeSalonRole("OWNER"),
    controller.rotateTrackingToken,
  );
  router.patch(
    "/salons/:salonId/barber/availability",
    ...requireTenant,
    validateRequest({ params: salonOperationsParamsSchema, body: barberAvailabilitySchema }),
    authorizeSalonRole("BARBER"),
    controller.setAvailability,
  );
  router.post(
    "/salons/:salonId/visits/:visitId/start",
    ...requireTenant,
    validateRequest({ params: visitParamsSchema }),
    authorizeSalonRole("BARBER"),
    controller.startVisit,
  );
  router.post(
    "/salons/:salonId/visits/:visitId/services",
    ...requireTenant,
    validateRequest({ params: visitParamsSchema, body: addVisitServiceSchema }),
    authorizeSalonRole("BARBER"),
    controller.addService,
  );
  router.post(
    "/salons/:salonId/visits/:visitId/complete",
    ...requireTenant,
    validateRequest({ params: visitParamsSchema }),
    authorizeSalonRole("BARBER"),
    controller.completeVisit,
  );
  return router;
}
