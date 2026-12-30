import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import {
  decryptMfaSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotpCode,
} from "@/infrastructure/auth/super-admin-mfa";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  const limited = await enforceDistributedRateLimit([
    { key: `super-admin-mfa-confirm:${auth.userId}`, maxRequests: 10, windowMs: 10 * 60 * 1000 },
  ]);
  if (limited) return limited;

  const body = await readSeniorsJsonObject(request);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!code) {
    return NextResponse.json({ error: "Enter the 6-digit code from your authenticator app" }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const admin = await prisma.platformSuperAdmin.findUnique({
    where: { id: auth.userId },
    select: { id: true, mfaEnabled: true, mfaPendingEncrypted: true },
  });
  if (!admin) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }
  if (admin.mfaEnabled) {
    return NextResponse.json({ error: "MFA is already enabled" }, { status: 409 });
  }
  if (!admin.mfaPendingEncrypted) {
    return NextResponse.json({ error: "Start MFA enrollment first" }, { status: 400 });
  }

  const secret = decryptMfaSecret(admin.mfaPendingEncrypted);
  const check = verifyTotpCode(secret, code);
  if (!check.valid) {
    await logPlatformAction(auth, "super-admin.mfa.challenge.failure", {
      summary: "MFA enrollment verification failed",
      metadata: { stage: "enroll", reason: check.reason },
    });
    return NextResponse.json({ error: "Invalid verification code. Try again." }, { status: 400 });
  }

  const recoveryCodes = generateRecoveryCodes();
  const recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode);
  const enrolledAt = new Date();

  const updated = await prisma.platformSuperAdmin.updateMany({
    where: {
      id: admin.id,
      mfaEnabled: false,
      mfaPendingEncrypted: admin.mfaPendingEncrypted,
    },
    data: {
      mfaEnabled: true,
      mfaSecretEncrypted: admin.mfaPendingEncrypted,
      mfaPendingEncrypted: null,
      mfaEnrolledAt: enrolledAt,
      mfaRecoveryCodeHashes: recoveryCodeHashes,
      mfaLastUsedCounter: check.counter,
    },
  });
  if (updated.count !== 1) {
    return NextResponse.json({ error: "Enrollment changed. Start again." }, { status: 409 });
  }

  await logPlatformAction(auth, "super-admin.mfa.enroll", {
    summary: "Enrolled TOTP MFA on own super-admin account",
    metadata: { recoveryCodesIssued: recoveryCodes.length },
  });

  return NextResponse.json({
    ok: true,
    mfaEnabled: true,
    mfaEnrolledAt: enrolledAt.toISOString(),
    recoveryCodes,
  });
}
