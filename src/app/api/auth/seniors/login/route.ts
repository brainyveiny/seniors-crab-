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
  enforceExistingDistributedRateLimit,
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

// School networks commonly share a single public IP. Allow a bounded 500-pupil
// arrival with retry headroom; retain the stricter email-specific admission
// limits below. This is not a per-account security limit or a load-test claim.
const LOGIN_SHARED_IP_LIMIT = 600;
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_IP_FAILURE_LIMIT = 10;

function isSeniorsRole(value: string): value is SeniorsRole {
  return (SENIORS_ROLES as readonly string[]).includes(value);
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimited = await enforceDistributedRateLimit(
    [{ key: `login:ip:${ip}`, maxRequests: LOGIN_SHARED_IP_LIMIT, windowMs: LOGIN_WINDOW_MS }],
    "Too many login attempts. Please try again later.",
  );
  if (ipLimited) return ipLimited;

  // Keep malformed-request abuse protection strict even though the aggregate
  // IP guard must accommodate many legitimate pupils behind NAT.
  async function malformed(message: string) {
    const limited = await enforceDistributedRateLimit(
      [{ key: `login:malformed:ip:${ip}`, maxRequests: 10, windowMs: LOGIN_WINDOW_MS }],
      "Too many login attempts. Please try again later.",
    );
    return limited ?? NextResponse.json({ error: message }, { status: 400 });
  }
  let body: { tenant?: unknown; email?: unknown; password?: unknown; role?: unknown };
  try {
    body = await request.json();
  } catch {
    return malformed("Invalid login request");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof body.email !== "string" || body.email.length > 254 ||
      typeof body.password !== "string" || body.password.length > 4096 ||
      (body.tenant !== undefined && (typeof body.tenant !== "string" || body.tenant.length > 40)) ||
      (body.role !== undefined && typeof body.role !== "string")) {
    return malformed("Invalid login request");
  }

  try {
    const tenantSlug = typeof body.tenant === "string" ? body.tenant.trim().toLowerCase() : "";
    const email = body.email.trim().toLowerCase();
    const password = body.password.trim();
    const expectedRole = typeof body.role === "string" ? body.role.trim() : "";

    if (!email || !password) {
      return malformed("email and password are required");
    }
    if (expectedRole && !isSeniorsRole(expectedRole)) {
      return malformed("Invalid role");
    }

    // Only explicit student sign-in to a specific school receives the
    // classroom admission budget. Other roles and global sign-in retain the
    // former strict aggregate limit; the query below enforces the role/tenant.
    if (!(expectedRole === "student" && tenantSlug)) {
      const generalLimited = await enforceDistributedRateLimit(
        [{ key: `login:general:ip:${ip}`, maxRequests: 10, windowMs: LOGIN_WINDOW_MS }],
        "Too many login attempts. Please try again later.",
      );
      if (generalLimited) return generalLimited;
    }

    const failureKey = `login:invalid-credentials:ip:${ip}`;
    const failureMessage = "Too many unsuccessful login attempts from this network. Please try again later.";
    const checkFailures = () => enforceExistingDistributedRateLimit(failureKey, LOGIN_IP_FAILURE_LIMIT, failureMessage);
    const failedBudget = await checkFailures();
    if (failedBudget) return failedBudget;

    const acctLimited = await enforceDistributedRateLimit(
      [
        { key: `login:acct:${ip}:${email}`, maxRequests: 10, windowMs: 15 * 60 * 1000 },
        { key: `login:email:${email}`, maxRequests: 25, windowMs: 15 * 60 * 1000 },
      ],
      "Too many login attempts. Please try again later.",
    );
    if (acctLimited) return acctLimited;

    const prisma = getPrismaClient();

    // A PostgreSQL statement has one MVCC snapshot, so the password and epoch
    // cannot straddle a committed password reset. Explicit student login avoids
    // holding an interactive transaction open across multiple pool round trips.
    type StudentLoginSnapshot = {
      id: string; fullName: string; email: string; userType: string;
      passwordHash: string | null; tenantId: string;
      tenantSlug: string; tenantStatus: string; preLoginTv: number;
    };
    const candidates = expectedRole === "student" && tenantSlug
      ? (await prisma.$queryRaw<StudentLoginSnapshot[]>`
          SELECT u."id", u."fullName", u."email", u."userType", u."passwordHash",
                 u."tenantId", t."slug" AS "tenantSlug", t."status" AS "tenantStatus",
                 COALESCE(v."version", 1)::int AS "preLoginTv"
          FROM "PlatformUser" u
          JOIN "Tenant" t ON t."id" = u."tenantId"
          LEFT JOIN "SeniorsSessionVersion" v ON v."subjectKey" = 'user:' || u."id"
          WHERE u."email" = ${email} AND u."userType" = 'student'
            AND t."slug" = ${tenantSlug} AND t."activeTemplateId" = 'seniors-platform'
          LIMIT 4
        `).map(({ tenantSlug: slug, tenantStatus: status, ...row }) => ({
          ...row, tenant: { slug, status },
        }))
      : await prisma.$transaction(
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
        const failedBudget = await checkFailures();
        if (failedBudget) return failedBudget;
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

      // Only a rejected credential attempt consumes the strict failure budget.
      // Increment in PostgreSQL atomically, across instances, before returning.
      const failed = await enforceDistributedRateLimit(
        [{ key: failureKey, maxRequests: LOGIN_IP_FAILURE_LIMIT, windowMs: LOGIN_WINDOW_MS }],
        failureMessage,
      );
      return failed ?? NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    // Check again after password work, before creating any role session. A
    // concurrent failure can exhaust the network budget while hashing runs.
    // The total request cap and account-specific attempt budgets bound in-flight work.
    const concurrentFailures = await checkFailures();
    if (concurrentFailures) return concurrentFailures;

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
    const code = error && typeof error === "object" && "code" in error
      ? String(error.code) : "";
    // Log an operational code only, never query arguments, student email or hash.
    console.error("[auth/seniors/login POST]", code || "unexpected");
    if (["P1001", "P1002", "P1008", "P1017", "P2024", "P2028", "P2034"].includes(code)) {
      return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again." },
        { status: 503, headers: { "Retry-After": "2", "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
