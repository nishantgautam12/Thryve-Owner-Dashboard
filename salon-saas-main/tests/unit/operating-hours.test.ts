import { describe, expect, it } from "vitest";
import { getOperatingWindow, assertQueueIntakeWindow } from "../../src/modules/queue/operating-hours.service.js";

describe("salon operating windows", () => {
  it("keeps an overnight opening window active after local midnight", () => {
    const salon = {
      timezone: "Asia/Kolkata",
      operatingHours: {
        sunday: { open: "20:00", close: "02:00", closed: false },
        monday: { open: "00:00", close: "00:00", closed: true },
      },
    };
    const window = getOperatingWindow(salon, new Date("2026-08-02T19:30:00.000Z"));
    expect(window.acceptsNow).toBe(true);
    expect(window.closesAt.toISOString()).toBe("2026-08-02T20:30:00.000Z");
  });

  it("rejects completion at the one-hour post-close boundary", () => {
    const salon = {
      timezone: "Asia/Kolkata",
      queueIntakeEnabled: true,
      operatingHours: {
        monday: { open: "09:00", close: "18:00", closed: false },
      },
    };
    const now = new Date("2026-08-03T11:00:00.000Z");
    const window = getOperatingWindow(salon, now);
    expect(window.acceptsNow).toBe(true);
    expect(() => assertQueueIntakeWindow(salon, window.permittedUntil, now))
      .toThrow("Projected service completion is outside the intake window");
  });
});
