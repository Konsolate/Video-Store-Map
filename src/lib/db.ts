import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import type { Config } from "@libsql/client";
import path from "path";

/**
 * Database client.
 *
 * Works in two modes via the DATABASE_URL env var:
 *
 *  - Local dev:  DATABASE_URL=file:./db/custom.db
 *                (relative paths are resolved to absolute automatically —
 *                 required on Windows where the libSQL adapter can't
 *                 handle relative paths)
 *
 *  - Production: DATABASE_URL=libsql://<your-db>.turso.io?authToken=<token>
 *                (Turso / libSQL serverless)
 */
function createPrismaClient(): PrismaClient {
  let url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. For local dev, set it to file:./db/custom.db. " +
        "For production, set it to libsql://<your-db>.turso.io?authToken=<token>.",
    );
  }

  // On Windows, the libSQL native library can't handle relative file paths.
  // Convert file:./db/custom.db → file:C:/Users/.../db/custom.db
  if (url.startsWith("file:")) {
    const filePath = url.slice(5); // strip "file:" prefix
    if (!path.isAbsolute(filePath)) {
      const absPath = path.resolve(process.cwd(), filePath);
      url = `file:${absPath}`;
    }
  }

  // Build the libSQL Config object. Only include authToken when set.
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
  // Versioned cache key — bump when changing the adapter/client setup
  // to force a fresh PrismaClient instead of reusing a stale one.
  prismaV3?: PrismaClient | undefined;
  prismaV2?: PrismaClient | undefined;
  prisma?: PrismaClient | undefined;
};

// Bust older cached clients from previous versions
if (globalForPrisma.prismaV2 && !globalForPrisma.prismaV3) {
  try { void globalForPrisma.prismaV2.$disconnect(); } catch { /* ignore */ }
  globalForPrisma.prismaV2 = undefined;
}
if (globalForPrisma.prisma && !globalForPrisma.prismaV3) {
  try { void globalForPrisma.prisma.$disconnect(); } catch { /* ignore */ }
  globalForPrisma.prisma = undefined;
}

export const db = globalForPrisma.prismaV3 ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaV3 = db;
}
