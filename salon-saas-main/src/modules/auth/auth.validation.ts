import { z } from "zod";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(256),
}).strict();

export const refreshSchema = z.object({
  refreshToken: z.string().min(32).max(256),
}).strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(12).max(256),
}).strict();
