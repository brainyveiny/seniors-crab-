import { NextResponse } from "next/server";
import {
  SENIORS_ROLES,
  type SeniorsRole,
} from "@/infrastructure/auth/auth-constants";
import { verifyPassword } from "@/infrastructure/auth/password";
import { getUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import {
  setSeniorsJoinRequestSessionCookie,
  setSeniorsSchoolCookie,
} from "@/infrastructure/auth/seniors-auth-session";
import {
  clearAdminSessionCookie,
  clearParentSessionCookie,
  clearStudentSessionCookie,
  clearTeacherSessionCookie,
  setAdminSessionCookie,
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
import { findJoinRequestForLogin } from "@/infrastructure/seniors/seniors-join-requests";
import { scheduleSeniorsAuthStateCleanup } from "@/infrastructure/seniors/seniors-auth-cleanup";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import {
  isUserSuspended,
  SUSPENDED_LOGIN_MESSAGE,
} from "@/infrastructure/seniors/seniors-user-status";
import {
  SENIORS_REQUEST_STATUS_PATH,
  seniorsTenantPortalPath,
} from "@/shared/lib/seniors-platform-urls";

function isSeniorsRole(value: string): value is SeniorsRole {
  return (SENIORS_ROLES as readonly string[]).includes(value);
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimited = await enforceDistributedRateLimit(
    [{ key: `login:ip:${ip}`, maxRequests: 10, windowMs: 15 * 60 * 1000 }],
    "Too many login attempts. Please try again later.",
  );
  if (ipLimited) return ipLimited;

  try {
    const body = (await request.json()) as {
      tenant?: string;
      email?: string;
      password?: string;
      role?: string;
    };

    const tenantSlug = body.tenant?.trim().toLowerCase() || "";
    const email = body.email?.trim().toLowerCase();
    const password = body.password?.trim();
    const expectedRole = body.role?.trim();

    if (!email || !password) {
      return NextResponse.json(
        { error: "email and password are required" },
        { status: 400 },
      );
    }

    if (expectedRole && !isSeniorsRole(expectedRole)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const acctLimited = await enforceDistributedRateLimit(
      [
        { key: `login:acct:${ip}:${email}`, maxRequests: 10, windowMs: 15 * 60 * 1000 },
        { key: `login:email:${email}`, maxRequests: 25, windowMs: 15 * 60 * 1000 },
      ],
      "Too many login attempts. Please try again later.",
    );
    if (acctLimited) return acctLimited;

    const prisma = getPrismaClient();

    const candidates = await prisma.$transaction(
      async (tx) => {
        const rows = await tx.platformUser.findMany({
          where: {
            email,
            userType: expectedRole
              ? expectedRole
              : { in: [...SENIORS_ROLES] },
            tenant: {
              activeTemplateId: "seniors-platform",
              ...(tenantSlug ? { slug: tenantSlug } : {}),
            },
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            userType: true,
            passwordHash: true,
            tenantId: true,
            tenant: { select: { slug: true, status: true } },
          },
          take: tenantSlug ? 4 : 8,
        });
        const snapshots = [];
        for (const row of rows) {
          const preLoginTv = await getUserSessionVersion(row.id, tx);
          snapshots.push({ ...row, preLoginTv });
        }
        return snapshots;
      },
      { isolationLevel: "RepeatableRead" },
    );

    const matched: typeof candidates = [];
    for (const user of candidates) {
      if (!user.passwordHash) continue;
      if (await verifyPassword(password, user.passwordHash)) {
        matched.push(user);
        if (tenantSlug) break;
      }
    }

    if (matched.length === 0) {
      const joinRole =
        expectedRole === "student" ||
        expectedRole === "teacher" ||
        expectedRole === "parent"
          ? expectedRole
          : undefined;
      const joinRequest = await findJoinRequestForLogin(
        email,
        password,
        joinRole,
        tenantSlug || undefined,
      );

      if (joinRequest) {
        const role = joinRequest.role as "student" | "teacher" | "parent";
        const resolvedTenant = joinRequest.tenant.slug;

        if (joinRequest.tenant.status === "suspended") {
          return NextResponse.json(
            { error: "This school's access is suspended. Please contact Seniors support." },
            { status: 403 },
          );
        }

        if (expectedRole && role !== expectedRole) {
          return NextResponse.json(
            {
              error: `This request is for a ${role}, not a ${expectedRole.replace("-", " ")}. Use the correct login page.`,
            },
            { status: 403 },
          );
        }

        const response = NextResponse.json({
          ok: true,
          pendingApproval: joinRequest.status !== "approved",
          user: {
            id: joinRequest.approvedUserId ?? joinRequest.id,
            fullName: joinRequest.fullName,
            email: joinRequest.email,
            role,
          },
          redirectTo:
            joinRequest.status === "approved"
              ? seniorsTenantPortalPath(resolvedTenant, role)
              : SENIORS_REQUEST_STATUS_PATH,
          tenant: resolvedTenant,
        });

        clearSuperAdminSessionCookie(response);
        clearAdminSessionCookie(response);
        clearStudentSessionCookie(response);
        clearParentSessionCookie(response);
        clearTeacherSessionCookie(response);

        if (joinRequest.status === "approved" && joinRequest.approvedUserId) {
          const user = await prisma.platformUser.findUnique({
            where: { id: joinRequest.approvedUserId },
          });
          if (!user) {
            return NextResponse.json({ error: "Approved account not found" }, { status: 404 });
          }

          if (await isUserSuspended(joinRequest.tenantId, user.id)) {
            return NextResponse.json(
              { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
              { status: 403 },
            );
          }

          void prisma.platformUser
            .update({
              where: { id: user.id },
              data: { lastLoginAt: new Date() },
            })
            .catch(() => {});

          setSeniorsSchoolCookie(response, resolvedTenant);

          const session = {
            userId: user.id,
            tenant: resolvedTenant,
            role,
            email: user.email,
            fullName: user.fullName,
          };

          if (role === "student") await setStudentSessionCookie(response, session);
          else if (role === "parent") await setParentSessionCookie(response, session);
          else await setTeacherSessionCookie(response, session);

          void trackSeniorsEvent(joinRequest.tenantId, "login", user.id, role).catch(() => {});
          return response;
        }

        await setSeniorsJoinRequestSessionCookie(response, {
          purpose: "seniors-join-request",
          requestId: joinRequest.id,
          tenant: resolvedTenant,
          role,
        });

        return response;
      }

      return NextResponse.json(
        {
          error: expectedRole
            ? `No ${expectedRole.replace("-", " ")} account found for this email`
            : "Invalid credentials",
        },
        { status: 401 },
      );
    }

    if (!tenantSlug && matched.length > 1) {
      const schools = [...new Set(matched.map((u) => u.tenant.slug))];
      return NextResponse.json(
        {
          error: "Multiple schools use this email. Enter your school code.",
          needsSchoolCode: true,
          schools,
        },
        { status: 400 },
      );
    }

    const user = matched[0];
    const resolvedTenant = user.tenant.slug;
    const role = user.userType;

    if (user.tenant.status === "suspended") {
      return NextResponse.json(
        { error: "This school's access is suspended. Please contact Seniors support." },
        { status: 403 },
      );
    }

    if (await isUserSuspended(user.tenantId, user.id)) {
      return NextResponse.json(
        { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
        { status: 403 },
      );
    }

    if (expectedRole && role !== expectedRole) {
      return NextResponse.json(
        {
          error: `This account is registered as a ${role.replace("-", " ")}. Use the ${role.replace("-", " ")} login page.`,
        },
        { status: 403 },
      );
    }

    void prisma.platformUser
      .update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      })
      .catch(() => {});

    const response = NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role,
      },
      redirectTo: seniorsTenantPortalPath(resolvedTenant, role as SeniorsRole),
      tenant: resolvedTenant,
    });

    clearSuperAdminSessionCookie(response);
    clearAdminSessionCookie(response);
    clearStudentSessionCookie(response);
    clearParentSessionCookie(response);
    clearTeacherSessionCookie(response);
    setSeniorsSchoolCookie(response, resolvedTenant);

    const session = {
      userId: user.id,
      tenant: resolvedTenant,
      role: role as "student" | "parent" | "teacher" | "school-admin",
      email: user.email,
      fullName: user.fullName,
      tv: user.preLoginTv,
    };

    if (role === "student") {
      await setStudentSessionCookie(response, session);
    } else if (role === "parent") {
      await setParentSessionCookie(response, session);
    } else if (role === "teacher") {
      await setTeacherSessionCookie(response, session);
    } else if (role === "school-admin") {
      await setAdminSessionCookie(response, session);
    }

    scheduleSeniorsAuthStateCleanup();
    void trackSeniorsEvent(user.tenantId, "login", user.id, role).catch(() => {});

    return response;
  } catch (error) {
    console.error("[auth/seniors/login POST]", error);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
