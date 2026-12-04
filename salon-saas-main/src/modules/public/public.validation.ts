import { z } from "zod";

export const salonSlugParamsSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160),
}).strict();

export const publicQueueJoinSchema = z.object({
  customerName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(8).max(24),
  serviceIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(10)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate services are not allowed"),
  requestedBarberProfileId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  notificationConsent: z.object({
    webPush: z.boolean().default(false),
    whatsapp: z.boolean().default(false),
    sms: z.boolean().default(false),
  }).strict().optional(),
}).strict();

export const trackingTokenSchema = z.object({
  token: z.string().min(32).max(256),
}).strict();
