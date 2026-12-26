import pino from "pino";
import { env } from "./config";

export type Logger = pino.Logger;

export const createLogger = (name: string): Logger =>
  pino({
    name,
    level: env.LOG_LEVEL,
    ...(env.NODE_ENV === "development"
      ? { transport: { target: "pino-pretty" } }
      : {}),
  });
