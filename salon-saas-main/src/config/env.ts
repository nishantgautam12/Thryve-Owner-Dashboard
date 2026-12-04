import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ADMIN_BOOTSTRAP_EMAIL: z.string().email().optional(),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().min(12).optional(),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
}).superRefine((environment, context) => {
  if (environment.JWT_ACCESS_SECRET === environment.JWT_REFRESH_SECRET) {
    context.addIssue({
      code: "custom",
      path: ["JWT_REFRESH_SECRET"],
      message: "JWT access and refresh secrets must be different",
    });
  }
  if (
    environment.NODE_ENV === "production" &&
    [environment.JWT_ACCESS_SECRET, environment.JWT_REFRESH_SECRET]
      .some((secret) => secret.toLowerCase().includes("replace-with"))
  ) {
    context.addIssue({
      code: "custom",
      path: ["JWT_ACCESS_SECRET"],
      message: "Production JWT secrets must not use example placeholders",
    });
  }
});

export type Environment = z.infer<typeof envSchema>;

export function loadEnvironment(source: NodeJS.ProcessEnv = process.env): Environment {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map(({ path, code, message }) => `${path.join(".") || "environment"} (${code}): ${message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  if (Boolean(parsed.data.ADMIN_BOOTSTRAP_EMAIL) !== Boolean(parsed.data.ADMIN_BOOTSTRAP_PASSWORD)) {
    throw new Error("Invalid environment configuration: bootstrap email and password must be provided together");
  }
  return parsed.data;
}

