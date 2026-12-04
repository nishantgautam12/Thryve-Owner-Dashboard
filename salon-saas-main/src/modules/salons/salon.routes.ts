import { Router } from "express";
import {
  authenticate,
  authorizePlatformAdmin,
  authorizeSalonRole,
  requireSalonMembership,
} from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthService } from "../auth/auth.service.js";
import {
  attachMembershipSchema,
  createTenantBarberSchema,
  membershipParamsSchema,
  membershipStatusSchema,
} from "../users/user.validation.js";
import { UserController } from "../users/user.controller.js";
import { SalonController } from "./salon.controller.js";
import {
  createSalonSchema,
  salonIdParamsSchema,
  updateAdminSalonSchema,
  updateSalonProfileSchema,
} from "./salon.validation.js";

export function createSalonRouter(authService: AuthService): Router {
  const router = Router();
  const salons = new SalonController();
  const users = new UserController();
  const requireAuth = authenticate(authService);
  const validateSalonId = validateRequest({ params: salonIdParamsSchema });

  router.post(
    "/admin/salons",
    requireAuth,
    authorizePlatformAdmin,
    validateRequest({ body: createSalonSchema }),
    salons.create,
  );
  router.get("/admin/salons", requireAuth, authorizePlatformAdmin, salons.list);
  router.get(
    "/admin/salons/:salonId",
    requireAuth,
    authorizePlatformAdmin,
    validateSalonId,
    salons.getAdminSalon,
  );
  router.patch(
    "/admin/salons/:salonId",
    requireAuth,
    authorizePlatformAdmin,
    validateRequest({ params: salonIdParamsSchema, body: updateAdminSalonSchema }),
    salons.updateAdminSalon,
  );

  router.get(
    "/salons/:salonId",
    requireAuth,
    validateSalonId,
    requireSalonMembership,
    salons.getProfile,
  );
  router.patch(
    "/salons/:salonId",
    requireAuth,
    validateRequest({ params: salonIdParamsSchema, body: updateSalonProfileSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    salons.updateProfile,
  );
  router.get(
    "/salons/:salonId/memberships",
    requireAuth,
    validateSalonId,
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    salons.listMemberships,
  );
  router.post(
    "/salons/:salonId/memberships",
    requireAuth,
    validateRequest({ params: salonIdParamsSchema, body: createTenantBarberSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    users.createTenantMember,
  );
  router.post(
    "/salons/:salonId/memberships/attach",
    requireAuth,
    validateRequest({ params: salonIdParamsSchema, body: attachMembershipSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    users.attachExistingTenantMember,
  );
  router.patch(
    "/salons/:salonId/memberships/:membershipId",
    requireAuth,
    validateRequest({ params: membershipParamsSchema, body: membershipStatusSchema }),
    requireSalonMembership,
    authorizeSalonRole("OWNER"),
    salons.updateBarberMembership,
  );
  return router;
}
