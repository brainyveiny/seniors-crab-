/**
 * School-user account status: suspension and credential reset.
 * Suspension lives in SeniorsUserSuspension; if that table has not been
 * migrated yet, every read treats users as not suspended and writes throw
 * FeatureNotSetUpError.
 */
import type { Prisma } from "@prisma/client";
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

export class ManageableSchoolUserNotFoundError extends Error {
  constructor() {
    super("User not found in this school");
    this.name = "ManageableSchoolUserNotFoundError";
  }
}

/** Lifecycle operations and activation lock the account before changing its session epoch. */
export async function lockManageableSchoolUser(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "PlatformUser"
    WHERE "id" = ${userId} AND "tenantId" = ${tenantId}
      AND "userType" IN ('student', 'teacher', 'parent')
    FOR UPDATE
  `;
  return rows.length === 1;
}

async function requireLockedManageableUser(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
) {
  if (!(await lockManageableSchoolUser(tx, tenantId, userId))) {
    throw new ManageableSchoolUserNotFoundError();
  }
}

export async function suspendSchoolUser(
  tenantId: string,
  userId: string,
  by: { id: string; name: string },
  reason = "",
) {
  await withOptionalTable(FEATURE, TABLE, () =>
    getPrismaClient().$transaction(async (tx) => {
      await requireLockedManageableUser(tx, tenantId, userId);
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
  await withOptionalTable(FEATURE, TABLE, () =>
    getPrismaClient().$transaction(async (tx) => {
      await requireLockedManageableUser(tx, tenantId, userId);
      const removed = await tx.seniorsUserSuspension.deleteMany({ where: { tenantId, userId } });
      if (removed.count) await bumpUserSessionVersion(userId, tx);
    }),
  );
}

/** Invalidate the password and sessions and issue the replacement link as one operation. */
export async function resetSchoolUserCredentials(tenantId: string, userId: string, origin: string) {
  return getPrismaClient().$transaction(async (tx) => {
    await requireLockedManageableUser(tx, tenantId, userId);
    await tx.platformUser.update({
      where: { id: userId },
      data: { passwordHash: null },
    });
    await bumpUserSessionVersion(userId, tx);
    return createSeniorsActivationLink(tenantId, userId, origin, tx);
  });
}
