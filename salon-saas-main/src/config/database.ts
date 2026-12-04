import mongoose from "mongoose";
import type { Logger } from "pino";

export async function connectDatabase(uri: string, logger: Logger): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
  });
  logger.info({ database: mongoose.connection.name }, "MongoDB connected");
}

export async function disconnectDatabase(logger: Logger): Promise<void> {
  await mongoose.disconnect();
  logger.info("MongoDB disconnected");
}

