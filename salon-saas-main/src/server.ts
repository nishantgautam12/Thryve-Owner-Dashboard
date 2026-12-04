import "dotenv/config";
import type { Server } from "node:http";
import mongoose from "mongoose";
import { loadEnvironment } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { createApp } from "./app.js";
import { EventBus } from "./modules/realtime/event-publisher.js";
import { attachRealtimeServer } from "./modules/realtime/socket-server.js";

const environment = loadEnvironment();
const logger = createLogger(environment.LOG_LEVEL);
const eventBus = new EventBus();
const authConfiguration = {
  accessSecret: environment.JWT_ACCESS_SECRET,
  refreshSecret: environment.JWT_REFRESH_SECRET,
};
const app = createApp(
  logger,
  environment.CORS_ORIGINS,
  environment.NODE_ENV === "production",
  authConfiguration,
  eventBus,
);

let httpServer: Server | undefined;

async function start(): Promise<void> {
  await connectDatabase(environment.MONGODB_URI, logger);
  httpServer = app.listen(environment.PORT, () => {
    logger.info({ port: environment.PORT }, "HTTP server started");
  });
  attachRealtimeServer(httpServer, authConfiguration, environment.CORS_ORIGINS, eventBus);
}

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Graceful shutdown started");
  if (httpServer) {
    await new Promise<void>((resolve, reject) => {
      httpServer?.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await disconnectDatabase(logger);
  process.exit(0);
}

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.once("SIGINT", () => {
  void shutdown("SIGINT");
});

void start().catch((error: unknown) => {
  logger.fatal({ err: error }, "Application startup failed");
  void mongoose.disconnect();
  process.exit(1);
});

