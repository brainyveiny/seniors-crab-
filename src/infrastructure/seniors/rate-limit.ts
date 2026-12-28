import { NextResponse } from "next/server";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";

type Bucket = { count: number; resetAt: number };

const MAX_IN_MEMORY_BUCKETS = 5000;
const buckets = new Map<string, Bucket>();

export type DistributedRateLimitStore = {
  incrementFixedWindow(
    key: string,
    windowMs: number,
    now: Date,
  ): Promise<{ count: number; resetAt: Date }>;
  readFixedWindow?(key: string): Promise<{ count: number; resetAt: Date } | null>;
};

let testStoreOverride: DistributedRateLimitStore | null = null;

/**
 * Thrown when the distributed PostgreSQL rate limiter cannot verify or update
 * bucket state. Callers must fail closed rather than silently downgrading to
 * per-instance in-memory counters.
 */
export class RateLimitUnavailableError extends Error {
  constructor(message = "Distributed rate limit store is unavailable") {
    super(message);
    this.name = "RateLimitUnavailableError";
  }
}

function sanitizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 64) return null;
  // Reject whitespace / newlines / key injection punctuation
  if (!/^[0-9a-f.:%\[\]]+$/i.test(trimmed)) return null;
  return trimmed;
}

/**
 * Extract client IP for rate limiting.
 * Prefers platform-verified forwarding headers (`x-vercel-forwarded-for`,
 * `cf-connecting-ip`) over caller-mutable `x-forwarded-for`.
 */
export function clientIpFromRequest(request: { headers: Headers }): string {
  const vercelIp = sanitizeIpCandidate(
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0],
  );
  if (vercelIp) return vercelIp;

  const cfIp = sanitizeIpCandidate(request.headers.get("cf-connecting-ip"));
  if (cfIp) return cfIp;

  const realIp = sanitizeIpCandidate(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const first = sanitizeIpCandidate(fwd.split(",")[0]);
    if (first) return first;
  }

  return "unknown";
}

function evictOverflowBuckets(now: number): void {
  if (buckets.size < MAX_IN_MEMORY_BUCKETS) return;
  for (const [k, v] of buckets) {
    if (v.resetAt <= now) buckets.delete(k);
  }
  while (buckets.size >= MAX_IN_MEMORY_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

/**
 * Fixed-window per-process in-memory rate limiter (returns `true` if allowed,
 * `false` if limit exceeded or invalid parameters). Suitable for single-process
 * non-critical guards and tests; API endpoints should use
 * `checkDistributedRateLimit` / `enforceDistributedRateLimit`.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  if (
    !key ||
    !Number.isFinite(maxRequests) ||
    !Number.isFinite(windowMs) ||
    maxRequests <= 0 ||
    windowMs <= 0
  ) {
    return false;
  }

  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    evictOverflowBuckets(now);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

const pgDistributedStore: DistributedRateLimitStore = {
  async readFixedWindow(key) {
    if (!isDatabaseConfigured()) {
      throw new RateLimitUnavailableError("Database not configured for distributed rate limiting");
    }
    return getPrismaClient().seniorsRateLimitBucket.findUnique({
      where: { key },
      select: { count: true, resetAt: true },
    });
  },
  async incrementFixedWindow(key: string, windowMs: number, now: Date) {
    if (!isDatabaseConfigured()) {
      throw new RateLimitUnavailableError("Database not configured for distributed rate limiting");
    }
    const prisma = getPrismaClient();
    const newResetAt = new Date(now.getTime() + windowMs);
    const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
      INSERT INTO "SeniorsRateLimitBucket" ("key", "count", "resetAt", "updatedAt")
      VALUES (${key}, 1, ${newResetAt}, ${now})
      ON CONFLICT ("key") DO UPDATE
      SET
        "count" = CASE
          WHEN "SeniorsRateLimitBucket"."resetAt" <= ${now} THEN 1
          ELSE "SeniorsRateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "SeniorsRateLimitBucket"."resetAt" <= ${now} THEN ${newResetAt}
          ELSE "SeniorsRateLimitBucket"."resetAt"
        END,
        "updatedAt" = ${now}
      RETURNING "count", "resetAt"
    `;
    const row = rows[0];
    if (!row) {
      throw new RateLimitUnavailableError("Rate limit bucket upsert returned no rows");
    }
    return {
      count: Number(row.count),
      resetAt: row.resetAt instanceof Date ? row.resetAt : new Date(row.resetAt),
    };
  },
};

/**
 * Fixed-window distributed PostgreSQL rate limiter.
 * Fails closed (`RateLimitUnavailableError`) if the database or
 * `SeniorsRateLimitBucket` table is unavailable — never silently downgrades
 * security-critical auth limits to local memory.
 */
export async function checkDistributedRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): Promise<boolean> {
  if (
    !key ||
    !Number.isFinite(maxRequests) ||
    !Number.isFinite(windowMs) ||
    maxRequests <= 0 ||
    windowMs <= 0
  ) {
    return false;
  }

  const normalizedKey = key.slice(0, 240);
  const store = testStoreOverride ?? pgDistributedStore;
  const now = new Date();
  try {
    const result = await store.incrementFixedWindow(normalizedKey, windowMs, now);
    return result.count <= maxRequests;
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) throw error;
    throw new RateLimitUnavailableError(
      error instanceof Error ? error.message : "Distributed rate limit check failed",
    );
  }
}

/** Reject an already-exhausted failure-only budget without charging successful
 * attempts. The failure path must still use the atomic increment operation.
 * A separate total admission cap bounds concurrent requests before faults settle.
 */
export async function enforceExistingDistributedRateLimit(
  key: string,
  maxRequests: number,
  limitMessage = "Too many attempts. Please wait a few minutes and try again.",
): Promise<NextResponse | null> {
  try {
    const store = testStoreOverride ?? pgDistributedStore;
    if (!store.readFixedWindow) throw new RateLimitUnavailableError("Rate limit read unavailable");
    const row = await store.readFixedWindow(key.slice(0, 240));
    if (row && row.resetAt > new Date() && row.count >= maxRequests) {
      return NextResponse.json({ error: limitMessage }, { status: 429 });
    }
    return null;
  } catch {
    return NextResponse.json(
      { error: "Security service temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
}

export async function enforceDistributedRateLimit(
  checks: Array<{ key: string; maxRequests: number; windowMs: number }>,
  limitMessage = "Too many attempts. Please wait a few minutes and try again.",
): Promise<NextResponse | null> {
  try {
    for (const item of checks) {
      const allowed = await checkDistributedRateLimit(
        item.key,
        item.maxRequests,
        item.windowMs,
      );
      if (!allowed) {
        return NextResponse.json({ error: limitMessage }, { status: 429 });
      }
    }
    return null;
  } catch {
    return NextResponse.json(
      { error: "Security service temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
}

export function resetRateLimitBucketsForTests(): void {
  buckets.clear();
}

export function setDistributedRateLimitStoreForTests(
  store: DistributedRateLimitStore | null,
): void {
  testStoreOverride = store;
}
