/**
 * School-user account status: suspension and credential reset.
 * Suspension lives in SeniorsUserSuspension; if that table has not been
 * migrated yet, every read treats users as not suspended and writes throw
 * FeatureNotSetUpError.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  orFallbackIfMissing,
  withOptionalTable,
} from "@/infrastructure/seniors/seniors-optional-table";
import { createSeniorsActivationLink } from "@/infrastructure/seniors/seniors-invitations";
import { bumpUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";

const TABLE = ["SeniorsUserSuspension"];
const FEATURE = "Account suspension";
export const SUSPENDED_LOGIN_MESSAGE =
  "This account is suspended. Please contact your school administrator.";
const MANAGEABLE_ROLES = ["student", "teacher", "parent"];

export async function isUserSuspended(tenantId: string, userId: string): Promise<boolean> {
  return orFallbackIfMissing(TABLE, false, async () => {
    const row = await getPrismaClient().seniorsUserSuspension.findFirst({
      where: { tenantId, userId },
      select: { id: true },
    });
    return Boolean(row);
  });
}

export async function listSuspendedUserIds(tenantId: string): Promise<Set<string>> {
  return orFallbackIfMissing(TABLE, new Set<string>(), async () => {
    const rows = await getPrismaClient().seniorsUserSuspension.findMany({
      where: { tenantId },
      select: { userId: true },
    });
    return new Set(rows.map((r) => r.userId));
  });
}

async function requireManageableUser(tenantId: string, userId: string) {
  const user = await getPrismaClient().platformUser.findFirst({
    where: { id: userId, tenantId, userType: { in: MANAGEABLE_ROLES } },
    select: { id: true, fullName: true, userType: true },
  });
  if (!user) throw new Error("User not found in this school");
  return user;
}

export async function suspendSchoolUser(
  tenantId: string,
  userId: string,
  by: { id: string; name: string },
  reason = "",
) {
  await requireManageableUser(tenantId, userId);
  await withOptionalTable(FEATURE, TABLE, () =>
    getPrismaClient().$transaction(async (tx) => {
      await tx.seniorsUserSuspension.upsert({
        where: { userId },
        create: {
          tenantId,
          userId,
          reason: reason.slice(0, 300),
          suspendedById: by.id,
          suspendedByName: by.name,
        },
        update: { reason: reason.slice(0, 300), suspendedById: by.id, suspendedByName: by.name },
      });
      await bumpUserSessionVersion(userId, tx);
    }),
  );
}

export async function reactivateSchoolUser(tenantId: string, userId: string) {
  await requireManageableUser(tenantId, userId);
  await withOptionalTable(FEATURE, TABLE, () =>
    getPrismaClient().seniorsUserSuspension.deleteMany({ where: { tenantId, userId } }),
  );
}

/**
 * One-click credential reset: the current password stops working immediately
 * and a fresh single-use activation link (7 days) is issued so the user can
 * choose a new password. No password is ever generated or shown.
 */
export async function resetSchoolUserCredentials(tenantId: string, userId: string, origin: string) {
  await requireManageableUser(tenantId, userId);
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    await tx.platformUser.update({
      where: { id: userId },
      data: { passwordHash: null },
    });
    await bumpUserSessionVersion(userId, tx);
  });
  return createSeniorsActivationLink(tenantId, userId, origin);
}
