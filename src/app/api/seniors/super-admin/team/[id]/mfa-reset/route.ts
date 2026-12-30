import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { bumpSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { requireSuperAdminStepUp } from "@/infrastructure/auth/super-admin-mfa-db";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Reset another individual super-admin's MFA and atomically revoke all of their
 * active sessions (`SeniorsSessionVersion` bump). Requires step-up TOTP when
 * the acting super-admin is enrolled.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;

  const limited = await enforceDistributedRateLimit([
    { key: `super-admin-mfa-reset:${auth.userId}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (limited) return limited;

  const body = await readSeniorsJsonObject(request);
  const mfaCode =
    typeof body?.mfaCode === "string"
      ? body.mfaCode
      : request.headers.get("x-mfa-code") ?? undefined;

  const stepUpError = await requireSuperAdminStepUp(auth, mfaCode, {
    action: "super-admin.mfa.reset",
    allowRecovery: false,
  });
  if (stepUpError) return stepUpError;

  const prisma = getPrismaClient();
  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.platformSuperAdmin.findUnique({
      where: { id },
      select: { id: true, email: true, mfaEnabled: true },
    });
    if (!target) return null;

    await tx.platformSuperAdmin.update({
      where: { id: target.id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaPendingEncrypted: null,
        mfaEnrolledAt: null,
        mfaRecoveryCodeHashes: [],
        mfaLastUsedCounter: null,
      },
    });
    const newTv = await bumpSuperAdminSessionVersion(target.id, tx);
    return { email: target.email, wasEnabled: target.mfaEnabled, newTv };
  });

  if (!result) {
    return NextResponse.json({ error: "Super admin not found" }, { status: 404 });
  }

  await logPlatformAction(auth, "super-admin.mfa.reset", {
    summary: `Reset MFA and revoked all sessions for super admin ${result.email}`,
    metadata: { targetId: id, targetEmail: result.email, wasEnabled: result.wasEnabled },
  });

  return NextResponse.json({ ok: true, revokedSessions: true });
}
