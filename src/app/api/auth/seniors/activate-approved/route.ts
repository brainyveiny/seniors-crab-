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
import { clearSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { setSeniorsSchoolCookie } from "@/infrastructure/auth/seniors-auth-session";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import {
  isUserSuspended,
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

  if (!joinRequest || joinRequest.tenant.slug !== session.tenant) {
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

  const user = await prisma.platformUser.findUnique({
    where: { id: joinRequest.approvedUserId },
  });
  if (!user || user.tenantId !== joinRequest.tenantId || user.userType !== joinRequest.role) {
    return NextResponse.json({ error: "Approved account not found" }, { status: 404 });
  }

  if (await isUserSuspended(joinRequest.tenantId, user.id)) {
    return NextResponse.json(
      { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
      { status: 403 },
    );
  }

  const role = joinRequest.role as "student" | "teacher" | "parent";
  if (role !== "student" && role !== "teacher" && role !== "parent") {
    return NextResponse.json({ error: "Invalid approved role" }, { status: 403 });
  }
  const tenant = joinRequest.tenant.slug;

  await prisma.platformUser.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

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
  };

  if (role === "student") await setStudentSessionCookie(response, roleSession);
  else if (role === "parent") await setParentSessionCookie(response, roleSession);
  else await setTeacherSessionCookie(response, roleSession);

  void trackSeniorsEvent(joinRequest.tenantId, "login", user.id, role).catch(() => {});
  return response;
}
