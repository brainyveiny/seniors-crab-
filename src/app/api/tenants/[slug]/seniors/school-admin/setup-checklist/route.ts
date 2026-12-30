import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { buildSchoolSetupChecklist } from "@/domain/seniors/school-setup-checklist";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";

type RouteContext = { params: Promise<{ slug: string }> };

/**
 * Resumable School Admin onboarding checklist computed directly from live
 * PostgreSQL row counts — zero duplicate state, recovers interrupted setup
 * across reloads, logouts, and devices.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const tenantId = auth.tenantId;

  const [
    activeAcademicYears,
    classes,
    subjects,
    teacherAssignments,
    students,
    linkedRows,
    parents,
    timetableSlots,
    exams,
    draftResults,
    publishedResults,
    consentRows,
  ] = await Promise.all([
    prisma.seniorsAcademicYear.count({ where: { tenantId, isActive: true } }),
    prisma.seniorsClass.count({ where: { tenantId } }),
    prisma.seniorsSubject.count({ where: { tenantId } }),
    prisma.seniorsTeacherAssignment.count({ where: { tenantId } }),
    prisma.seniorsStudentProfile.count({ where: { tenantId } }),
    prisma.seniorsParentChild.findMany({
      where: { tenantId },
      select: { studentId: true },
      distinct: ["studentId"],
    }),
    prisma.platformUser.count({ where: { tenantId, userType: "parent" } }),
    prisma.seniorsTimetableSlot.count({ where: { tenantId } }),
    prisma.seniorsExam.count({ where: { tenantId } }),
    prisma.seniorsExamResult.count({ where: { tenantId, status: "draft" } }),
    prisma.seniorsExamResult.count({ where: { tenantId, status: "published" } }),
    prisma.seniorsGuardianConsent.findMany({
      where: { tenantId, feature: "core_academic", status: "granted" },
      select: { studentId: true },
      distinct: ["studentId"],
    }),
  ]);

  const checklist = buildSchoolSetupChecklist({
    activeAcademicYears,
    classes,
    subjects,
    teacherAssignments,
    students,
    linkedStudents: linkedRows.length,
    parents,
    timetableSlots,
    exams,
    draftResults,
    publishedResults,
    studentsWithCoreConsent: consentRows.length,
  });

  return NextResponse.json(checklist, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
