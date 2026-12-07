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
import type { Prisma } from "@prisma/client";
import { teacherTopicWhere, type TeacherSubjectPair } from "@/infrastructure/seniors/teacher-subject-scope";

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

/** Deny teaching access unless the current subject and class pair is assigned. */
export async function assertTeacherCanEditTopic(
  tenantId: string, teacherId: string, topic: { topicId?: string; contentId?: string },
): Promise<NextResponse | null> {
  const prisma = getPrismaClient();
  const scope = await getFreshTeacherAssignmentScope(tenantId, teacherId);
  const allowed = teacherTopicWhere(tenantId, scope.pairs);
  const row = topic.topicId ? await prisma.seniorsTopic.findFirst({
    where: { ...allowed, id: topic.topicId }, select: { id: true },
  }) : topic.contentId ? await prisma.seniorsTopicContent.findFirst({
    where: { tenantId, id: topic.contentId, topic: allowed }, select: { id: true },
  }) : null;
  return row ? null : NextResponse.json({ error: "Topic or content is not in your assigned classes and subjects." }, { status: 403 });
}

export type TeacherAssignmentScope = {
  hasAssignments: boolean; subjectIds: string[]; classIds: string[]; subjectNames: string[];
  pairs: TeacherSubjectPair[];
};

export async function getFreshTeacherAssignmentScope(tenantId: string, teacherId: string, prisma: Prisma.TransactionClient = getPrismaClient()): Promise<TeacherAssignmentScope> {
  const rows = await prisma.seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId, class: { tenantId }, subject: { tenantId, class: { tenantId } } },
    select: { classId: true, subjectId: true, subject: { select: { classId: true, name: true } } },
  });
  const pairs = rows.filter((row) => row.classId === row.subject.classId)
    .map((row) => ({ classId: row.classId, subjectId: row.subjectId, subjectName: row.subject.name.trim() }));
  return {
    hasAssignments: pairs.length > 0, pairs,
    subjectIds: [...new Set(pairs.map((pair) => pair.subjectId))],
    classIds: [...new Set(pairs.map((pair) => pair.classId))],
    subjectNames: [...new Set(pairs.map((pair) => pair.subjectName.toLowerCase()).filter(Boolean))],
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
