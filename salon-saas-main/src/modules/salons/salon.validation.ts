import { z } from "zod";

const operatingHoursSchema = z.record(
  z.string(),
  z.object({
    open: z.string().refine(isClockTime, "Expected a valid 24-hour time"),
    close: z.string().refine(isClockTime, "Expected a valid 24-hour time"),
    closed: z.boolean(),
  }).strict(),
);

const timezoneSchema = z.string().trim().min(1).max(100).refine((timezone) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch (error) {
    if (error instanceof RangeError) {
      return false;
    }
    throw error;
  }
}, "Expected a valid IANA timezone");

const addressSchema = z.object({
  line1: z.string().trim().max(200).optional(),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(100).optional(),
}).strict();

export const createSalonSchema = z.object({
  name: z.string().trim().min(1).max(150),
  timezone: timezoneSchema.optional(),
  contactEmail: z.email().optional(),
  phone: z.string().trim().min(3).max(30).optional(),
  address: addressSchema.optional(),
  operatingHours: operatingHoursSchema.optional(),
  queueIntakeEnabled: z.boolean().optional(),
}).strict();

export const updateAdminSalonSchema = createSalonSchema.extend({
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one field must be provided",
});

export const updateSalonProfileSchema = createSalonSchema.partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one field must be provided" },
);

export const salonIdParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

function isClockTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match?.[1] || !match[2]) {
    return false;
  }
  return Number(match[1]) <= 23 && Number(match[2]) <= 59;
}
