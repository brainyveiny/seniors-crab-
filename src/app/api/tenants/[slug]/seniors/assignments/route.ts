import { readSeniorsJsonObject, isSeniorsStringList } from "@/infrastructure/seniors/seniors-request";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditTopic,
  getFreshTeacherAssignmentScope,
  isApiError,
  requireTeacherApi,
  type TeacherAssignmentScope,
} from "@/infrastructure/seniors/seniors-api-auth";
import {
  createAssignment,
  gradeSubmission,
} from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

function assignmentMatchesTeacherScope(
  scope: TeacherAssignmentScope,
  teacherId: string,
  assignment: {
    createdById: string | null;
    targetClassId: string | null;
    subjectName: string;
    topicLinks: Array<{ topic: { chapter: { subjectId: string } } }>;
  },
): boolean {
  if (!scope.hasAssignments) return true;
  if (assignment.createdById && assignment.createdById === teacherId) return true;

  const classAllowed =
    !assignment.targetClassId ||
    scope.classIds.length === 0 ||
    scope.classIds.includes(assignment.targetClassId);
  if (!classAllowed) return false;

  const linkedSubjectIds = assignment.topicLinks.map((l) => l.topic.chapter.subjectId);
  if (linkedSubjectIds.length > 0) {
    return linkedSubjectIds.some((sid) => scope.subjectIds.includes(sid));
  }
  const subj = assignment.subjectName.trim().toLowerCase();
  if (subj && scope.subjectNames.length > 0) {
    return scope.subjectNames.includes(subj);
  }
  return Boolean(assignment.targetClassId && scope.classIds.includes(assignment.targetClassId));
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const [assignments, scope] = await Promise.all([
    prisma.seniorsAssignment.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { dueAt: "asc" },
      include: {
        submissions: true,
        topicLinks: {
          include: {
            topic: { include: { chapter: { select: { subjectId: true } } } },
          },
        },
      },
    }),
    getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId),
  ]);

  const scoped = assignments.filter((a) =>
    assignmentMatchesTeacherScope(scope, auth.session.userId, a),
  );

  return NextResponse.json({
    assignments: scoped.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      subjectName: a.subjectName,
      chapterName: a.chapterName,
      dueAt: a.dueAt,
      questionCount: a.questionCount,
      attachmentUrls: a.attachmentUrls,
      createdByName: a.createdByName,
      topicIds: a.topicLinks.map((l) => l.topicId),
      submissions: a.submissions.map((s) => ({
        id: s.id,
        studentId: s.studentId,
        status: s.status,
        answerText: s.answerText,
        attachmentUrls: s.attachmentUrls,
        score: s.score,
        feedback: s.feedback,
        submittedAt: s.submittedAt,
      })),
    })),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const payload = await readSeniorsJsonObject(request);
    if (!payload ||
        ["title","description","subjectName","chapterName","dueAt","targetClassId","submissionId","feedback"].some(
          (key) => payload[key] != null && typeof payload[key] !== "string",
        ) ||
        (payload.action !== undefined && payload.action !== "create" && payload.action !== "grade") ||
        (payload.score !== undefined && (typeof payload.score !== "number" || !Number.isFinite(payload.score) || payload.score < 0)) ||
        (payload.questionCount !== undefined && (typeof payload.questionCount !== "number" || !Number.isInteger(payload.questionCount) || payload.questionCount < 0)) ||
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
      topicIds?: string[];
      targetClassId?: string | null;
      attachmentUrls?: string[];
      submissionId?: string;
      score?: number;
      feedback?: string;
    };

    const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
    const prisma = getPrismaClient();

    if (body.action === "grade") {
      if (!body.submissionId || body.score === undefined) {
        return NextResponse.json(
          { error: "submissionId and score are required" },
          { status: 400 },
        );
      }
      const sub = await prisma.seniorsAssignmentSubmission.findFirst({
        where: { id: body.submissionId, tenantId: auth.tenantId },
        include: {
          assignment: {
            include: {
              topicLinks: {
                include: { topic: { select: { chapter: { select: { subjectId: true } } } } },
              },
            },
          },
        },
      });
      if (!sub) {
        return NextResponse.json({ error: "Submission not found" }, { status: 404 });
      }
      if (!assignmentMatchesTeacherScope(scope, auth.session.userId, sub.assignment)) {
        return NextResponse.json(
          { error: "You can only grade submissions for your assigned classes or subjects." },
          { status: 403 },
        );
      }

      const submission = await gradeSubmission(auth.tenantId, body.submissionId, {
        score: Number(body.score),
        feedback: body.feedback,
        gradedByName: auth.session.fullName,
      });
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, submission });
    }

    if (!body.title?.trim() || !body.dueAt || !Number.isFinite(Date.parse(body.dueAt))) {
      return NextResponse.json({ error: "title and dueAt are required" }, { status: 400 });
    }

    if (scope.hasAssignments) {
      if (
        body.targetClassId &&
        scope.classIds.length > 0 &&
        !scope.classIds.includes(body.targetClassId)
      ) {
        return NextResponse.json(
          { error: "You can only assign homework to classes assigned to you." },
          { status: 403 },
        );
      }
      for (const topicId of body.topicIds ?? []) {
        const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, {
          topicId,
        });
        if (denied) return denied;
      }
      const subj = body.subjectName?.trim().toLowerCase() ?? "";
      if (
        subj &&
        (!body.topicIds || body.topicIds.length === 0) &&
        scope.subjectNames.length > 0 &&
        !scope.subjectNames.includes(subj)
      ) {
        return NextResponse.json(
          { error: "You can only create assignments for subjects assigned to you." },
          { status: 403 },
        );
      }
    }

    const assignment = await createAssignment(auth.tenantId, {
      title: body.title,
      description: body.description,
      subjectName: body.subjectName,
      chapterName: body.chapterName,
      dueAt: body.dueAt,
      questionCount: body.questionCount,
      topicIds: body.topicIds,
      targetClassId: body.targetClassId,
      attachmentUrls: body.attachmentUrls,
      createdById: auth.session.userId,
      createdByName: auth.session.fullName,
    });

    void trackSeniorsEvent(auth.tenantId, "assignment_create", auth.session.userId, "teacher", {
      assignmentId: assignment.id,
    }).catch(() => {});

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, assignment }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save assignment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
