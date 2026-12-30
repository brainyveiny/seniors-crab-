import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { summarizeExamClass, validateExamResultEntry } from "@/domain/seniors/exam-results";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { getTeacherScope } from "@/infrastructure/seniors/seniors-repository";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

function teacherAssignedToPair(
  scope: Awaited<ReturnType<typeof getTeacherScope>>,
  classId: string | null,
  subject: string,
): boolean {
  if (!classId || !subject.trim()) return false;
  if (scope.assignments.length === 0) return false;
  const targetSub = subject.trim().toLowerCase();
  return scope.assignments.some(
    (a) =>
      a.classId === classId &&
      a.subjectName.trim().toLowerCase() === targetSub,
  );
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const examId = request.nextUrl.searchParams.get("examId")?.trim() || "";
  const subjectParam = request.nextUrl.searchParams.get("subject")?.trim() || "";

  const prisma = getPrismaClient();
  const scope = await getTeacherScope(auth.tenantId, auth.session.userId);
  if (scope.classIds.length === 0) {
    if (examId) {
      return NextResponse.json(
        { error: "You are not assigned to any class or subject" },
        { status: 403 },
      );
    }
    return NextResponse.json({ exams: [], assignments: [], students: [], results: [] });
  }

  const exams = await prisma.seniorsExam.findMany({
    where: {
      tenantId: auth.tenantId,
      targetClassId: { in: scope.classIds },
    },
    select: {
      id: true,
      title: true,
      subjectName: true,
      examAt: true,
      targetClassId: true,
      className: true,
      totalMarks: true,
      passingMarks: true,
      status: true,
    },
    orderBy: { examAt: "desc" },
    take: 50,
  });

  if (!examId) {
    return NextResponse.json({
      exams,
      assignments: scope.assignments.map((a) => ({
        classId: a.classId,
        className: a.className,
        subjectName: a.subjectName,
      })),
      students: [],
      results: [],
    });
  }

  const exam = exams.find((e) => e.id === examId);
  if (!exam || !exam.targetClassId) {
    return NextResponse.json(
      { error: "Exam not found or outside your assigned classes" },
      { status: 403 },
    );
  }

  const subject = subjectParam || exam.subjectName.trim();
  if (!teacherAssignedToPair(scope, exam.targetClassId, subject)) {
    return NextResponse.json(
      { error: "You are not assigned to this class and subject" },
      { status: 403 },
    );
  }

  const [profiles, results] = await Promise.all([
    prisma.seniorsStudentProfile.findMany({
      where: { tenantId: auth.tenantId, classId: exam.targetClassId },
      select: { studentId: true, rollNumber: true },
      orderBy: [{ rollNumber: "asc" }],
    }),
    prisma.seniorsExamResult.findMany({
      where: {
        tenantId: auth.tenantId,
        examId: exam.id,
        subject,
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const studentIds = profiles.map((p) => p.studentId);
  const studentUsers = studentIds.length
    ? await prisma.platformUser.findMany({
        where: { tenantId: auth.tenantId, id: { in: studentIds } },
        select: { id: true, fullName: true },
      })
    : [];
  const nameMap = new Map(studentUsers.map((u) => [u.id, u.fullName]));

  return NextResponse.json({
    exams,
    exam,
    subject,
    assignments: scope.assignments.map((a) => ({
      classId: a.classId,
      className: a.className,
      subjectName: a.subjectName,
    })),
    students: profiles.map((p) => ({
      id: p.studentId,
      fullName: nameMap.get(p.studentId) ?? "Student",
      rollNumber: p.rollNumber || "",
    })),
    classSummary: summarizeExamClass(results),
    results: results.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      subject: r.subject,
      marksObtained: r.marksObtained,
      maxMarks: r.maxMarks,
      isAbsent: r.isAbsent,
      grade: r.isAbsent ? "AB" : r.grade,
      remarks: r.remarks,
      status: r.status,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      version: r.version,
      updatedAt: r.updatedAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const body = await readSeniorsJsonObject(request);
  const examId = typeof body?.examId === "string" ? body.examId.trim() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const mode = body?.mode === "publish" ? "publish" : "draft";
  const rawEntries = body?.entries;

  if (!examId || !subject || !Array.isArray(rawEntries) || rawEntries.length === 0 || rawEntries.length > 300) {
    return NextResponse.json(
      { error: "examId, subject, and 1..300 entries are required" },
      { status: 400 },
    );
  }

  const parsedEntries: Array<
    Extract<ReturnType<typeof validateExamResultEntry>, { ok: true }>
  > = [];
  const seenStudents = new Set<string>();
  for (const item of rawEntries) {
    const check = validateExamResultEntry(item);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    if (seenStudents.has(check.studentId)) {
      return NextResponse.json(
        { error: `Duplicate entry for student ${check.studentId}` },
        { status: 400 },
      );
    }
    seenStudents.add(check.studentId);
    parsedEntries.push(check);
  }

  const prisma = getPrismaClient();
  const scope = await getTeacherScope(auth.tenantId, auth.session.userId);
  const exam = await prisma.seniorsExam.findFirst({
    where: { id: examId, tenantId: auth.tenantId },
    select: { id: true, targetClassId: true, title: true },
  });
  if (!exam || !exam.targetClassId) {
    return NextResponse.json({ error: "Exam not found" }, { status: 404 });
  }
  if (!teacherAssignedToPair(scope, exam.targetClassId, subject)) {
    return NextResponse.json(
      { error: "You are not assigned to enter marks for this class and subject" },
      { status: 403 },
    );
  }

  // Verify every student belongs to this exam's class and tenant.
  const validProfiles = await prisma.seniorsStudentProfile.findMany({
    where: {
      tenantId: auth.tenantId,
      classId: exam.targetClassId,
      studentId: { in: parsedEntries.map((e) => e.studentId) },
    },
    select: { studentId: true },
  });
  const validIds = new Set(validProfiles.map((p) => p.studentId));
  for (const entry of parsedEntries) {
    if (!validIds.has(entry.studentId)) {
      return NextResponse.json(
        { error: "One or more students are not enrolled in this class" },
        { status: 403 },
      );
    }
  }

  const now = new Date();
  const targetStatus = mode === "publish" ? "published" : "draft";

  try {
    const saved = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const entry of parsedEntries) {
        const existing = await tx.seniorsExamResult.findUnique({
          where: {
            examId_studentId_subject: {
              examId: exam.id,
              studentId: entry.studentId,
              subject,
            },
          },
          select: { id: true, version: true },
        });

        if (existing) {
          if (entry.expectedVersion !== undefined && existing.version !== entry.expectedVersion) {
            throw new Error("CONFLICT");
          }
          const updated = await tx.seniorsExamResult.updateMany({
            where: {
              id: existing.id,
              tenantId: auth.tenantId,
              version: existing.version,
            },
            data: {
              marksObtained: entry.marksObtained,
              maxMarks: entry.maxMarks,
              isAbsent: entry.isAbsent,
              grade: entry.grade,
              remarks: entry.remarks,
              enteredBy: auth.session.userId,
              enteredByName: auth.session.fullName || "",
              status: targetStatus,
              publishedAt: targetStatus === "published" ? now : null,
              publishedBy: targetStatus === "published" ? auth.session.userId : null,
              version: { increment: 1 },
            },
          });
          if (updated.count !== 1) throw new Error("CONFLICT");
          results.push({ studentId: entry.studentId, version: existing.version + 1, status: targetStatus });
        } else {
          if (entry.expectedVersion !== undefined) {
            throw new Error("CONFLICT");
          }
          const created = await tx.seniorsExamResult.create({
            data: {
              tenantId: auth.tenantId,
              examId: exam.id,
              studentId: entry.studentId,
              subject,
              marksObtained: entry.marksObtained,
              maxMarks: entry.maxMarks,
              isAbsent: entry.isAbsent,
              grade: entry.grade,
              remarks: entry.remarks,
              enteredBy: auth.session.userId,
              enteredByName: auth.session.fullName || "",
              status: targetStatus,
              publishedAt: targetStatus === "published" ? now : null,
              publishedBy: targetStatus === "published" ? auth.session.userId : null,
              version: 1,
            },
            select: { studentId: true, version: true, status: true },
          });
          results.push(created);
        }
      }

      await tx.seniorsAnalyticsEvent.create({
        data: {
          tenantId: auth.tenantId,
          eventType: targetStatus === "published" ? "exam_results.publish" : "exam_results.save",
          userId: auth.session.userId,
          role: "teacher",
          metadata: {
            examId: exam.id,
            subject,
            count: parsedEntries.length,
            mode: targetStatus,
          },
        },
      });
      return results;
    });

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({
      ok: true,
      savedCount: saved.length,
      status: targetStatus,
      results: saved,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "CONFLICT") {
      return NextResponse.json(
        { error: "Marks were updated by someone else. Reload and try again." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Failed to save exam marks" }, { status: 500 });
  }
}
