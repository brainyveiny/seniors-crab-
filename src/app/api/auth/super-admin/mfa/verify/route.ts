import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import {
  clearAdminSessionCookie,
  clearStudentSessionCookie,
} from "@/infrastructure/auth/session";
import {
  clearSuperAdminMfaChallengeCookie,
  getSuperAdminMfaChallengeFromRequest,
} from "@/infrastructure/auth/super-admin-mfa";
import { verifySuperAdminMfaFactor } from "@/infrastructure/auth/super-admin-mfa-db";
import { setSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimited = await enforceDistributedRateLimit(
    [{ key: `super-admin-mfa:ip:${ip}`, maxRequests: 10, windowMs: 10 * 60 * 1000 }],
    "Too many verification attempts. Please try again later.",
  );
  if (ipLimited) return ipLimited;

  const challenge = await getSuperAdminMfaChallengeFromRequest(request);
  if (!challenge) {
    return NextResponse.json(
      { error: "MFA challenge expired. Please sign in again." },
      { status: 401 },
    );
  }

  const acctLimited = await enforceDistributedRateLimit(
    [
      {
        key: `super-admin-mfa:acct:${challenge.userId}`,
        maxRequests: 5,
        windowMs: 10 * 60 * 1000,
      },
    ],
    "Too many verification attempts. Please try again later.",
  );
  if (acctLimited) return acctLimited;

  const body = await readSeniorsJsonObject(request);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!code) {
    return NextResponse.json({ error: "Verification code is required" }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const [admin, currentTv] = await Promise.all([
    prisma.platformSuperAdmin.findUnique({
      where: { id: challenge.userId },
      select: { id: true, email: true, fullName: true, isActive: true, mfaEnabled: true },
    }),
    getSuperAdminSessionVersion(challenge.userId),
  ]);

  if (!admin || !admin.isActive || challenge.tv !== currentTv) {
    const res = NextResponse.json(
      { error: "Session invalidated. Please sign in again." },
      { status: 401 },
    );
    clearSuperAdminMfaChallengeCookie(res);
    return res;
  }

  const actor = {
    userId: admin.id,
    role: "super-admin" as const,
    email: admin.email,
    fullName: admin.fullName,
    tv: currentTv,
  };

  if (!admin.mfaEnabled) {
    const res = NextResponse.json(
      { error: "MFA is not enabled on this account. Please sign in again." },
      { status: 409 },
    );
    clearSuperAdminMfaChallengeCookie(res);
    return res;
  }

  const outcome = await verifySuperAdminMfaFactor(admin.id, code, { allowRecovery: true });
  if (!outcome.ok) {
    await logPlatformAction(actor, "super-admin.mfa.challenge.failure", {
      summary: "Super admin login MFA challenge failed",
      metadata: { stage: "login", reason: outcome.reason },
    });
    return NextResponse.json(
      {
        error:
          outcome.reason === "replay"
            ? "Code already used. Wait for the next authenticator code."
            : "Invalid verification code",
      },
      { status: 401 },
    );
  }

  await prisma.platformSuperAdmin.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() },
  });

  await logPlatformAction(actor, "super-admin.mfa.challenge.success", {
    summary:
      outcome.method === "recovery"
        ? "Super admin login MFA verified with a single-use recovery code"
        : "Super admin login MFA verified with TOTP",
    metadata: { stage: "login", method: outcome.method },
  });

  const response = NextResponse.json({
    ok: true,
    usedRecoveryCode: outcome.method === "recovery",
    user: {
      id: admin.id,
      fullName: admin.fullName,
      email: admin.email,
      role: "super-admin",
    },
  });
  clearSuperAdminMfaChallengeCookie(response);
  clearAdminSessionCookie(response);
  clearStudentSessionCookie(response);
  await setSuperAdminSessionCookie(response, actor);
  return response;
}
