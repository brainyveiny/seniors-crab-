import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { hashPassword } from "@/infrastructure/auth/password";
import { setSeniorsSchoolCookie } from "@/infrastructure/auth/seniors-auth-session";
import { bumpUserSessionVersion, getUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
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
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";
import { resolveSeniorsActivationToken } from "@/infrastructure/seniors/seniors-invitations";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import {
  isUserSuspended,
  lockManageableSchoolUser,
  SUSPENDED_LOGIN_MESSAGE,
} from "@/infrastructure/seniors/seniors-user-status";
import { seniorsTenantPortalPath } from "@/shared/lib/seniors-platform-urls";

const INVALID =
  "This activation link is invalid, expired or has already been used. Ask your school administrator for a new link.";

/** GET ?token= -> who the invitation is for (no secrets). */
export async function GET(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }
  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";
  const resolved = await resolveSeniorsActivationToken(token);
  if (!resolved) return NextResponse.json({ error: INVALID }, { status: 410 });
  return NextResponse.json({
    ok: true,
    fullName: resolved.user.fullName,
    email: resolved.user.email,
    role: resolved.user.role,
    schoolName: resolved.tenant.schoolName,
  });
}

/** POST { token, password } -> set first password, mark verified, sign in. */
export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }
  const ip = clientIpFromRequest(request);
  const limited = await enforceDistributedRateLimit(
    [{ key: `activate:${ip}`, maxRequests: 10, windowMs: 15 * 60 * 1000 }],
    "Too many attempts. Please try again later.",
  );
  if (limited) return limited;

  let body: { token?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body.token !== "string" || body.token.length > 4096 ||
      typeof body.password !== "string") {
    return NextResponse.json({ error: "Invalid activation request" }, { status: 400 });
  }
  const password = body.password.trim();
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return NextResponse.json(
      { error: "Choose a password of at least 8 characters and at most 72 UTF-8 bytes.", field: "password" },
      { status: 400 },
    );
  }

  const resolved = await resolveSeniorsActivationToken(typeof body?.token === "string" ? body.token.trim() : "");
  if (!resolved) return NextResponse.json({ error: INVALID }, { status: 410 });

  if (await isUserSuspended(resolved.tenant.id, resolved.user.id)) {
    return NextResponse.json(
      { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
      { status: 403 },
    );
  }

  const prisma = getPrismaClient();
  const now = new Date();
  const nextPasswordHash = await hashPassword(password);
  const tv = await prisma.$transaction(async (tx) => {
    if (!(await lockManageableSchoolUser(tx, resolved.tenant.id, resolved.user.id))) return null;
    if (await getUserSessionVersion(resolved.user.id, tx) !== resolved.sessionVersion) return null;
    const claimed = await tx.platformUser.updateMany({
      where: {
        id: resolved.user.id,
        tenantId: resolved.tenant.id,
        userType: resolved.user.role,
        email: resolved.user.email,
        tenant: { status: { not: "suspended" } },
        seniorsSuspension: null,
        passwordHash: resolved.prevPasswordHash,
        lastLoginAt: resolved.prevLastLoginAt,
      },
      data: {
        passwordHash: nextPasswordHash,
        emailVerified: true,
        lastLoginAt: now,
      },
    });
    if (claimed.count !== 1) return null;
    return bumpUserSessionVersion(resolved.user.id, tx);
  });
  if (tv === null) {
    return NextResponse.json({ error: INVALID }, { status: 410 });
  }

  const { user, tenant } = resolved;
  const response = NextResponse.json({
    ok: true,
    redirectTo: seniorsTenantPortalPath(tenant.slug, user.role),
  });

  clearSuperAdminSessionCookie(response);
  clearAdminSessionCookie(response);
  clearStudentSessionCookie(response);
  clearParentSessionCookie(response);
  clearTeacherSessionCookie(response);
  setSeniorsSchoolCookie(response, tenant.slug);

  const session = {
    userId: user.id,
    tenant: tenant.slug,
    role: user.role,
    email: user.email,
    fullName: user.fullName,
    tv,
  };
  if (user.role === "student") await setStudentSessionCookie(response, session);
  else if (user.role === "parent") await setParentSessionCookie(response, session);
  else await setTeacherSessionCookie(response, session);

  void trackSeniorsEvent(tenant.id, "activate", user.id, user.role).catch(() => {});
  return response;
}
