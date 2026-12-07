import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SENIORS_ROLES } from "@/infrastructure/auth/auth-constants";
import { hashPassword } from "@/infrastructure/auth/password";
import {
  ChallengeStoreUnavailableError,
  consumeTicketAtomic,
  readActiveVerifiedTicket,
} from "@/infrastructure/auth/seniors-auth-challenges";
import {
  clearSeniorsAuthTicketCookie,
  getSeniorsAuthTicketTokenFromRequest,
} from "@/infrastructure/auth/seniors-auth-session";
import { bumpUsersSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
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

    const body = (await request.json()) as {
      newPassword?: string;
      schoolCode?: string;
    };

    const newPassword = body.newPassword?.trim() ?? "";
    const schoolCode = body.schoolCode?.trim().toLowerCase() ?? "";

    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 },
      );
    }

    const prisma = getPrismaClient();
    const users = await prisma.platformUser.findMany({
      where: {
        email: ticket.email,
        userType: { in: [...SENIORS_ROLES] },
        tenant: {
          activeTemplateId: "seniors-platform",
          ...(schoolCode ? { slug: schoolCode } : {}),
        },
      },
      select: {
        id: true,
        tenantId: true,
        tenant: { select: { slug: true, status: true } },
      },
    });

    if (users.length === 0) {
      return NextResponse.json(
        {
          error: schoolCode
            ? "No account found for this email at that school"
            : "No Seniors account found for this email",
        },
        { status: 404 },
      );
    }

    if (!schoolCode && users.length > 1) {
      const schools = [...new Set(users.map((u) => u.tenant.slug))];
      return NextResponse.json(
        {
          error: "Multiple schools use this email. Enter your school code.",
          needsSchoolCode: true,
          schools,
        },
        { status: 400 },
      );
    }

    const target = users[0];
    if (users.every((u) => u.tenant.status === "suspended")) {
      return NextResponse.json(
        { error: "This school's access is suspended. Please contact Seniors support." },
        { status: 403 },
      );
    }
    if (users.length === 1 && (await isUserSuspended(target.tenantId, target.id))) {
      return NextResponse.json(
        { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
        { status: 403 },
      );
    }

    const activeUsers: typeof users = [];
    for (const u of users) {
      if (u.tenant.status === "suspended") continue;
      if (await isUserSuspended(u.tenantId, u.id)) continue;
      activeUsers.push(u);
    }
    if (activeUsers.length === 0) {
      return NextResponse.json(
        { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
        { status: 403 },
      );
    }

    const passwordHash = await hashPassword(newPassword);
    const consumedAndUpdated = await prisma.$transaction(async (tx) => {
      const consumed = await consumeTicketAtomic(ticket.id, tx);
      if (!consumed) return false;
      await tx.platformUser.updateMany({
        where: { id: { in: activeUsers.map((u) => u.id) } },
        data: { passwordHash },
      });
      await bumpUsersSessionVersion(
        activeUsers.map((u) => u.id),
        tx,
      );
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
