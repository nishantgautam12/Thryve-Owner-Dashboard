import { AppError } from "../../common/errors/app-error.js";
import type { OperatingPeriod, Salon } from "../salons/salon.model.js";

export interface OperatingWindow {
  opensAt: Date;
  closesAt: Date;
  permittedUntil: Date;
  acceptsNow: boolean;
}

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: string;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const EXTENSION_MS = 60 * 60_000;

export function getOperatingWindow(salon: Pick<Salon, "timezone" | "operatingHours">, now = new Date()): OperatingWindow {
  const localNow = localParts(now, salon.timezone);
  const today = { year: localNow.year, month: localNow.month, day: localNow.day };
  const yesterday = addLocalDays(today.year, today.month, today.day, -1);
  const todayWindow = makeWindow(today, salon.operatingHours[localNow.weekday.toLowerCase()], salon.timezone, now);
  const yesterdayWeekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" })
    .format(new Date(Date.UTC(yesterday.year, yesterday.month - 1, yesterday.day)))
    .toLowerCase();
  const yesterdayWindow = makeWindow(yesterday, salon.operatingHours[yesterdayWeekday], salon.timezone, now);

  if (
    yesterdayWindow &&
    parseClock(yesterdayWindow.period.close) <= parseClock(yesterdayWindow.period.open) &&
    yesterdayWindow.window.acceptsNow
  ) {
    return yesterdayWindow.window;
  }
  if (todayWindow) return todayWindow.window;
  throw new AppError(409, "SALON_CLOSED", "Queue intake is closed for this salon");
}

export function assertQueueIntakeWindow(
  salon: Pick<Salon, "timezone" | "operatingHours" | "queueIntakeEnabled">,
  projectedCompletionAt: Date,
  now = new Date(),
): OperatingWindow {
  if (!salon.queueIntakeEnabled) {
    throw new AppError(409, "QUEUE_INTAKE_DISABLED", "Queue intake is disabled for this salon");
  }
  const window = getOperatingWindow(salon, now);
  if (!window.acceptsNow || projectedCompletionAt.getTime() >= window.permittedUntil.getTime()) {
    throw new AppError(409, "INTAKE_CUTOFF_REACHED", "Projected service completion is outside the intake window");
  }
  return window;
}

export function zonedLocalTimeToUtc(
  date: Pick<LocalParts, "year" | "month" | "day">,
  hour: number,
  minute: number,
  timezone: string,
): Date {
  return localTimeToUtc(date.year, date.month, date.day, `${pad(hour)}:${pad(minute)}`, timezone);
}

export function localDateBounds(date: Date, timezone: string): { start: Date; end: Date } {
  const local = localParts(date, timezone);
  const next = addLocalDays(local.year, local.month, local.day, 1);
  return {
    start: localTimeToUtc(local.year, local.month, local.day, "00:00", timezone),
    end: localTimeToUtc(next.year, next.month, next.day, "00:00", timezone),
  };
}

export function getLocalWeekday(date: Date, timezone: string): string {
  return localParts(date, timezone).weekday.toLowerCase();
}

function localTimeToUtc(year: number, month: number, day: number, clock: string, timezone: string): Date {
  const [hour, minute] = clock.split(":").map(Number);
  const target = Date.UTC(year, month - 1, day, hour ?? 0, minute ?? 0);
  let guess = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = localParts(new Date(guess), timezone);
    const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
    const correction = target - represented;
    guess += correction;
    if (correction === 0) break;
  }
  return new Date(guess);
}

function localParts(date: Date, timezone: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "long",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.get("year")),
    month: Number(values.get("month")),
    day: Number(values.get("day")),
    hour: Number(values.get("hour")),
    minute: Number(values.get("minute")),
    weekday: values.get("weekday") ?? "sunday",
  };
}

function addLocalDays(year: number, month: number, day: number, days: number) {
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function parseClock(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

function makeWindow(
  date: Pick<LocalParts, "year" | "month" | "day">,
  period: OperatingPeriod | undefined,
  timezone: string,
  now: Date,
): { window: OperatingWindow; period: OperatingPeriod } | undefined {
  if (!period || period.closed) return undefined;
  const opensAt = localTimeToUtc(date.year, date.month, date.day, period.open, timezone);
  const closeMinutes = parseClock(period.close);
  const closeDate = closeMinutes <= parseClock(period.open)
    ? addLocalDays(date.year, date.month, date.day, 1)
    : date;
  const closesAt = localTimeToUtc(closeDate.year, closeDate.month, closeDate.day, period.close, timezone);
  const permittedUntil = new Date(closesAt.getTime() + EXTENSION_MS);
  return {
    period,
    window: {
      opensAt,
      closesAt,
      permittedUntil,
      acceptsNow: now.getTime() >= opensAt.getTime() && now.getTime() < permittedUntil.getTime(),
    },
  };
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function weekdayKeys() {
  return WEEKDAYS;
}
