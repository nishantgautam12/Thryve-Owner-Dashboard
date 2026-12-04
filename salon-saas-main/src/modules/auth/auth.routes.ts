import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../../common/middleware/auth.middleware.js";
import { validateRequest } from "../../common/middleware/validate-request.js";
import type { AuthConfiguration } from "../../app.js";
import { AuthService } from "./auth.service.js";
import { AuthController } from "./auth.controller.js";
import { changePasswordSchema, loginSchema, refreshSchema } from "./auth.validation.js";

export function createAuthRouter(configuration: AuthConfiguration): Router {
  const router = Router();
  const authService = new AuthService(configuration);
  const controller = new AuthController(authService);
  const loginLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 8,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many authentication attempts" },
        requestId: req.requestId,
      });
    },
  });
  const refreshLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many authentication attempts" },
        requestId: req.requestId,
      });
    },
  });
  const requireAuth = authenticate(authService);

  router.post("/auth/login", loginLimiter, validateRequest({ body: loginSchema }), controller.login);
  router.post("/auth/refresh", refreshLimiter, validateRequest({ body: refreshSchema }), controller.refresh);
  router.post("/auth/logout", requireAuth, controller.logout);
  router.post("/auth/logout-all", requireAuth, controller.logoutAll);
  router.get("/auth/me", requireAuth, controller.me);
  router.post(
    "/auth/change-password",
    requireAuth,
    validateRequest({ body: changePasswordSchema }),
    controller.changePassword,
  );
  return router;
}

export function createAuthService(configuration: AuthConfiguration): AuthService {
  return new AuthService(configuration);
}
