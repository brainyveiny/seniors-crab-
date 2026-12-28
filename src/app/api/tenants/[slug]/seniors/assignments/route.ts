import { readSeniorsJsonObject, isSeniorsStringList } from "@/infrastructure/seniors/seniors-request";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getFreshTeacherAssignmentScope,
  isApiError,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import {
  createAssignment,
  gradeSubmission,
  InvalidAssignmentGradeError,
  AssignmentGradeConflictError,
} from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

import { resolveTeacherHomeworkPair, teacherHomeworkWhere, teacherTopicWhere } from "@/infrastructure/seniors/teacher-subject-scope";

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
  if (!scope.hasAssignments) return NextResponse.json({ assignments: [] }, PRIVATE);
  const [assignments, roster] = await Promise.all([
    prisma.seniorsAssignment.findMany({
      where: teacherHomeworkWhere(auth.tenantId, scope.pairs),
      orderBy: { dueAt: "asc" },
      include: { submissions: { where: { tenantId: auth.tenantId, status: { in: ["submitted", "graded"] } } }, topicLinks: true },
    }),
    prisma.seniorsStudentProfile.findMany({
      where: { tenantId: auth.tenantId, classId: { in: scope.classIds },
        class: { tenantId: auth.tenantId }, student: { tenantId: auth.tenantId, userType: "student" } },
      select: { classId: true, studentId: true },
    }),
  ]);
  const classByStudent = new Map(roster.map((item) => [item.studentId, item.classId]));

  return NextResponse.json({
    assignments: assignments.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      subjectName: a.subjectName,
      chapterName: a.chapterName,
      dueAt: a.dueAt,
      questionCount: a.questionCount,
      maxMarks: a.maxMarks,
      attachmentUrls: a.attachmentUrls,
      createdByName: a.createdByName,
      topicIds: a.topicLinks.map((l) => l.topicId),
      submissions: a.submissions.filter((s) => classByStudent.get(s.studentId) === a.targetClassId).map((s) => ({
        id: s.id,
        studentId: s.studentId,
        status: s.status,
        answerText: s.answerText,
        attachmentUrls: s.attachmentUrls,
        score: s.score,
        corrections: s.corrections,
        feedback: s.feedback,
        submittedAt: s.submittedAt,
        updatedAt: s.updatedAt,
      })),
    })),
  }, PRIVATE);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const payload = await readSeniorsJsonObject(request);
    if (!payload ||
        ["title","description","subjectName","chapterName","dueAt","targetClassId","submissionId","feedback","expectedUpdatedAt"].some(
          (key) => payload[key] != null && typeof payload[key] !== "string",
        ) ||
        (payload.action !== undefined && payload.action !== "create" && payload.action !== "grade") ||
        (payload.score !== undefined && (typeof payload.score !== "number" || !Number.isFinite(payload.score) || payload.score < 0 || payload.score > 10000)) ||
        (payload.maxMarks !== undefined && (typeof payload.maxMarks !== "number" || !Number.isInteger(payload.maxMarks) || payload.maxMarks < 1 || payload.maxMarks > 10000)) ||
        (payload.expectedUpdatedAt !== undefined && (typeof payload.expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(payload.expectedUpdatedAt)))) ||
        (payload.questionCount !== undefined && (typeof payload.questionCount !== "number" || !Number.isInteger(payload.questionCount) || payload.questionCount < 0)) ||
        (payload.corrections !== undefined && !Array.isArray(payload.corrections)) ||
        (payload.topicIds !== undefined && !isSeniorsStringList(payload.topicIds)) ||
        (payload.attachmentUrls !== undefined && !isSeniorsStringList(payload.attachmentUrls))) {
      return NextResponse.json({ error: "Invalid assignment request." }, { status: 400 });
    }
    const body = payload as {
      action?: "create" | "grade";
      title?: string;
      description?: string;
      subjectName?: string;
      chapterName?: string;
      dueAt?: string;
      questionCount?: number;
      maxMarks?: number;
      topicIds?: string[];
      targetClassId?: string | null;
      attachmentUrls?: string[];
      submissionId?: string;
      score?: number;
      corrections?: unknown;
      expectedUpdatedAt?: string;
      feedback?: string;
    };

    if (body.action === "grade" && (!body.submissionId || body.score === undefined)) {
      return NextResponse.json({ error: "submissionId and score are required" }, { status: 400 });
    }
    if (body.action !== "grade" && (!body.title?.trim() || !body.dueAt || !Number.isFinite(Date.parse(body.dueAt)))) {
      return NextResponse.json({ error: "title and dueAt are required" }, { status: 400 });
    }
    const result = await getPrismaClient().$transaction(async (tx) => {
      const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId, tx);
      if (!scope.hasAssignments) return { kind: "scope-denied" } as const;

      if (body.action === "grade") {
        const sub = await tx.seniorsAssignmentSubmission.findFirst({
          where: { id: body.submissionId, tenantId: auth.tenantId, status: { in: ["submitted", "graded"] },
            assignment: teacherHomeworkWhere(auth.tenantId, scope.pairs) },
          select: { id: true, studentId: true, assignment: { select: { targetClassId: true } } },
        });
        if (!sub?.assignment.targetClassId) return { kind: "missing-submission" } as const;
        const roster = await tx.seniorsStudentProfile.findFirst({
          where: { tenantId: auth.tenantId, classId: sub.assignment.targetClassId, studentId: sub.studentId,
            class: { tenantId: auth.tenantId }, student: { tenantId: auth.tenantId, userType: "student" } },
          select: { id: true },
        });
        if (!roster) return { kind: "missing-submission" } as const;
        const submission = await gradeSubmission(auth.tenantId, sub.id, {
          score: Number(body.score), feedback: body.feedback, gradedByName: auth.session.fullName,
          gradedById: auth.session.userId, expectedUpdatedAt: body.expectedUpdatedAt, corrections: body.corrections, tenantSlug: slug,
        }, tx);
        return { kind: "graded", submission } as const;
      }

      const topicIds = [...new Set((body.topicIds ?? []).map((item) => item.trim()).filter(Boolean))];
      const topics = topicIds.length > 0 ? await tx.seniorsTopic.findMany({
        where: { ...teacherTopicWhere(auth.tenantId, scope.pairs), id: { in: topicIds } },
        select: { chapter: { select: { subjectId: true } } },
      }) : [];
      if (topics.length !== topicIds.length) return { kind: "scope-denied" } as const;
      const pair = resolveTeacherHomeworkPair(scope.pairs, {
        classId: body.targetClassId, subjectName: body.subjectName, topicSubjectIds: topics.map((topic) => topic.chapter.subjectId),
      });
      if (!pair) return { kind: "scope-denied" } as const;
      const assignment = await createAssignment(auth.tenantId, {
        title: body.title!, description: body.description, subjectName: pair.subjectName, chapterName: body.chapterName,
        dueAt: body.dueAt!, questionCount: body.questionCount, maxMarks: body.maxMarks, topicIds, targetClassId: pair.classId,
        attachmentUrls: body.attachmentUrls, createdById: auth.session.userId, createdByName: auth.session.fullName,
      }, tx);
      return { kind: "created", assignment } as const;
    }, { isolationLevel: "Serializable" });
    if (result.kind === "scope-denied") return NextResponse.json({ error: "Choose a class and subject assigned to you." }, { status: 403 });
    if (result.kind === "missing-submission") return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    revalidateSeniorsDashboards(auth.tenantId);
    if (result.kind === "graded") return NextResponse.json({ ok: true, submission: result.submission }, PRIVATE);
    const { assignment } = result;

    void trackSeniorsEvent(auth.tenantId, "assignment_create", auth.session.userId, "teacher", {
      assignmentId: assignment.id,
    }).catch(() => {});

    return NextResponse.json({ ok: true, assignment }, { ...PRIVATE, status: 201 });
  } catch (error) {
    if (error instanceof InvalidAssignmentGradeError) return NextResponse.json({ error: error.message }, { ...PRIVATE, status: 400 });
    if (error instanceof AssignmentGradeConflictError || (error as { code?: string })?.code === "P2034") return NextResponse.json({ error: "This assignment or grade changed. Refresh and try again." }, { ...PRIVATE, status: 409 });
    return NextResponse.json({ error: "Failed to save assignment" }, { ...PRIVATE, status: 500 });
  }
}
