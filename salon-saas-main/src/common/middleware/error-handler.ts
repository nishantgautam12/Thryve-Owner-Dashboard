import type { NextFunction, Request, Response } from "express";
import type { Logger } from "pino";
import { ZodError } from "zod";
import { AppError } from "../errors/app-error.js";

export function createErrorHandler(logger: Logger, isProduction: boolean) {
  return (error: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: error.issues.map(({ path, code, message }) => ({ path, code, message })),
        },
        requestId: req.requestId,
      });
      return;
    }

    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
        requestId: req.requestId,
      });
      return;
    }

    if (error instanceof Error && error.message === "Origin is not allowed by CORS") {
      res.status(403).json({
        success: false,
        error: { code: "CORS_ORIGIN_NOT_ALLOWED", message: "Origin is not allowed" },
        requestId: req.requestId,
      });
      return;
    }

    logger.error({ err: error, requestId: req.requestId }, "Unhandled request error");
    res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: isProduction ? "An unexpected error occurred" : "Unhandled request error",
      },
      requestId: req.requestId,
    });
  };
}

