import { describe, expect, it } from "vitest";
import { loadEnvironment } from "../../src/config/env.js";

describe("loadEnvironment", () => {
  it("rejects missing required database configuration", () => {
    expect(() => loadEnvironment({ NODE_ENV: "test" })).toThrow();
  });

  it("loads valid foundation configuration", () => {
    const env = loadEnvironment({
      NODE_ENV: "test",
      MONGODB_URI: "mongodb://127.0.0.1:27017/salon_saas_test",
      JWT_ACCESS_SECRET: "a".repeat(32),
      JWT_REFRESH_SECRET: "b".repeat(32),
      CORS_ORIGINS: "http://localhost:5173",
    });

    expect(env.PORT).toBe(3000);
    expect(env.MONGODB_URI).toContain("salon_saas_test");
  });

  it("rejects example secrets in production", () => {
    expect(() => loadEnvironment({
      NODE_ENV: "production",
      MONGODB_URI: "mongodb://127.0.0.1:27017/salon_saas",
      JWT_ACCESS_SECRET: "replace-with-at-least-32-random-characters",
      JWT_REFRESH_SECRET: "another-replace-with-at-least-32-random-characters",
    })).toThrow();
  });

  it("does not echo invalid secret values in configuration errors", () => {
    const secret = "sensitive-access-key";
    let message = "";
    try {
      loadEnvironment({
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://127.0.0.1:27017/salon_saas_test",
        JWT_ACCESS_SECRET: secret,
        JWT_REFRESH_SECRET: "a-valid-refresh-secret-long-enough-123",
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).not.toContain(secret);
  });
});

