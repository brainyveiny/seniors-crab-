import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  SUPER_ADMIN_BOOTSTRAP_EMAIL,
  SUPER_ADMIN_BOOTSTRAP_PASSWORD,
} from "@/infrastructure/auth/auth-constants";
import { hashPassword, verifyPassword } from "@/infrastructure/auth/password";
import { getSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import {
  clearAdminSessionCookie,
  clearParentSessionCookie,
  clearSeniorsViewerCookie,
  clearStudentSessionCookie,
  clearTeacherSessionCookie,
} from "@/infrastructure/auth/session";
import {
  clearSuperAdminMfaChallengeCookie,
  setSuperAdminMfaChallengeCookie,
} from "@/infrastructure/auth/super-admin-mfa";
import { setSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";

function constantTimeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimited = await enforceDistributedRateLimit(
    [{ key: `super-admin-login:ip:${ip}`, maxRequests: 5, windowMs: 15 * 60 * 1000 }],
    "Too many login attempts. Please try again later.",
  );
  if (ipLimited) return ipLimited;

  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase();
    const password = body.password?.trim();

    if (!email || !password) {
      return NextResponse.json(
        { error: "email and password are required" },
        { status: 400 },
      );
    }

    const acctLimited = await enforceDistributedRateLimit(
      [
        {
          key: `super-admin-login:acct:${ip}:${email}`,
          maxRequests: 5,
          windowMs: 15 * 60 * 1000,
        },
      ],
      "Too many login attempts. Please try again later.",
    );
    if (acctLimited) return acctLimited;

    const prisma = getPrismaClient();
    const snapshot = await prisma.$transaction(
      async (tx) => {
        let row = await tx.platformSuperAdmin.findUnique({ where: { email } });

        if (!row) {
          const count = await tx.platformSuperAdmin.count();
          const canBootstrap =
            count === 0 &&
            Boolean(SUPER_ADMIN_BOOTSTRAP_EMAIL) &&
            Boolean(SUPER_ADMIN_BOOTSTRAP_PASSWORD) &&
            email === SUPER_ADMIN_BOOTSTRAP_EMAIL &&
            constantTimeSecretEqual(password, SUPER_ADMIN_BOOTSTRAP_PASSWORD);

          if (canBootstrap) {
            row = await tx.platformSuperAdmin.create({
              data: {
                fullName: "Platform Super Admin",
                email,
                passwordHash: await hashPassword(password),
                lastLoginAt: new Date(),
              },
            });
          }
        }
        if (!row) return null;
        const preLoginTv = await getSuperAdminSessionVersion(row.id, tx);
        return { admin: row, preLoginTv };
      },
      { isolationLevel: "RepeatableRead" },
    );

    if (!snapshot) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }
    const { admin, preLoginTv } = snapshot;

    if (!admin.isActive) {
      return NextResponse.json({ error: "Account disabled" }, { status: 403 });
    }

    const valid = await verifyPassword(password, admin.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    if (admin.mfaEnabled) {
      const challengeResponse = NextResponse.json({
        ok: true,
        mfaRequired: true,
      });
      await setSuperAdminMfaChallengeCookie(challengeResponse, {
        userId: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        tv: preLoginTv,
      });
      return challengeResponse;
    }

    await prisma.platformSuperAdmin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    const response = NextResponse.json({
      ok: true,
      mfaEnrolled: false,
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
    clearParentSessionCookie(response);
    clearTeacherSessionCookie(response);
    clearSeniorsViewerCookie(response);
    await setSuperAdminSessionCookie(response, {
      userId: admin.id,
      role: "super-admin",
      email: admin.email,
      fullName: admin.fullName,
      tv: preLoginTv,
    });

    return response;
  } catch (error) {
    console.error("[auth/super-admin/login POST]", error);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
