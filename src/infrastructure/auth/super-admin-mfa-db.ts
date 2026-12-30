import { NextResponse } from "next/server";
import type { SuperAdminSession } from "@/domain/entities/super-admin";
import {
  decryptMfaSecret,
  verifyAndConsumeRecoveryCode,
  verifyTotpCode,
} from "@/infrastructure/auth/super-admin-mfa";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";

export type MfaVerifyOutcome =
  | { ok: true; method: "totp" | "recovery" }
  | { ok: false; reason: "not_enrolled" | "missing" | "invalid" | "replay" };

/**
 * Atomically verify a super-admin's TOTP code (rejecting replayed counters)
 * or consume one single-use hashed recovery code.
 */
export async function verifySuperAdminMfaFactor(
  adminId: string,
  rawCode: string,
  options?: { allowRecovery?: boolean; nowMs?: number },
): Promise<MfaVerifyOutcome> {
  const code = typeof rawCode === "string" ? rawCode.trim() : "";
  if (!code) return { ok: false, reason: "missing" };

  const allowRecovery = options?.allowRecovery !== false;
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const admin = await tx.platformSuperAdmin.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        isActive: true,
        mfaEnabled: true,
        mfaSecretEncrypted: true,
        mfaRecoveryCodeHashes: true,
        mfaLastUsedCounter: true,
      },
    });
    if (!admin || !admin.isActive || !admin.mfaEnabled || !admin.mfaSecretEncrypted) {
      return { ok: false as const, reason: "not_enrolled" as const };
    }

    const secret = decryptMfaSecret(admin.mfaSecretEncrypted);
    if (/^\d{6}$/.test(code.replace(/\s+/g, ""))) {
      const result = verifyTotpCode(secret, code, {
        nowMs: options?.nowMs,
        lastUsedCounter: admin.mfaLastUsedCounter,
      });
      if (!result.valid) {
        return {
          ok: false as const,
          reason: result.reason === "replay" ? ("replay" as const) : ("invalid" as const),
        };
      }
      const updated = await tx.platformSuperAdmin.updateMany({
        where: {
          id: admin.id,
          mfaEnabled: true,
          OR: [
            { mfaLastUsedCounter: null },
            { mfaLastUsedCounter: { lt: result.counter } },
          ],
        },
        data: { mfaLastUsedCounter: result.counter },
      });
      if (updated.count !== 1) {
        return { ok: false as const, reason: "replay" as const };
      }
      return { ok: true as const, method: "totp" as const };
    }

    if (!allowRecovery) {
      return { ok: false as const, reason: "invalid" as const };
    }

    const recovery = verifyAndConsumeRecoveryCode(code, admin.mfaRecoveryCodeHashes);
    if (!recovery.valid) {
      return { ok: false as const, reason: "invalid" as const };
    }

    const updated = await tx.platformSuperAdmin.updateMany({
      where: {
        id: admin.id,
        mfaEnabled: true,
        mfaRecoveryCodeHashes: { equals: admin.mfaRecoveryCodeHashes },
      },
      data: { mfaRecoveryCodeHashes: recovery.remainingHashes },
    });
    if (updated.count !== 1) {
      return { ok: false as const, reason: "replay" as const };
    }
    return { ok: true as const, method: "recovery" as const };
  });
}

/**
 * Step-up TOTP guard for privileged actions (impersonation, tenant suspension).
 * Enforces TOTP when the acting super-admin has MFA enrolled, and always logs
 * challenge success/failure through `logPlatformAction` without recording codes.
 */
export async function requireSuperAdminStepUp(
  auth: SuperAdminSession,
  rawCode: string | undefined,
  context: {
    action: "school.impersonate" | "school.suspend" | "super-admin.mfa.reset";
    tenantId?: string | null;
    tenantSlug?: string;
    allowRecovery?: boolean;
  },
): Promise<NextResponse | null> {
  const admin = await getPrismaClient().platformSuperAdmin.findUnique({
    where: { id: auth.userId },
    select: { mfaEnabled: true },
  });
  if (!admin?.mfaEnabled) {
    return null;
  }

  const trimmed = typeof rawCode === "string" ? rawCode.trim() : "";
  if (!trimmed) {
    return NextResponse.json(
      { error: "Authenticator code required for this action", mfaStepUpRequired: true },
      { status: 403 },
    );
  }

  const outcome = await verifySuperAdminMfaFactor(auth.userId, trimmed, {
    allowRecovery: context.allowRecovery ?? false,
  });
  if (!outcome.ok) {
    await logPlatformAction(auth, "super-admin.mfa.challenge.failure", {
      tenantId: context.tenantId ?? null,
      tenantSlug: context.tenantSlug ?? "",
      summary: `Step-up MFA failed for ${context.action}`,
      metadata: { stepUpAction: context.action, reason: outcome.reason },
    });
    return NextResponse.json(
      {
        error:
          outcome.reason === "replay"
            ? "Code already used. Wait for the next authenticator code."
            : "Invalid authenticator code",
        mfaStepUpRequired: true,
      },
      { status: 403 },
    );
  }

  await logPlatformAction(auth, "super-admin.mfa.challenge.success", {
    tenantId: context.tenantId ?? null,
    tenantSlug: context.tenantSlug ?? "",
    summary: `Step-up MFA verified for ${context.action}`,
    metadata: { stepUpAction: context.action, method: outcome.method },
  });
  return null;
}
