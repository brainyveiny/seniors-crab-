import { cache } from "react";
import {
  getSuperAdminSessionVersion,
  getUserSessionVersion,
  SessionRevocationStoreError,
} from "@/infrastructure/auth/seniors-session-versions";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { findTenantBySlug } from "@/infrastructure/database/tenant-repository";
import {
  findSuspendedTenantIdForUser,
  isUserSuspended,
} from "@/infrastructure/seniors/seniors-user-status";

type ImpersonationCheck = { by?: string; tv?: number };

async function verifyImpersonation(impersonated?: ImpersonationCheck): Promise<boolean> {
  if (!impersonated?.by) return true;
  if (typeof impersonated.tv !== "number" || !Number.isFinite(impersonated.tv)) {
    return false;
  }
  const prisma = getPrismaClient();
  const [superAdmin, superAdminTv] = await Promise.all([
    prisma.platformSuperAdmin.findUnique({
      where: { id: impersonated.by },
      select: { isActive: true },
    }),
    getSuperAdminSessionVersion(impersonated.by),
  ]);
  return Boolean(superAdmin?.isActive && impersonated.tv === superAdminTv);
}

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
  impersonated?: ImpersonationCheck,
): Promise<boolean> {
  if (typeof tokenVersion !== "number" || !Number.isFinite(tokenVersion)) {
    return false;
  }

  try {
    const prisma = getPrismaClient();
    const [user, suspended, currentVersion, impersonationOk] = await Promise.all([
      prisma.platformUser.findFirst({
        where: { id: userId, tenantId, userType: role },
        select: { id: true },
      }),
      isUserSuspended(tenantId, userId),
      getUserSessionVersion(userId),
      verifyImpersonation(impersonated),
    ]);

    if (!user || suspended) return false;
    if (tokenVersion !== currentVersion) return false;
    return impersonationOk;
  } catch (error) {
    if (error instanceof SessionRevocationStoreError) {
      return false;
    }
    throw error;
  }
}

/** Same-request dedupe for loaders that call the check more than once. */
export const seniorsUserStillExistsCached = cache(seniorsUserStillExists);

export type RolePortalAccessResult =
  | { ok: true; tenant: NonNullable<Awaited<ReturnType<typeof findTenantBySlug>>> }
  | {
      ok: false;
      reason: "tenant_not_found" | "school_suspended" | "account_removed";
      tenant?: NonNullable<Awaited<ReturnType<typeof findTenantBySlug>>>;
    };

/**
 * Single-wave real-time check for tenant existence/status, user membership,
 * suspension, session `tokenVersion`, and optional super-admin impersonation.
 */
export async function resolveRolePortalAccess(
  tenantSlug: string,
  userId: string,
  role: string,
  tokenVersion?: number,
  impersonated?: ImpersonationCheck,
): Promise<RolePortalAccessResult> {
  const validTv = typeof tokenVersion === "number" && Number.isFinite(tokenVersion);
  try {
    const prisma = getPrismaClient();
    const [tenant, user, suspendedTenantId, currentVersion, impersonationOk] =
      await Promise.all([
        findTenantBySlug(tenantSlug),
        validTv
          ? prisma.platformUser.findFirst({
              where: { id: userId, userType: role },
              select: { id: true, tenantId: true },
            })
          : Promise.resolve(null),
        validTv ? findSuspendedTenantIdForUser(userId) : Promise.resolve(null),
        validTv ? getUserSessionVersion(userId) : Promise.resolve(-1),
        validTv ? verifyImpersonation(impersonated) : Promise.resolve(false),
      ]);

    if (!tenant) {
      return { ok: false, reason: "tenant_not_found" };
    }
    if (tenant.status === "suspended") {
      return { ok: false, reason: "school_suspended", tenant };
    }
    if (
      !validTv ||
      !user ||
      user.tenantId !== tenant.id ||
      suspendedTenantId === tenant.id ||
      tokenVersion !== currentVersion ||
      !impersonationOk
    ) {
      return { ok: false, reason: "account_removed", tenant };
    }
    return { ok: true, tenant };
  } catch (error) {
    if (error instanceof SessionRevocationStoreError) {
      return { ok: false, reason: "account_removed" };
    }
    throw error;
  }
}

export const resolveRolePortalAccessCached = cache(resolveRolePortalAccess);
