import { config as loadDotenv } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

loadDotenv({
  path: fileURLToPath(new URL("../../../.env", import.meta.url)),
  quiet: true,
});

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  LOG_LEVEL: z
    .enum(["trace", "debug", "info", "warn", "error", "fatal"])
    .default("info"),
  DATABASE_URL: z.string().min(1),
  RABBITMQ_URL: z.string().min(1),
  API_PORT: z.coerce.number().default(3000),
  STATUS_PORT: z.coerce.number().default(3001),
  API_KEYS: z.string().default("dev-key-123"),
  WEBHOOK_SECRET: z.string().default("dev-webhook-secret"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().default(1025),
  PREFETCH: z.coerce.number().default(5),
  PROVIDER_FAIL_RATE: z.coerce.number().default(0),
  SMS_RATE_PER_SEC: z.coerce.number().default(5),
});

export const env = schema.parse(process.env);
