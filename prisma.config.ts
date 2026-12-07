import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

if (process.env.SENIORS_ISOLATED_TEST_DB !== "1") {
  loadEnv({ path: resolve(__dirname, ".env"), override: true });
}
import { defineConfig } from "prisma/config";

function resolvePrismaDatasourceUrl(): string {
  const raw =
    process.env.DIRECT_URL ||
    process.env.DATABASE_URL ||
    "postgresql://localhost:5432/seniors";
  if (process.env.SENIORS_ISOLATED_TEST_DB === "1") {
    return raw;
  }
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const isLocal = host === "127.0.0.1" || host === "localhost" || host === "::1";
    const caPath = process.env.DATABASE_SSL_CA_PATH?.trim();
    if (!isLocal && caPath) {
      if (!u.searchParams.has("sslaccept")) {
        u.searchParams.set("sslaccept", "strict");
      }
      if (!u.searchParams.has("sslcert")) {
        u.searchParams.set("sslcert", caPath);
      }
      return u.toString();
    }
  } catch {
    // Keep raw URL if unparseable
  }
  return raw;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // CLI uses session pooler; app runtime uses DATABASE_URL via PrismaPg adapter.
    // Falls back so `prisma generate` works on a fresh clone without a .env file.
    url: resolvePrismaDatasourceUrl(),
  },
});
