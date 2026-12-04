import { z } from "zod";

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Expected a valid calendar date");

export const analyticsParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

export const analyticsQuerySchema = z.object({
  from: localDateSchema,
  to: localDateSchema,
}).strict().refine((query) => query.from <= query.to, {
  message: "'from' must be on or before 'to'",
  path: ["from"],
});
