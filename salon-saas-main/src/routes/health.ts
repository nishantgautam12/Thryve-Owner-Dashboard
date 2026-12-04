import { Router } from "express";
import mongoose from "mongoose";

export const healthRouter = Router();

healthRouter.get("/health/live", (_req, res) => {
  res.status(200).json({
    success: true,
    data: { status: "ok" },
  });
});

healthRouter.get("/health/ready", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    success: ready,
    data: { status: ready ? "ready" : "not_ready" },
  });
});

