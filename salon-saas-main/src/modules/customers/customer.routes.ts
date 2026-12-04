import { Router } from "express";
import { authenticate, authorizeSalonRole, requireSalonMembership } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import { CustomerController } from "./customer.controller.js";
import { customerParamsSchema, customerSearchSchema } from "./customer.validation.js";

export function createCustomerRouter(authService: AuthService): Router {
  const router = Router();
  const controller = new CustomerController();
  const requireAuth = authenticate(authService);
  router.get(
    "/salons/:salonId/customers",
    requireAuth,
    validateRequest({ params: customerParamsSchema.omit({ customerId: true }), query: customerSearchSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.list,
  );
  router.get(
    "/salons/:salonId/customers/:customerId",
    requireAuth,
    validateRequest({ params: customerParamsSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.getProfile,
  );
  router.get(
    "/salons/:salonId/customers/:customerId/visits",
    requireAuth,
    validateRequest({
      params: customerParamsSchema,
      query: customerSearchSchema.pick({ page: true, pageSize: true }),
    }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    controller.getHistory,
  );
  return router;
}
