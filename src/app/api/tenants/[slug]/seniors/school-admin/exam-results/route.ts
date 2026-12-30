import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const examId = request.nextUrl.searchParams.get("examId")?.trim() || "";

  const exams = await prisma.seniorsExam.findMany({
    where: { tenantId: auth.tenantId },
    select: {
      id: true,
      title: true,
      subjectName: true,
      examAt: true,
      targetClassId: true,
      className: true,
      totalMarks: true,
      status: true,
      examResults: {
        select: { status: true, subject: true },
      },
    },
    orderBy: { examAt: "desc" },
    take: 50,
  });

  const summary = exams.map((e) => {
    const draftCount = e.examResults.filter((r) => r.status === "draft").length;
    const publishedCount = e.examResults.filter((r) => r.status === "published").length;
    const subjects = [...new Set(e.examResults.map((r) => r.subject))].sort();
    return {
      id: e.id,
      title: e.title,
      subjectName: e.subjectName,
      examAt: e.examAt.toISOString(),
      targetClassId: e.targetClassId,
      className: e.className,
      totalMarks: e.totalMarks,
      examStatus: e.status,
      totalEntries: e.examResults.length,
      draftCount,
      publishedCount,
      subjects,
    };
  });

  if (!examId) {
    return NextResponse.json({ exams: summary, rows: [] });
  }

  const rows = await prisma.seniorsExamResult.findMany({
    where: { tenantId: auth.tenantId, examId },
    orderBy: [{ subject: "asc" }, { studentId: "asc" }],
  });
  const studentIds = [...new Set(rows.map((r) => r.studentId))];
  const users = studentIds.length
    ? await prisma.platformUser.findMany({
        where: { tenantId: auth.tenantId, id: { in: studentIds } },
        select: { id: true, fullName: true },
      })
    : [];
  const nameMap = new Map(users.map((u) => [u.id, u.fullName]));

  return NextResponse.json({
    exams: summary,
    rows: rows.map((r) => ({
      id: r.id,
      examId: r.examId,
      studentId: r.studentId,
      studentName: nameMap.get(r.studentId) ?? "Student",
      subject: r.subject,
      marksObtained: r.marksObtained,
      maxMarks: r.maxMarks,
      grade: r.grade,
      remarks: r.remarks,
      enteredByName: r.enteredByName,
      status: r.status,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      version: r.version,
    })),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const body = await readSeniorsJsonObject(request);
  const examId = typeof body?.examId === "string" ? body.examId.trim() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const action =
    body?.action === "publish"
      ? "publish"
      : body?.action === "unpublish"
        ? "unpublish"
        : "";

  if (!examId || !action) {
    return NextResponse.json(
      { error: "examId and action ('publish' | 'unpublish') are required" },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  const exam = await prisma.seniorsExam.findFirst({
    where: { id: examId, tenantId: auth.tenantId },
    select: { id: true },
  });
  if (!exam) {
    return NextResponse.json({ error: "Exam not found" }, { status: 404 });
  }

  const now = new Date();
  const nextStatus = action === "publish" ? "published" : "draft";

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.seniorsExamResult.updateMany({
      where: {
        tenantId: auth.tenantId,
        examId: exam.id,
        ...(subject ? { subject } : {}),
      },
      data: {
        status: nextStatus,
        publishedAt: action === "publish" ? now : null,
        publishedBy: action === "publish" ? auth.session.userId : null,
        version: { increment: 1 },
      },
    });
    await tx.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: action === "publish" ? "exam_results.admin_publish" : "exam_results.admin_unpublish",
        userId: auth.session.userId,
        role: "school-admin",
        metadata: {
          examId: exam.id,
          subject: subject || null,
          updatedCount: res.count,
        },
      },
    });
    return res.count;
  });

  revalidateSeniorsDashboards(auth.tenantId);
  return NextResponse.json({ ok: true, status: nextStatus, updatedCount: updated });
}
