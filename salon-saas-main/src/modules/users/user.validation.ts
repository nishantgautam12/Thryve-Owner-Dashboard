import { z } from "zod";

export const createMemberUserSchema = z.object({
  email: z.email(),
  password: z.string().min(12).max(256),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(3).max(30).optional(),
  role: z.enum(["OWNER", "BARBER"]),
}).strict();

export const createTenantBarberSchema = z.object({
  email: z.email(),
  password: z.string().min(12).max(256),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(3).max(30).optional(),
}).strict();

export const attachMembershipSchema = z.object({
  userId: z.string().regex(/^[a-f\d]{24}$/i),
  role: z.enum(["OWNER", "BARBER"]),
}).strict();

export const membershipParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
  membershipId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();

export const membershipStatusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]),
}).strict();

export const salonParamsSchema = z.object({
  salonId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();
