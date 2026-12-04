import type { AuthPrincipal } from "../modules/auth/auth.service.js";
import type { SalonRole } from "../modules/memberships/salon-membership.model.js";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPrincipal;
      tenant?: { salonId: string; membershipRole: SalonRole };
    }
  }
}

export {};
