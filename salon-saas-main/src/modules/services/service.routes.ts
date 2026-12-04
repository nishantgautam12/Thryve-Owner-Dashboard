import { Router } from "express";
import { authenticate, authorizeSalonRole, requireSalonMembership } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import { ServiceController } from "./service.controller.js";
import {
  createServiceSchema,
  salonServiceParamsSchema,
  serviceParamsSchema,
  serviceSearchSchema,
  updateServiceSchema,
} from "./service.validation.js";

export function createServiceRouter(authService: AuthService): Router {
  const router = Router();
  const controller = new ServiceController();
  const requireAuth = authenticate(authService);
  router.get(
    "/salons/:salonId/services",
    requireAuth,
    validateRequest({ params: salonServiceParamsSchema, query: serviceSearchSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.listOwner,
  );
  router.post(
    "/salons/:salonId/services",
    requireAuth,
    validateRequest({ params: salonServiceParamsSchema, body: createServiceSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.create,
  );
  router.get(
    "/salons/:salonId/services/:serviceId",
    requireAuth,
    validateRequest({ params: serviceParamsSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.get,
  );
  router.patch(
    "/salons/:salonId/services/:serviceId",
    requireAuth,
    validateRequest({ params: serviceParamsSchema, body: updateServiceSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.update,
  );
  return router;
}
