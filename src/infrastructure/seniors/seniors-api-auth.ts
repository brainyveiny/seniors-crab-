import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  getAdminSessionFromRequest,
  getParentSessionFromRequest,
  getStudentSessionFromRequest,
  getTeacherSessionFromRequest,
  type AuthSession,
} from "@/infrastructure/auth/session";
import { findTenantBySlug } from "@/infrastructure/database/tenant-repository";
import { isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { seniorsUserStillExists } from "@/infrastructure/seniors/seniors-user-guard";
import { getPrismaClient } from "@/infrastructure/database/prisma";

export async function requireDb() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }
  return null;
}

export async function resolveTenant(slug: string) {
  return findTenantBySlug(slug);
}

export function schoolSuspendedResponse() {
  return NextResponse.json(
    { error: "This school's access is suspended. Please contact Seniors support.", suspended: true },
    { status: 403 },
  );
}

function accountRemoved() {
  return NextResponse.json(
    { error: "Account no longer exists", removed: true },
    { status: 401 },
  );
}

export async function requireTeacherApi(
  request: NextRequest,
  slug: string,
): Promise<{ session: AuthSession; tenantId: string } | NextResponse> {
  const dbErr = await requireDb();
  if (dbErr) return dbErr;
  const session = await getTeacherSessionFromRequest(request);
  if (!session || session.tenant !== slug || session.role !== "teacher") {
    return NextResponse.json({ error: "Teacher login required" }, { status: 401 });
  }
  const tenant = await resolveTenant(slug);
  if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  if (tenant.status === "suspended") return schoolSuspendedResponse();
  if (!(await seniorsUserStillExists(tenant.id, session.userId, "teacher", session.tv))) {
    return accountRemoved();
  }
  return { session, tenantId: tenant.id };
}

export async function requireStudentApi(
  request: NextRequest,
  slug: string,
): Promise<{ session: AuthSession; tenantId: string } | NextResponse> {
  const dbErr = await requireDb();
  if (dbErr) return dbErr;
  const session = await getStudentSessionFromRequest(request);
  if (!session || session.tenant !== slug || session.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }
  const tenant = await resolveTenant(slug);
  if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  if (tenant.status === "suspended") return schoolSuspendedResponse();
  if (!(await seniorsUserStillExists(tenant.id, session.userId, "student", session.tv))) {
    return accountRemoved();
  }
  return { session, tenantId: tenant.id };
}

export async function requireSchoolAdminApi(
  request: NextRequest,
  slug: string,
): Promise<{ session: AuthSession; tenantId: string } | NextResponse> {
  const dbErr = await requireDb();
  if (dbErr) return dbErr;
  const session = await getAdminSessionFromRequest(request);
  if (!session || session.tenant !== slug || session.role !== "school-admin") {
    return NextResponse.json({ error: "School admin login required" }, { status: 401 });
  }
  const tenant = await resolveTenant(slug);
  if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  if (tenant.status === "suspended") return schoolSuspendedResponse();
  if (
    !(await seniorsUserStillExists(tenant.id, session.userId, "school-admin", session.tv, {
      by: session.impersonatedBy,
      tv: session.impersonatedTv,
    }))
  ) {
    return accountRemoved();
  }
  return { session, tenantId: tenant.id };
}

export async function requireParentApi(
  request: NextRequest,
  slug: string,
): Promise<{ session: AuthSession; tenantId: string } | NextResponse> {
  const dbErr = await requireDb();
  if (dbErr) return dbErr;
  const session = await getParentSessionFromRequest(request);
  if (!session || session.tenant !== slug || session.role !== "parent") {
    return NextResponse.json({ error: "Parent login required" }, { status: 401 });
  }
  const tenant = await resolveTenant(slug);
  if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  if (tenant.status === "suspended") return schoolSuspendedResponse();
  if (!(await seniorsUserStillExists(tenant.id, session.userId, "parent", session.tv))) {
    return accountRemoved();
  }
  return { session, tenantId: tenant.id };
}

/** Resolve whichever Seniors portal session matches this tenant. */
export async function requireSeniorsPortalApi(
  request: NextRequest,
  slug: string,
  preferredRole?: string | null,
): Promise<{ session: AuthSession; tenantId: string } | NextResponse> {
  const order =
    preferredRole === "teacher"
      ? (["teacher", "student", "parent", "school-admin"] as const)
      : preferredRole === "parent"
        ? (["parent", "student", "teacher", "school-admin"] as const)
        : preferredRole === "school-admin"
          ? (["school-admin", "student", "teacher", "parent"] as const)
          : preferredRole === "student"
            ? (["student", "teacher", "parent", "school-admin"] as const)
            : (["student", "teacher", "parent", "school-admin"] as const);

  for (const role of order) {
    const auth =
      role === "student"
        ? await requireStudentApi(request, slug)
        : role === "teacher"
          ? await requireTeacherApi(request, slug)
          : role === "parent"
            ? await requireParentApi(request, slug)
            : await requireSchoolAdminApi(request, slug);
    if (!isApiError(auth)) return auth;
  }
  return NextResponse.json({ error: "Login required" }, { status: 401 });
}

export function isApiError(
  value: { session: AuthSession; tenantId: string } | NextResponse,
): value is NextResponse {
  return value instanceof NextResponse;
}

/**
 * Teachers may only author topics in subjects they are assigned to (permission
 * matrix: "Edit Topic Notes & Practice -> ASSIGNED"). Teachers without any
 * assignment keep school-wide access (legacy behaviour for small schools).
 * Returns an error response, or null when allowed.
 */
export async function assertTeacherCanEditTopic(
  tenantId: string,
  teacherId: string,
  topic: { topicId?: string; contentId?: string },
): Promise<NextResponse | null> {
  const prisma = getPrismaClient();
  let subjectId: string | null = null;
  if (topic.topicId) {
    const row = await prisma.seniorsTopic.findFirst({
      where: { id: topic.topicId, tenantId },
      select: { chapter: { select: { subjectId: true } } },
    });
    if (!row) return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    subjectId = row.chapter.subjectId;
  } else if (topic.contentId) {
    const row = await prisma.seniorsTopicContent.findFirst({
      where: { id: topic.contentId, tenantId },
      select: { topic: { select: { chapter: { select: { subjectId: true } } } } },
    });
    if (!row) return NextResponse.json({ error: "Content not found" }, { status: 404 });
    subjectId = row.topic.chapter.subjectId;
  } else {
    return null;
  }
  const assignments = await prisma.seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId },
    select: { subjectId: true },
  });
  if (assignments.length === 0) return NextResponse.json({ error: "No subjects assigned to this teacher." }, { status: 403 });
  if (assignments.some((a) => a.subjectId === subjectId)) return null;
  return NextResponse.json(
    { error: "You can only edit topics in subjects assigned to you." },
    { status: 403 },
  );
}

export type TeacherAssignmentScope = {
  hasAssignments: boolean;
  subjectIds: string[];
  classIds: string[];
  subjectNames: string[];
};

export async function getFreshTeacherAssignmentScope(
  tenantId: string,
  teacherId: string,
): Promise<TeacherAssignmentScope> {
  const prisma = getPrismaClient();
  const rows = await prisma.seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId },
    select: {
      subjectId: true,
      classId: true,
      subject: { select: { name: true } },
    },
  });
  return {
    hasAssignments: rows.length > 0,
    subjectIds: [...new Set(rows.map((r) => r.subjectId).filter(Boolean))],
    classIds: [...new Set(rows.map((r) => r.classId).filter(Boolean))],
    subjectNames: [
      ...new Set(
        rows
          .map((r) => r.subject?.name?.trim().toLowerCase())
          .filter((name): name is string => Boolean(name)),
      ),
    ],
  };
}

export async function assertTeacherCanEditQuiz(
  tenantId: string,
  teacherId: string,
  quizId: string,
): Promise<NextResponse | null> {
  const prisma = getPrismaClient();
  const quiz = await prisma.seniorsQuiz.findFirst({
    where: { id: quizId, tenantId },
    select: { topicId: true },
  });
  if (!quiz) return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  return assertTeacherCanEditTopic(tenantId, teacherId, { topicId: quiz.topicId });
}
