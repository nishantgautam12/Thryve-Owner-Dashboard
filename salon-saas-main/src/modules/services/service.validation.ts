import { z } from "zod";

const serviceFields = {
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  price: z.number().finite().min(0).max(1_000_000),
  estimatedDuration: z.number().int().min(1).max(720),
  category: z.string().trim().min(1).max(80),
};

export const createServiceSchema = z.object(serviceFields).strict();
export const updateServiceSchema = z.object({
  name: serviceFields.name.optional(),
  description: serviceFields.description.optional(),
  price: serviceFields.price.optional(),
  estimatedDuration: serviceFields.estimatedDuration.optional(),
  category: serviceFields.category.optional(),
  active: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one field must be provided",
});

export const serviceParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
  serviceId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

export const salonServiceParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

export const serviceSearchSchema = z.object({
  query: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  active: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const publicSalonSlugSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160),
}).strict();
