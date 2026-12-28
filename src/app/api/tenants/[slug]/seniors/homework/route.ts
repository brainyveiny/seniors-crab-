import { readSeniorsJsonObject, isSeniorsStringList } from "@/infrastructure/seniors/seniors-request";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireStudentApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { InvalidAssignmentSubmissionError, submitAssignment } from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { homeworkStatus } from "@/application/seniors/continue-learning";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const studentAuth = await requireStudentApi(request, slug);
  if (!isApiError(studentAuth)) {
    const prisma = getPrismaClient();
    const profile = await prisma.seniorsStudentProfile.findFirst({
      where: { tenantId: studentAuth.tenantId, studentId: studentAuth.session.userId },
      select: { classId: true },
    });
    const classScopeWhere = {
      OR: [
        { targetClassId: null },
        ...(profile?.classId ? [{ targetClassId: profile.classId }] : []),
      ],
    };
    const assignmentId = request.nextUrl.searchParams.get("id");
    if (assignmentId) {
      const assignment = await prisma.seniorsAssignment.findFirst({
        where: { id: assignmentId, tenantId: studentAuth.tenantId, ...classScopeWhere },
        include: {
          submissions: { where: { tenantId: studentAuth.tenantId, studentId: studentAuth.session.userId } },
        },
      });
      if (!assignment) {
        return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
      }
      const sub = assignment.submissions[0];
      return NextResponse.json({
        assignment: {
          id: assignment.id,
          title: assignment.title,
          description: assignment.description,
          subjectName: assignment.subjectName,
          chapterName: assignment.chapterName,
          dueAt: assignment.dueAt,
          questionCount: assignment.questionCount,
          maxMarks: assignment.maxMarks,
          attachmentUrls: assignment.attachmentUrls,
          status: homeworkStatus(assignment.dueAt),
          submissionStatus: (sub?.status as "pending" | "submitted" | "graded") ?? "pending",
          answerText: sub?.answerText ?? "",
          submissionAttachmentUrls: sub?.attachmentUrls ?? [],
          score: sub?.score ?? null,
          corrections: sub?.status === "graded" ? sub.corrections : [],
          feedback: sub?.feedback ?? "",
        },
      }, PRIVATE);
    }

    const assignments = await prisma.seniorsAssignment.findMany({
      where: {
        tenantId: studentAuth.tenantId, ...classScopeWhere,
        academicYear: { tenantId: studentAuth.tenantId, isActive: true, isArchived: false },
      },
      include: { submissions: { where: { tenantId: studentAuth.tenantId, studentId: studentAuth.session.userId } } },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    });
    return NextResponse.json({
      assignments: assignments.map((a) => {
        const sub = a.submissions[0];
        return {
          id: a.id,
          title: a.title,
          subjectName: a.subjectName,
          chapterName: a.chapterName,
          dueAt: a.dueAt,
          questionCount: a.questionCount,
          maxMarks: a.maxMarks,
          score: sub?.score ?? null,
          feedback: sub?.feedback ?? "",
          status: homeworkStatus(a.dueAt),
          submissionStatus: (sub?.status as "pending" | "submitted" | "graded") ?? "pending",
        };
      }),
    }, PRIVATE);
  }

  const teacherAuth = await requireTeacherApi(request, slug);
  if (isApiError(teacherAuth)) return teacherAuth;
  return NextResponse.json({ error: "Use /assignments for teacher list" }, { status: 400 });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const payload = await readSeniorsJsonObject(request);
    if (!payload ||
        (payload.assignmentId !== undefined && typeof payload.assignmentId !== "string") ||
        (payload.answerText !== undefined && typeof payload.answerText !== "string") ||
        (payload.expectedUpdatedAt != null && typeof payload.expectedUpdatedAt !== "string") ||
        (payload.attachmentUrls !== undefined && !isSeniorsStringList(payload.attachmentUrls))) {
      return NextResponse.json({ error: "Invalid homework request." }, { status: 400 });
    }
    const body = payload as {
      assignmentId?: string;
      answerText?: string;
      attachmentUrls?: string[];
      expectedUpdatedAt?: string;
    };
    if (!body.assignmentId) {
      return NextResponse.json({ error: "assignmentId is required" }, { status: 400 });
    }
    const answerText = body.answerText?.trim() ?? "";
    const attachmentUrls = body.attachmentUrls ?? [];
    if (!answerText && attachmentUrls.length === 0) {
      return NextResponse.json(
        { error: "Add your work text or upload at least one file" },
        { status: 400 },
      );
    }

    const submission = await submitAssignment(
      auth.tenantId,
      body.assignmentId,
      auth.session.userId,
      answerText,
      attachmentUrls,
      body.expectedUpdatedAt,
    );

    void trackSeniorsEvent(auth.tenantId, "homework_submit", auth.session.userId, "student", {
      assignmentId: body.assignmentId,
    }).catch(() => {});

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, submission });
  } catch (error) {
    if (error instanceof InvalidAssignmentSubmissionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const errCode = (error as { code?: string })?.code;
    const message = error instanceof Error ? error.message : "Failed to submit homework";
    if (errCode === "ALREADY_SUBMITTED") {
      return NextResponse.json({ error: message, code: "ALREADY_SUBMITTED" }, { status: 403 });
    }
    if (errCode === "DRAFT_CONFLICT") {
      const serverDraft = (error as { serverDraft?: unknown })?.serverDraft;
      return NextResponse.json(
        { error: message, code: "DRAFT_CONFLICT", serverDraft },
        { status: 409 },
      );
    }
    console.error("[homework POST] submission failed", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Could not submit homework. Please try again." }, { status: 500 });
  }
}
