import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SENIORS_ROLES,
  type SeniorsRole,
} from "@/infrastructure/auth/auth-constants";
import {
  ChallengeStoreUnavailableError,
  consumeTicketAtomic,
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
import { clearSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import {
  CreateSchoolError,
  createSeniorsSchool,
} from "@/infrastructure/seniors/create-seniors-school";
import { isValidSchoolSlug } from "@/shared/lib/seniors-platform-urls";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { submitSeniorsJoinRequest } from "@/infrastructure/seniors/seniors-join-requests";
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

async function setRoleSession(
  response: NextResponse,
  session: {
    userId: string;
    tenant: string;
    role: SeniorsRole;
    email: string;
    fullName: string;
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

    const body = (await request.json()) as {
      role?: string;
      schoolCode?: string;
      schoolName?: string;
      fullName?: string;
      phone?: string;
      classLabel?: string;
      rollNumber?: string;
      subject?: string;
      childQuery?: string;
    };

    const role = body.role?.trim() ?? "";
    const schoolCode = body.schoolCode?.trim().toLowerCase() ?? "";
    const schoolName = body.schoolName?.trim() ?? "";
    const fullName = body.fullName?.trim() ?? "";
    const phone = body.phone?.trim() ?? "";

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

      const consumed = await consumeTicketAtomic(ticket.id);
      if (!consumed) {
        return NextResponse.json(
          { error: "Verify your email OTP first" },
          { status: 401 },
        );
      }

      const created = await createSeniorsSchool({
        schoolName,
        schoolCode,
        adminName: fullName,
        adminEmail: email,
        adminPasswordHash: ticket.passwordHash,
        phone,
      });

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

    if (ticket.mode === "login") {
      const eligible = ticket.eligibleUserIds.some(
        (u) =>
          u.tenantId === tenant.id &&
          u.role === role,
      );
      if (!eligible) {
        return NextResponse.json(
          {
            error: `No ${role.replace("-", " ")} account found for this email at this school`,
          },
          { status: 401 },
        );
      }

      const user = await prisma.platformUser.findFirst({
        where: {
          tenantId: tenant.id,
          email,
          userType: role,
        },
      });

      if (!user || !user.passwordHash) {
        return NextResponse.json(
          {
            error: `No ${role.replace("-", " ")} account found for this email at this school`,
          },
          { status: 401 },
        );
      }

      if (await isUserSuspended(tenant.id, user.id)) {
        return NextResponse.json(
          { error: SUSPENDED_LOGIN_MESSAGE, suspended: true },
          { status: 403 },
        );
      }

      const consumedAndUpdated = await prisma.$transaction(async (tx) => {
        const consumed = await consumeTicketAtomic(ticket.id, tx);
        if (!consumed) return false;
        await tx.platformUser.update({
          where: { id: user.id },
          data: {
            lastLoginAt: new Date(),
            ...(fullName ? { fullName } : {}),
            ...(phone ? { phone } : {}),
            emailVerified: true,
          },
        });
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
        redirectTo: seniorsTenantPortalPath(schoolCode, role),
        tenant: schoolCode,
        user: {
          id: user.id,
          fullName: fullName || user.fullName,
          email: user.email,
          role,
        },
      });

      clearSeniorsAuthTicketCookie(response);
      await setRoleSession(response, {
        userId: user.id,
        tenant: schoolCode,
        role,
        email: user.email,
        fullName: fullName || user.fullName,
      });

      void trackSeniorsEvent(tenant.id, "login", user.id, role).catch(() => {});
      return response;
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

      const consumed = await consumeTicketAtomic(ticket.id);
      if (!consumed) {
        return NextResponse.json(
          { error: "Verify your email OTP first" },
          { status: 401 },
        );
      }

      const joinRequest = await submitSeniorsJoinRequest(tenant.id, {
        role,
        fullName,
        email,
        passwordHash: ticket.passwordHash,
        phone,
        requestedClassLabel:
          role === "parent" ? body.childQuery?.trim() : body.classLabel,
        rollNumber: role === "student" ? body.rollNumber : undefined,
        requestedSubject: role === "teacher" ? body.subject : undefined,
      });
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
    if (error instanceof ChallengeStoreUnavailableError) {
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
