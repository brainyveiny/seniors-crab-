import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SENIORS_ROLES } from "@/infrastructure/auth/auth-constants";
import { hashPassword } from "@/infrastructure/auth/password";
import { pickPrimarySeniorsAccount } from "@/infrastructure/auth/seniors-account-resolution";
import {
  ChallengeStoreUnavailableError,
  consumeTicketAtomic,
  readActiveVerifiedTicket,
} from "@/infrastructure/auth/seniors-auth-challenges";
import {
  clearSeniorsAuthTicketCookie,
  getSeniorsAuthTicketTokenFromRequest,
} from "@/infrastructure/auth/seniors-auth-session";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { bumpUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";
import {
  isUserSuspended,
  SUSPENDED_LOGIN_MESSAGE,
} from "@/infrastructure/seniors/seniors-user-status";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const limited = await enforceDistributedRateLimit([
    { key: `reset-pwd:ip:${ip}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (limited) return limited;

  try {
    const rawToken = getSeniorsAuthTicketTokenFromRequest(request);
    if (!rawToken) {
      return NextResponse.json(
        { error: "Verify your email OTP first" },
        { status: 401 },
      );
    }

    const ticket = await readActiveVerifiedTicket({
      rawToken,
      purpose: "forgot_ticket",
      expectedModes: ["forgot"],
    });
    if (!ticket) {
      return NextResponse.json(
        { error: "Verify your email OTP first" },
        { status: 401 },
      );
    }

    const body = await readSeniorsJsonObject(request);
    if (!body || typeof body.newPassword !== "string" ||
        (body.schoolCode !== undefined && typeof body.schoolCode !== "string") ||
        (body.role !== undefined && (typeof body.role !== "string" ||
          !(SENIORS_ROLES as readonly string[]).includes(body.role)))) {
      return NextResponse.json({ error: "Invalid password reset request" }, { status: 400 });
    }
    const newPassword = body.newPassword.trim();
    const schoolCode = typeof body.schoolCode === "string" ? body.schoolCode.trim().toLowerCase() : "";
    const role = typeof body.role === "string" ? body.role : undefined;

    if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
      return NextResponse.json(
        { error: "Choose a password of at least 8 characters and at most 72 UTF-8 bytes." },
        { status: 400 },
      );
    }

    const prisma = getPrismaClient();
    const users = await prisma.platformUser.findMany({
      where: {
        email: ticket.email,
        userType: role ?? { in: [...SENIORS_ROLES] },
        tenant: {
          activeTemplateId: "seniors-platform",
          ...(schoolCode ? { slug: schoolCode } : {}),
        },
      },
      select: {
        id: true,
        tenantId: true,
        userType: true,
        lastLoginAt: true,
        joinedAt: true,
        tenant: { select: { slug: true, status: true, customDomain: true } },
      },
      take: 8,
    });

    if (users.length === 0) {
      return NextResponse.json(
        { error: "No Seniors account found for this email" },
        { status: 404 },
      );
    }

    // Email ownership is already OTP-verified. If the email has accounts at
    // multiple schools, reset the primary one (same deterministic backend
    // resolution as login) — never ask for a school code.
    if (users.length > 1) {
      console.warn("[auth/seniors/forgot-password/reset] ambiguous email resolved", users.length);
    }
    const target = pickPrimarySeniorsAccount(users, ticket.email) as (typeof users)[number];
    if (target.tenant.status === "suspended" || await isUserSuspended(target.tenantId, target.id)) {
      return NextResponse.json({ error: SUSPENDED_LOGIN_MESSAGE, suspended: true }, { status: 403 });
    }

    const passwordHash = await hashPassword(newPassword);
    const consumedAndUpdated = await prisma.$transaction(async (tx) => {
      if (!(await consumeTicketAtomic(ticket.id, tx))) return false;
      await tx.platformUser.update({
        where: { id: target.id, tenantId: target.tenantId, email: ticket.email, userType: target.userType },
        data: { passwordHash },
      });
      await bumpUserSessionVersion(target.id, tx);
      return true;
    });

    if (!consumedAndUpdated) {
      return NextResponse.json(
        { error: "Verify your email OTP first" },
        { status: 401 },
      );
    }

    const response = NextResponse.json({
      ok: true,
      message: "Password updated. You can sign in now.",
    });
    clearSeniorsAuthTicketCookie(response);
    return response;
  } catch (error) {
    if (error instanceof ChallengeStoreUnavailableError) {
      return NextResponse.json(
        { error: "Verification service temporarily unavailable." },
        { status: 503 },
      );
    }
    console.error("[auth/seniors/forgot-password/reset POST]", error);
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 });
  }
}
