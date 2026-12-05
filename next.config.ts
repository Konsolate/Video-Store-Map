import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Tell Next.js to treat these packages as external (don't bundle them).
  // Required for Prisma + libSQL + Turbopack on Windows — without this,
  // Turbopack tries to bundle @prisma/client and @libsql/client and fails
  // with "Cannot find module @prisma/client-<hash>" errors.
  serverExternalPackages: [
    "@prisma/client",
    "@libsql/client",
    "@libsql/isomorphic-fetch",
    "@prisma/adapter-libsql",
  ],
};

export default nextConfig;
