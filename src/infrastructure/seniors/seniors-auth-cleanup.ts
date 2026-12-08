import { after } from "next/server";
import { checkDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";

let nextCleanupAttempt = 0;

/** A successful login can trigger one bounded cleanup per hour across instances. */
export function scheduleSeniorsAuthStateCleanup(): void {
  if (process.env.NODE_ENV !== "production" || process.env.SENIORS_ISOLATED_TEST_DB === "1") return;
  const now = Date.now();
  if (now < nextCleanupAttempt) return;
  nextCleanupAttempt = now + 60 * 60_000;
  after(async () => {
    try {
      if (await checkDistributedRateLimit("maintenance:seniors-auth-state", 1, 60 * 60_000)) {
        await runBoundedAuthStateCleanup();
      }
    } catch {
      console.warn("[seniors/auth-cleanup] Scheduled cleanup did not finish");
    }
  });
}

export type AuthCleanupCounts = {
  scrubbedExpiredChallenges: number;
  deletedStaleChallenges: number;
  deletedExpiredRateBuckets: number;
  deletedOrphanSessionVersions: number;
};

/**
 * Genuinely bounded PostgreSQL batch cleanup for authentication state.
 * Safe to invoke on a schedule:
 * - Never touches non-expired / active OTP challenges.
 * - Never deletes active rate-limit windows (`resetAt >= NOW() - 2 hours`).
 * - Never removes active users' session versions or deleted users' versions
 *   within 30 days (> max 7d JWT TTL), preventing stale JWT reactivation.
 */
export async function runBoundedAuthStateCleanup(
  batchSize = 500,
): Promise<AuthCleanupCounts> {
  if (!isDatabaseConfigured()) {
    throw new Error("Database not configured");
  }
  const limit = Math.max(1, Math.min(5000, Math.floor(batchSize)));
  const prisma = getPrismaClient();

  const scrubbed = await prisma.$executeRaw`
    UPDATE "SeniorsAuthChallenge"
    SET "otpDigest" = '',
        "passwordHash" = '',
        "eligibleUserIds" = '[]'::jsonb
    WHERE "id" IN (
      SELECT "id"
      FROM "SeniorsAuthChallenge"
      WHERE "expiresAt" < NOW()
        AND ("otpDigest" <> '' OR "passwordHash" <> '')
      LIMIT ${limit}
    )
  `;

  const deletedChallenges = await prisma.$executeRaw`
    DELETE FROM "SeniorsAuthChallenge"
    WHERE "id" IN (
      SELECT "id"
      FROM "SeniorsAuthChallenge"
      WHERE "expiresAt" < NOW() - INTERVAL '24 hours'
         OR ("consumedAt" IS NOT NULL AND "consumedAt" < NOW() - INTERVAL '24 hours')
         OR ("supersededAt" IS NOT NULL AND "supersededAt" < NOW() - INTERVAL '24 hours')
      LIMIT ${limit}
    )
  `;

  const deletedBuckets = await prisma.$executeRaw`
    DELETE FROM "SeniorsRateLimitBucket"
    WHERE "key" IN (
      SELECT "key"
      FROM "SeniorsRateLimitBucket"
      WHERE "resetAt" < NOW() - INTERVAL '2 hours'
      LIMIT ${limit}
    )
  `;

  const deletedVersions = await prisma.$executeRaw`
    DELETE FROM "SeniorsSessionVersion"
    WHERE "subjectKey" IN (
      SELECT v."subjectKey"
      FROM "SeniorsSessionVersion" v
      WHERE v."updatedAt" < NOW() - INTERVAL '30 days'
        AND (
          (v."subjectKey" LIKE 'user:%' AND NOT EXISTS (
            SELECT 1 FROM "PlatformUser" u WHERE u."id" = SUBSTRING(v."subjectKey" FROM 6)
          ))
          OR
          (v."subjectKey" LIKE 'super:%' AND NOT EXISTS (
            SELECT 1 FROM "PlatformSuperAdmin" s WHERE s."id" = SUBSTRING(v."subjectKey" FROM 7)
          ))
        )
      LIMIT ${limit}
    )
  `;

  return {
    scrubbedExpiredChallenges: Number(scrubbed),
    deletedStaleChallenges: Number(deletedChallenges),
    deletedExpiredRateBuckets: Number(deletedBuckets),
    deletedOrphanSessionVersions: Number(deletedVersions),
  };
}
