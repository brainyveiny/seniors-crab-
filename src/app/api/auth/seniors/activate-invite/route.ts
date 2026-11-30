import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { hashPassword } from "@/infrastructure/auth/password";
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
import { resolveSeniorsActivationToken } from "@/infrastructure/seniors/seniors-invitations";
import {
  isUserSuspended,
  SUSPENDED_LOGIN_MESSAGE,
} from "@/infrastructure/seniors/seniors-user-status";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import {
  seniorsTenantPortalPath,
  SENIORS_SCHOOL_COOKIE,
} from "@/shared/lib/seniors-platform-urls";

const INVALID = "This activation link is invalid, expired or has already been used. Ask your school administrator for a new link.";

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
  let body: { token?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const password = body.password?.trim() ?? "";
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Choose a password with at least 8 characters.", field: "password" },
      { status: 400 },
    );
  }

  const resolved = await resolveSeniorsActivationToken(body.token?.trim() ?? "");
  if (!resolved) return NextResponse.json({ error: INVALID }, { status: 410 });

  if (await isUserSuspended(resolved.tenant.id, resolved.user.id)) {
    return NextResponse.json({ error: SUSPENDED_LOGIN_MESSAGE }, { status: 403 });
  }

  const prisma = getPrismaClient();
  const now = new Date();
  await prisma.platformUser.update({
    where: { id: resolved.user.id },
    data: {
      passwordHash: await hashPassword(password),
      emailVerified: true,
      lastLoginAt: now,
    },
  });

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
  response.cookies.set(SENIORS_SCHOOL_COOKIE, tenant.slug, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  const session = {
    userId: user.id,
    tenant: tenant.slug,
    role: user.role,
    email: user.email,
    fullName: user.fullName,
  };
  if (user.role === "student") await setStudentSessionCookie(response, session);
  else if (user.role === "parent") await setParentSessionCookie(response, session);
  else await setTeacherSessionCookie(response, session);

  void trackSeniorsEvent(tenant.id, "activate", user.id, user.role).catch(() => {});
  return response;
}
