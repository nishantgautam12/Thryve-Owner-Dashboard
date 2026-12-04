import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../src/app.js";
import { createLogger } from "../../src/config/logger.js";

const logger = createLogger("silent");
const app = createApp(logger, "http://localhost:5173", false, {
  accessSecret: "a".repeat(32),
  refreshSecret: "b".repeat(32),
});

describe("health endpoints", () => {
  afterAll(async () => {
    await mongoose.disconnect();
  });

  it("returns liveness without MongoDB", async () => {
    const response = await request(app).get("/api/v1/health/live");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { status: "ok" },
    });
  });

  it("returns readiness unavailable when MongoDB is disconnected", async () => {
    const response = await request(app).get("/api/v1/health/ready");
    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
  });

  it("returns a request ID and rejects a disallowed CORS origin", async () => {
    const response = await request(app)
      .get("/api/v1/health/live")
      .set("Origin", "https://not-allowed.example");

    expect(response.status).toBe(403);
    expect(response.headers["x-request-id"]).toBeDefined();
  });
});
