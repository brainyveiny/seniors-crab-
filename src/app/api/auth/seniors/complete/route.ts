import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SENIORS_ROLES,
  type SeniorsRole,
} from "@/infrastructure/auth/auth-constants";
import {
  ChallengeStoreUnavailableError,
  consumeTicketAtomic,
  matchesLoginCredentialBinding,
  readActiveVerifiedTicket,
} from "@/infrastructure/auth/seniors-auth-challenges";
import {
  clearSeniorsAuthTicketCookie,
  getSeniorsAuthTicketTokenFromRequest,
  isJoinRequestRole,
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
import { getUserSessionVersion, SessionRevocationStoreError } from "@/infrastructure/auth/seniors-session-versions";
import { FeatureNotSetUpError } from "@/infrastructure/seniors/seniors-optional-table";
import { clearSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import {
  CreateSchoolError,
  createSeniorsSchool,
} from "@/infrastructure/seniors/create-seniors-school";
import { isValidSchoolSlug } from "@/shared/lib/seniors-platform-urls";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { submitSeniorsJoinRequest } from "@/infrastructure/seniors/seniors-join-requests";
import { clientIpFromRequest, enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { scheduleSeniorsAuthStateCleanup } from "@/infrastructure/seniors/seniors-auth-cleanup";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import {
  isUserSuspended,
} from "@/infrastructure/seniors/seniors-user-status";
import {
  SENIORS_REQUEST_STATUS_PATH,
  seniorsTenantPortalPath,
} from "@/shared/lib/seniors-platform-urls";

function isSeniorsRole(value: string): value is SeniorsRole {
  return (SENIORS_ROLES as readonly string[]).includes(value);
}

async function setRoleSession(
  response: NextResponse,
  session: {
    userId: string;
    tenant: string;
    role: SeniorsRole;
    email: string;
    fullName: string;
    tv?: number;
  },
) {
  clearSuperAdminSessionCookie(response);
  clearAdminSessionCookie(response);
  clearStudentSessionCookie(response);
  clearParentSessionCookie(response);
  clearTeacherSessionCookie(response);
  setSeniorsSchoolCookie(response, session.tenant);

  const payload = {
    userId: session.userId,
    tenant: session.tenant,
    role: session.role as "student" | "parent" | "teacher" | "school-admin",
    email: session.email,
    fullName: session.fullName,
    tv: session.tv,
  };

  if (session.role === "student") await setStudentSessionCookie(response, payload);
  else if (session.role === "parent") await setParentSessionCookie(response, payload);
  else if (session.role === "teacher") await setTeacherSessionCookie(response, payload);
  else if (session.role === "school-admin") await setAdminSessionCookie(response, payload);
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const limited = await enforceDistributedRateLimit([{
    key: "auth-complete:ip:" + clientIpFromRequest(request), maxRequests: 12, windowMs: 10 * 60 * 1000,
  }]);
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
      purpose: "auth_ticket",
      expectedModes: ["login", "signup"],
    });
    if (!ticket) {
      return NextResponse.json(
        { error: "Verify your email OTP first" },
        { status: 401 },
      );
    }

    const body = await readSeniorsJsonObject(request);
    if (!body || ["role","schoolCode","schoolName","fullName","phone","classLabel","rollNumber","subject","childQuery"].some(
      (key) => body[key] !== undefined && typeof body[key] !== "string",
    )) return NextResponse.json({ error: "Invalid account request" }, { status: 400 });
    const field = (key: string) => typeof body[key] === "string" ? body[key].trim() : "";
    const role = field("role");
    const schoolCode = field("schoolCode").toLowerCase();
    const schoolName = field("schoolName");
    const fullName = field("fullName");
    const phone = field("phone");

    if (!isSeniorsRole(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    if (!fullName) {
      return NextResponse.json({ error: "Full name is required" }, { status: 400 });
    }

    const email = ticket.email;
    const prisma = getPrismaClient();

    // School self-signup: create tenant + admin, consume ticket atomically, issue session.
    if (ticket.mode === "signup" && role === "school-admin") {
      if (!schoolName) {
        return NextResponse.json({ error: "School name is required" }, { status: 400 });
      }
      if (!schoolCode) {
        return NextResponse.json({ error: "School code is required" }, { status: 400 });
      }
      if (!isValidSchoolSlug(schoolCode)) {
        return NextResponse.json(
          { error: "School code must be 2–40 lowercase letters, numbers, or hyphens and cannot be a reserved name." },
          { status: 400 },
        );
      }
      if (!ticket.passwordHash) {
        return NextResponse.json(
          { error: "Verify your email OTP first" },
          { status: 401 },
        );
      }

      const existingTenant = await prisma.tenant.findUnique({
        where: { slug: schoolCode },
        select: { id: true },
      });
      if (existingTenant) {
        return NextResponse.json(
          { error: "School code already taken. Try a different code." },
          { status: 409 },
        );
      }

      const created = await prisma.$transaction(async (tx) => {
        if (!(await consumeTicketAtomic(ticket.id, tx))) return null;
        return createSeniorsSchool({
          schoolName,
          schoolCode,
          adminName: fullName,
          adminEmail: email,
          adminPasswordHash: ticket.passwordHash,
          phone,
        }, tx);
      }, { isolationLevel: "Serializable" });
      if (!created) {
        return NextResponse.json(
          { error: "Verify your email OTP first" },
          { status: 401 },
        );
      }

      const response = NextResponse.json({
        ok: true,
        redirectTo: seniorsTenantPortalPath(created.slug, "school-admin"),
        tenant: created.slug,
        user: {
          id: created.admin.id,
          fullName: created.admin.fullName,
          email: created.admin.email,
          role: "school-admin" as const,
        },
      });

      clearSeniorsAuthTicketCookie(response);
      await setRoleSession(response, {
        userId: created.admin.id,
        tenant: created.slug,
        role: "school-admin",
        email: created.admin.email,
        fullName: created.admin.fullName,
      });

      void trackSeniorsEvent(created.tenantId, "signup", created.admin.id, "school-admin").catch(
        () => {},
      );
      return response;
    }

    if (!schoolCode) {
      return NextResponse.json({ error: "School code is required" }, { status: 400 });
    }

    if (ticket.mode === "login") {
      const invalid = () => NextResponse.json(
        { error: "Could not sign in with this school and role. Verify your details or request a new code." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
      const candidates = ticket.eligibleUserIds.filter((record) =>
        record.tenantSlug === schoolCode && record.role === role && typeof record.credentialBinding === "string",
      );
      if (candidates.length !== 1) return invalid();
      const candidate = candidates[0]!;

      const settled = await prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.findFirst({
          where: { id: candidate.tenantId, slug: schoolCode, activeTemplateId: "seniors-platform", status: { not: "suspended" } },
          select: { id: true },
        });
        if (!tenant) return null;
        // Use the same account-row lock as credential reset and suspension.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "PlatformUser" WHERE "id" = ${candidate.id}
            AND "tenantId" = ${tenant.id} AND "userType" = ${role} FOR UPDATE
        `;
        if (locked.length !== 1) return null;
        const user = await tx.platformUser.findFirst({
          where: { id: candidate.id, tenantId: tenant.id, email, userType: role },
          select: { id: true, fullName: true, email: true, passwordHash: true },
        });
        if (!user?.passwordHash ||
            !matchesLoginCredentialBinding(user.id, user.passwordHash, candidate.credentialBinding) ||
            await isUserSuspended(tenant.id, user.id, tx)) return null;

        const tv = await getUserSessionVersion(user.id, tx);
        if (!(await consumeTicketAtomic(ticket.id, tx))) return null;
        await tx.platformUser.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date(), emailVerified: true },
        });
        return { tenantId: tenant.id, id: user.id, email: user.email, fullName: user.fullName, tv };
      });
      if (!settled) return invalid();

      const response = NextResponse.json({
        ok: true,
        redirectTo: seniorsTenantPortalPath(schoolCode, role),
        tenant: schoolCode,
        user: { id: settled.id, fullName: settled.fullName, email: settled.email, role },
      }, { headers: { "Cache-Control": "no-store" } });
      clearSeniorsAuthTicketCookie(response);
      await setRoleSession(response, {
        userId: settled.id, tenant: schoolCode, role,
        email: settled.email, fullName: settled.fullName, tv: settled.tv,
      });
      scheduleSeniorsAuthStateCleanup();
      void trackSeniorsEvent(settled.tenantId, "login", settled.id, role).catch(() => {});
      return response;
    }

    const tenant = await prisma.tenant.findUnique({ where: { slug: schoolCode } });
    if (!tenant || tenant.activeTemplateId !== "seniors-platform") {
      return NextResponse.json(
        { error: "School not found. Check your school code." },
        { status: 404 },
      );
    }

    if (tenant.status === "suspended") {
      return NextResponse.json(
        { error: "This school's access is suspended. Please contact Seniors support." },
        { status: 403 },
      );
    }

    // Signup for student, teacher, OR parent MUST go through explicit school-admin approval.
    // Parents never self-link or enumerate students during signup.
    if (isJoinRequestRole(role)) {
      if (!ticket.passwordHash) {
        return NextResponse.json(
          { error: "Verify your email OTP first" },
          { status: 401 },
        );
      }

      const joinRequest = await prisma.$transaction(async (tx) => {
        if (!(await consumeTicketAtomic(ticket.id, tx))) return null;
        return submitSeniorsJoinRequest(tenant.id, {
          role,
          fullName,
          email,
          passwordHash: ticket.passwordHash,
          phone,
          requestedClassLabel:
            role === "parent" ? field("childQuery") : field("classLabel"),
          rollNumber: role === "student" ? field("rollNumber") : undefined,
          requestedSubject: role === "teacher" ? field("subject") : undefined,
        }, tx);
      }, { isolationLevel: "Serializable" });
      if (!joinRequest) {
        return NextResponse.json(
          { error: "Verify your email OTP first" },
          { status: 401 },
        );
      }
      revalidateSeniorsDashboards(tenant.id);

      const response = NextResponse.json({
        ok: true,
        pendingApproval: true,
        redirectTo: SENIORS_REQUEST_STATUS_PATH,
        tenant: schoolCode,
        request: {
          id: joinRequest.id,
          status: joinRequest.status,
          role,
        },
      });

      clearSeniorsAuthTicketCookie(response);
      await setSeniorsJoinRequestSessionCookie(response, {
        purpose: "seniors-join-request",
        requestId: joinRequest.id,
        tenant: schoolCode,
        role,
      });

      void trackSeniorsEvent(tenant.id, "signup", joinRequest.id, role).catch(() => {});
      return response;
    }

    return NextResponse.json({ error: "Unsupported signup role" }, { status: 400 });
  } catch (error) {
    if (error instanceof ChallengeStoreUnavailableError || error instanceof FeatureNotSetUpError || error instanceof SessionRevocationStoreError) {
      return NextResponse.json(
        { error: "Verification service temporarily unavailable." },
        { status: 503 },
      );
    }
    if (error instanceof CreateSchoolError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("[auth/seniors/complete POST]", error);
    return NextResponse.json({ error: "Failed to complete sign-in" }, { status: 500 });
  }
}
