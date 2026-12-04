import { Router } from "express";
import { authenticate, authorizePlatformAdmin } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import { MembershipService } from "../memberships/membership.service.js";
import { UserController } from "./user.controller.js";
import {
  attachMembershipSchema,
  createMemberUserSchema,
  salonParamsSchema,
} from "./user.validation.js";

export function createAdminUserRouter(authService: AuthService): Router {
  const router = Router();
  const controller = new UserController(new MembershipService());
  router.post(
    "/admin/salons/:salonId/users",
    authenticate(authService),
    authorizePlatformAdmin,
    validateRequest({ params: salonParamsSchema, body: createMemberUserSchema }),
    controller.createSalonUser,
  );
  router.post(
    "/admin/salons/:salonId/memberships",
    authenticate(authService),
    authorizePlatformAdmin,
    validateRequest({ params: salonParamsSchema, body: attachMembershipSchema }),
    controller.attachExistingMember,
  );
  return router;
}
