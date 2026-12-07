import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  clearSeniorsJoinRequestSessionCookie,
  getSeniorsJoinRequestSessionFromRequest,
} from "@/infrastructure/auth/seniors-auth-session";
import {
  clearAdminSessionCookie,
  clearParentSessionCookie,
  clearStudentSessionCookie,
  clearTeacherSessionCookie,
  setParentSessionCookie,
  setStudentSessionCookie,
  setTeacherSessionCookie,
} from "@/infrastructure/auth/session";
import { getUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { clearSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { setSeniorsSchoolCookie } from "@/infrastructure/auth/seniors-auth-session";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import {
  lockManageableSchoolUser,
  SUSPENDED_LOGIN_MESSAGE,
} from "@/infrastructure/seniors/seniors-user-status";
import { seniorsTenantPortalPath } from "@/shared/lib/seniors-platform-urls";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const session = await getSeniorsJoinRequestSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "No active join request session" }, { status: 401 });
  }

  const prisma = getPrismaClient();
  const joinRequest = await prisma.seniorsJoinRequest.findFirst({
    where: { id: session.requestId, status: "approved" },
    include: { tenant: { select: { slug: true, status: true } } },
  });

  if (!joinRequest || joinRequest.tenant.slug !== session.tenant || joinRequest.role !== session.role) {
    return NextResponse.json(
      { error: "Your request is not approved yet" },
      { status: 403 },
    );
  }

  if (joinRequest.tenant.status === "suspended") {
    return NextResponse.json(
      { error: "This school's access is suspended. Please contact Seniors support." },
      { status: 403 },
    );
  }

  if (!joinRequest.approvedUserId) {
    return NextResponse.json({ error: "Approved account not found" }, { status: 404 });
  }

  const tenant = joinRequest.tenant.slug;
  const role = session.role;
  const result = await prisma.$transaction(async (tx) => {
    const userId = joinRequest.approvedUserId!;
    if (!(await lockManageableSchoolUser(tx, joinRequest.tenantId, userId))) {
      return { status: "missing" } as const;
    }
    const user = await tx.platformUser.findFirst({
      where: {
        id: userId,
        tenantId: joinRequest.tenantId,
        userType: role,
        email: joinRequest.email,
      },
      select: { id: true, fullName: true, email: true, passwordHash: true, lastLoginAt: true },
    });
    if (!user) return { status: "missing" } as const;

    const suspended = await tx.seniorsUserSuspension.findFirst({
      where: { tenantId: joinRequest.tenantId, userId },
      select: { id: true },
    });
    if (suspended) return { status: "suspended" } as const;
    const tv = await getUserSessionVersion(userId, tx);
    if (user.lastLoginAt || !user.passwordHash || tv !== 1) return { status: "used" } as const;

    const claimed = await tx.platformUser.updateMany({
      where: {
        id: userId,
        tenantId: joinRequest.tenantId,
        userType: role,
        email: joinRequest.email,
        passwordHash: user.passwordHash,
        lastLoginAt: null,
        tenant: { status: { not: "suspended" } },
      },
      data: { lastLoginAt: new Date() },
    });
    if (claimed.count !== 1) return { status: "used" } as const;
    return { status: "ok", user, tv } as const;
  });
  if (result.status === "missing") {
    return NextResponse.json({ error: "Approved account not found" }, { status: 404 });
  }
  if (result.status === "suspended") {
    return NextResponse.json({ error: SUSPENDED_LOGIN_MESSAGE, suspended: true }, { status: 403 });
  }
  if (result.status !== "ok") {
    const response = NextResponse.json(
      { error: "This approval has already been used or the account changed. Please sign in normally." },
      { status: 410 },
    );
    clearSeniorsJoinRequestSessionCookie(response);
    return response;
  }
  const { user, tv } = result;

  const response = NextResponse.json({
    ok: true,
    redirectTo: seniorsTenantPortalPath(tenant, role),
    tenant,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role,
    },
  });

  clearSuperAdminSessionCookie(response);
  clearAdminSessionCookie(response);
  clearStudentSessionCookie(response);
  clearParentSessionCookie(response);
  clearTeacherSessionCookie(response);
  clearSeniorsJoinRequestSessionCookie(response);
  setSeniorsSchoolCookie(response, tenant);

  const roleSession = {
    userId: user.id,
    tenant,
    role,
    email: user.email,
    fullName: user.fullName,
    tv,
  };

  if (role === "student") await setStudentSessionCookie(response, roleSession);
  else if (role === "parent") await setParentSessionCookie(response, roleSession);
  else await setTeacherSessionCookie(response, roleSession);

  void trackSeniorsEvent(joinRequest.tenantId, "login", user.id, role).catch(() => {});
  return response;
}
