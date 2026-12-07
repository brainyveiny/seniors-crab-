import { cache } from "react";
import {
  getSuperAdminSessionVersion,
  getUserSessionVersion,
  SessionRevocationStoreError,
} from "@/infrastructure/auth/seniors-session-versions";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isUserSuspended } from "@/infrastructure/seniors/seniors-user-status";

/**
 * Verifies in real time (zero cross-request stale cache) that:
 * 1. The user exists in `tenantId` with `userType === role`
 * 2. The user is not suspended
 * 3. The JWT `tv` matches the current `SeniorsSessionVersion`
 * 4. If `impersonated.by` is set, the initiating super admin is active and
 *    their `impersonated.tv` matches current super-admin `SeniorsSessionVersion`
 *
 * Fails closed (`false`) on missing `tv`, version mismatch, or unavailable
 * session-version storage.
 */
export async function seniorsUserStillExists(
  tenantId: string,
  userId: string,
  role: string,
  tokenVersion?: number,
  impersonated?: { by?: string; tv?: number },
): Promise<boolean> {
  if (typeof tokenVersion !== "number" || !Number.isFinite(tokenVersion)) {
    return false;
  }

  try {
    const prisma = getPrismaClient();
    const [user, suspended, currentVersion] = await Promise.all([
      prisma.platformUser.findFirst({
        where: { id: userId, tenantId, userType: role },
        select: { id: true },
      }),
      isUserSuspended(tenantId, userId),
      getUserSessionVersion(userId),
    ]);

    if (!user || suspended) return false;
    if (tokenVersion !== currentVersion) return false;

    if (impersonated?.by) {
      if (typeof impersonated.tv !== "number" || !Number.isFinite(impersonated.tv)) {
        return false;
      }
      const [superAdmin, superAdminTv] = await Promise.all([
        prisma.platformSuperAdmin.findUnique({
          where: { id: impersonated.by },
          select: { isActive: true },
        }),
        getSuperAdminSessionVersion(impersonated.by),
      ]);
      if (!superAdmin?.isActive || impersonated.tv !== superAdminTv) {
        return false;
      }
    }

    return true;
  } catch (error) {
    if (error instanceof SessionRevocationStoreError) {
      return false;
    }
    throw error;
  }
}

/** Same-request dedupe for loaders that call the check more than once. */
export const seniorsUserStillExistsCached = cache(seniorsUserStillExists);
