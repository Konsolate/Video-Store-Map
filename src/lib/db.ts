import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import type { Config } from "@libsql/client";

/**
 * Database client.
 *
 * Works in two modes via the DATABASE_URL env var:
 *
 *  - Local dev:  DATABASE_URL=file:/home/z/my-project/db/custom.db
 *                (or a relative file: URL — uses the local SQLite file)
 *
 *  - Production: DATABASE_URL=libsql://<your-db>.turso.io?authToken=<token>
 *                (Turso / libSQL serverless)
 *
 * The libSQL adapter is used in both cases so the same Prisma schema
 * works identically in dev and prod. The adapter accepts both `file:`
 * and `libsql://` URLs.
 */
function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. For local dev, set it to file:./db/custom.db. " +
        "For production, set it to libsql://<your-db>.turso.io?authToken=<token>.",
    );
  }

  // Build the libSQL Config object. Only include authToken when set,
  // to avoid passing the literal string "undefined" through to the
  // underlying HTTP client.
  const config: Config = { url };
  if (process.env.DATABASE_AUTH_TOKEN) {
    config.authToken = process.env.DATABASE_AUTH_TOKEN;
  }

  const adapter = new PrismaLibSQL(config);

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "production" ? ["error", "warn"] : ["query", "error", "warn"],
  });
}

const globalForPrisma = globalThis as unknown as {
  // Use a versioned cache key so changes to db.ts (e.g., adapter swap)
  // force a fresh PrismaClient instance instead of reusing a stale one.
  prismaV2?: PrismaClient | undefined;
  prisma?: PrismaClient | undefined;
};

// Bust any older cached client (created before the libSQL adapter swap).
if (globalForPrisma.prisma && !globalForPrisma.prismaV2) {
  try {
    void globalForPrisma.prisma.$disconnect();
  } catch {
    // ignore
  }
  globalForPrisma.prisma = undefined;
}

export const db = globalForPrisma.prismaV2 ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaV2 = db;
}
