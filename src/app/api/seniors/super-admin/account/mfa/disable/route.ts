import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyPassword } from "@/infrastructure/auth/password";
import { bumpSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { verifySuperAdminMfaFactor } from "@/infrastructure/auth/super-admin-mfa-db";
import { setSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  const limited = await enforceDistributedRateLimit([
    { key: `super-admin-mfa-disable:${auth.userId}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (limited) return limited;

  const body = await readSeniorsJsonObject(request);
  const password = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!password || !code) {
    return NextResponse.json(
      { error: "Current password and authenticator/recovery code are required" },
      { status: 400 },
    );
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const admin = await prisma.platformSuperAdmin.findUnique({
    where: { id: auth.userId },
    select: { id: true, passwordHash: true, mfaEnabled: true },
  });
  if (!admin || !admin.mfaEnabled) {
    return NextResponse.json({ error: "MFA is not enabled" }, { status: 409 });
  }
  if (!(await verifyPassword(password, admin.passwordHash))) {
    await logPlatformAction(auth, "super-admin.mfa.challenge.failure", {
      summary: "MFA disable failed: incorrect password",
      metadata: { stage: "disable", reason: "password" },
    });
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 403 });
  }

  const outcome = await verifySuperAdminMfaFactor(admin.id, code, { allowRecovery: true });
  if (!outcome.ok) {
    await logPlatformAction(auth, "super-admin.mfa.challenge.failure", {
      summary: "MFA disable failed: invalid verification code",
      metadata: { stage: "disable", reason: outcome.reason },
    });
    return NextResponse.json({ error: "Invalid verification code" }, { status: 403 });
  }

  // Disable MFA and atomically bump session version so all other active sessions are revoked.
  const newTv = await prisma.$transaction(async (tx) => {
    await tx.platformSuperAdmin.update({
      where: { id: admin.id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaPendingEncrypted: null,
        mfaEnrolledAt: null,
        mfaRecoveryCodeHashes: [],
        mfaLastUsedCounter: null,
      },
    });
    return bumpSuperAdminSessionVersion(admin.id, tx);
  });

  await logPlatformAction(auth, "super-admin.mfa.disable", {
    summary: "Disabled TOTP MFA and revoked other active sessions",
    metadata: { method: outcome.method },
  });

  const response = NextResponse.json({ ok: true, mfaEnabled: false });
  await setSuperAdminSessionCookie(response, {
    userId: auth.userId,
    role: "super-admin",
    email: auth.email,
    fullName: auth.fullName,
    tv: newTv,
  });
  return response;
}
