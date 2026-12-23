import { readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { parse } from "pg-connection-string";
import type { PoolConfig } from "pg";

/** Avoid URL parsing -passwords may contain encoded `@` (%40). */
export function isLocalDatabaseUrl(connectionString: string): boolean {
  return /@(localhost|127\.0\.0\.1)(:\d+)?\//i.test(connectionString);
}

/** Remove sslmode and sslrootcert before pg parses the URL (avoids pg v8 verify-full warning). */
export function withoutSslMode(connectionString: string): string {
  const question = connectionString.indexOf("?");
  if (question === -1) return connectionString;

  const base = connectionString.slice(0, question);
  const params = connectionString
    .slice(question + 1)
    .split("&")
    .filter((part) => {
      const lower = part.toLowerCase();
      return part && !lower.startsWith("sslmode=") && !lower.startsWith("sslrootcert=");
    });

  return params.length > 0 ? `${base}?${params.join("&")}` : base;
}

function extractQueryParam(connectionString: string, name: string): string | undefined {
  const question = connectionString.indexOf("?");
  if (question === -1) return undefined;
  const target = `${name.toLowerCase()}=`;
  for (const part of connectionString.slice(question + 1).split("&")) {
    if (part.toLowerCase().startsWith(target)) {
      const raw = part.slice(target.length).trim();
      if (!raw) return undefined;
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return undefined;
}

function resolveTrustedCa(connectionString: string): string | undefined {
  const inlineCa = process.env.DATABASE_SSL_CA?.trim();
  if (inlineCa) {
    return inlineCa.replace(/\\n/g, "\n");
  }

  const caPathRaw =
    process.env.DATABASE_SSL_CA_PATH?.trim() ||
    extractQueryParam(connectionString, "sslrootcert");
  if (!caPathRaw || caPathRaw.toLowerCase() === "system") {
    return undefined;
  }

  const resolvedPath = isAbsolute(caPathRaw)
    ? caPathRaw
    : resolve(process.cwd(), caPathRaw);
  try {
    return readFileSync(resolvedPath, "utf8");
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to read configured PostgreSQL CA certificate at "${resolvedPath}": ${detail}`,
    );
  }
}

export function buildPgPoolConfig(connectionString: string): PoolConfig {
  const configuredMax = Number(process.env.PG_POOL_MAX);
  const poolBounds: Pick<
    PoolConfig,
    "max" | "idleTimeoutMillis" | "connectionTimeoutMillis"
  > = {
    max:
      Number.isInteger(configuredMax) && configuredMax > 0
        ? configuredMax
        : process.env.NODE_ENV === "production"
          ? 5
          : 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
  };

  if (isLocalDatabaseUrl(connectionString)) {
    return { connectionString, ...poolBounds };
  }

  const parsed = parse(withoutSslMode(connectionString));
  // Explicit opt-in for a protected preview. Keep migration URLs and Production
  // unchanged. PrismaPg uses unnamed parameterized node-postgres queries.
  const previewTransactionPool =
    process.env.VERCEL_ENV === "preview" &&
    process.env.SENIORS_PREVIEW_DB_TRANSACTION_POOL === "1";
  if (
    previewTransactionPool &&
    (!/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(parsed.host ?? "") ||
      !["5432", "6543"].includes(String(parsed.port)))
  ) {
    throw new Error("Preview requires a Supabase shared pooler URL");
  }
  const ca = resolveTrustedCa(connectionString);

  const config: PoolConfig = {
    ...poolBounds,
    ...(previewTransactionPool ? { max: 2, idleTimeoutMillis: 3_000 } : {}),
    ssl: ca
      ? { rejectUnauthorized: true, ca }
      : { rejectUnauthorized: true },
  };

  if (parsed.host) config.host = parsed.host;
  if (parsed.user) config.user = parsed.user;
  if (parsed.password) config.password = parsed.password;
  if (parsed.database) config.database = parsed.database;
  if (previewTransactionPool) config.port = 6543;
  else if (parsed.port) config.port = Number(parsed.port);

  return config;
}
