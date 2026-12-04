import { z } from "zod";

export const customerSearchSchema = z.object({
  query: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const customerParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
  customerId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

