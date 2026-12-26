import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "@np/shared";
import { PrismaClient } from "../generated/prisma/client";

export * from "../generated/prisma/client";

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });

/** True when a write failed because of a UNIQUE constraint (Prisma error P2002). */
export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "P2002"
  );
}
