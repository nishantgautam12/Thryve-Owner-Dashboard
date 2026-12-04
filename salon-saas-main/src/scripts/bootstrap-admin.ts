import "dotenv/config";
import { createLogger } from "../config/logger.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { loadEnvironment } from "../config/env.js";
import { bootstrapSuperAdmin } from "../modules/users/bootstrap.service.js";

async function bootstrap(): Promise<void> {
  const environment = loadEnvironment();
  const logger = createLogger(environment.LOG_LEVEL);
  if (!environment.ADMIN_BOOTSTRAP_EMAIL || !environment.ADMIN_BOOTSTRAP_PASSWORD) {
    throw new Error("Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD to bootstrap the administrator");
  }

  await connectDatabase(environment.MONGODB_URI, logger);
  try {
    await bootstrapSuperAdmin(
      environment.ADMIN_BOOTSTRAP_EMAIL,
      environment.ADMIN_BOOTSTRAP_PASSWORD,
    );
    logger.info("Super Admin bootstrap completed");
  } finally {
    await disconnectDatabase(logger);
  }
}

void bootstrap().catch((error: unknown) => {
  const logger = createLogger(process.env.LOG_LEVEL ?? "info");
  logger.error({ err: error }, "Super Admin bootstrap failed");
  process.exitCode = 1;
});
