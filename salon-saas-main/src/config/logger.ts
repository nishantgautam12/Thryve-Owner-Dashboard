import pino from "pino";

export function createLogger(level: string) {
  return pino({
    level,
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.body.password",
        "req.body.currentPassword",
        "req.body.newPassword",
        "req.body.refreshToken",
        "*.password",
        "*.passwordHash",
        "*.refreshToken",
        "*.currentRefreshTokenHash",
        "*.usedRefreshTokenHashes",
        "*.accessToken",
        "*.tokenHash",
        "*.newPassword",
        "*.currentPassword",
        "*.trackingToken",
        "*.phone",
      ],
      censor: "[REDACTED]",
    },
  });
}

