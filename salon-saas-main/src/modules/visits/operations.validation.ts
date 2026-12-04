import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const visitParamsSchema = z.object({
  salonId: objectId,
  visitId: objectId,
}).strict();

export const salonOperationsParamsSchema = z.object({ salonId: objectId }).strict();

export const visitListQuerySchema = z.object({
  status: z.enum(["WAITING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "SKIPPED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const addVisitServiceSchema = z.object({ serviceId: objectId }).strict();

export const barberAvailabilitySchema = z.object({
  availability: z.enum(["AVAILABLE", "OFFLINE"]),
}).strict();

export const walkInSchema = z.object({
  customerName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(8).max(24),
  serviceIds: z.array(objectId).min(1).max(10)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate services are not allowed"),
  requestedBarberProfileId: objectId.optional(),
  notificationConsent: z.object({
    webPush: z.boolean().default(false),
    whatsapp: z.boolean().default(false),
    sms: z.boolean().default(false),
  }).strict().optional(),
}).strict();
