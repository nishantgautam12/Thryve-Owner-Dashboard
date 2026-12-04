import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import type { AuthService } from "../../modules/auth/auth.service.js";
import { requireActiveSalonMembership } from "../authorization/salon-authorization.js";

export function authenticate(authService: AuthService): RequestHandler {
  return async (req, _res, next) => {
    try {
      const authorization = req.get("authorization");
      const match = authorization?.match(/^Bearer ([^\s]+)$/i);
      if (!match?.[1]) {
        throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
      }
      req.auth = await authService.authenticateAccessToken(match[1]);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const authorizePlatformAdmin: RequestHandler = (req, _res, next) => {
  if (req.auth?.platformRole !== "SUPER_ADMIN") {
    next(new AppError(403, "PLATFORM_ADMIN_REQUIRED", "Super Admin access is required"));
    return;
  }
  next();
};

export const requireSalonMembership: RequestHandler = async (req, _res, next) => {
  try {
    const userId = req.auth?.userId;
    const salonId = req.params.salonId;
    if (!userId || typeof salonId !== "string") {
      throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    }
    const membership = await requireActiveSalonMembership(userId, salonId);
    req.tenant = { salonId: membership.salonId.toString(), membershipRole: membership.role };
    next();
  } catch (error) {
    next(error);
  }
};

export function authorizeSalonRole(...roles: Array<"OWNER" | "BARBER">): RequestHandler {
  return (req, _res, next) => {
    if (!req.tenant || !roles.includes(req.tenant.membershipRole)) {
      next(new AppError(403, "SALON_ROLE_FORBIDDEN", "This salon role is not authorized"));
      return;
    }
    next();
  };
}
