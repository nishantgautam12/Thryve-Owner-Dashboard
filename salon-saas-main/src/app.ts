import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import { createCorsOptions } from "./config/cors.js";
import { requestId } from "./common/middleware/request-id.js";
import { createErrorHandler } from "./common/middleware/error-handler.js";
import { healthRouter } from "./routes/health.js";
import { apiRouter } from "./routes/api.js";
import { silentEventPublisher, type EventPublisher } from "./modules/realtime/event-publisher.js";

export interface AuthConfiguration {
  accessSecret: string;
  refreshSecret: string;
}

export function createApp(
  logger: Logger,
  corsOrigins: string,
  isProduction: boolean,
  authConfiguration: AuthConfiguration,
  eventPublisher: EventPublisher = silentEventPublisher,
) {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(requestId);
  app.use(pinoHttp({ logger }));
  app.use(cors(createCorsOptions(corsOrigins)));
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: isProduction ? 120 : 1_000,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );

  app.use("/api/v1", healthRouter);
  app.use("/api/v1", apiRouter(logger, authConfiguration, eventPublisher));
  app.use("/api/v1", (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });
  app.use(createErrorHandler(logger, isProduction));

  return app;
}

