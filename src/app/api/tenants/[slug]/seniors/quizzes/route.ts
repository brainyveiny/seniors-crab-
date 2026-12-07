import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditQuiz,
  assertTeacherCanEditTopic,
  getFreshTeacherAssignmentScope,
  isApiError,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import {
  createQuiz,
  deleteQuiz,
  updateQuizDraft,
} from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { sanitizeImageSrcUrl } from "@/shared/lib/html-sanitize";
import type { SeniorsQuizQuestion } from "@/domain/seniors/types";

import { teacherTopicWhere } from "@/infrastructure/seniors/teacher-subject-scope";

type RouteContext = { params: Promise<{ slug: string }> };

function validQuizQuestions(value: unknown): value is SeniorsQuizQuestion[] {
  if (!Array.isArray(value) || !value.length) return false;
  const ids = new Set<string>();
  return value.every((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const q = item as Record<string, unknown>;
    if (typeof q.id !== "string" || !q.id.trim() || ids.has(q.id) ||
        typeof q.prompt !== "string" || !q.prompt.trim() ||
        !Array.isArray(q.options) || q.options.length < 2 ||
        !q.options.every((option: unknown) => typeof option === "string" && option.trim()) ||
        typeof q.correctIndex !== "number" || !Number.isInteger(q.correctIndex) ||
        q.correctIndex < 0 || q.correctIndex >= q.options.length ||
        (q.explanation !== undefined && typeof q.explanation !== "string") ||
        (q.diagramUrl !== undefined && (typeof q.diagramUrl !== "string" ||
          (q.diagramUrl.trim() !== "" && !sanitizeImageSrcUrl(q.diagramUrl))))) return false;
    ids.add(q.id);
    return true;
  });
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
  if (!scope.hasAssignments || scope.subjectIds.length === 0) return NextResponse.json({ quizzes: [] });
  const quizzes = await prisma.seniorsQuiz.findMany({
    where: {
      tenantId: auth.tenantId,
      topic: teacherTopicWhere(auth.tenantId, scope.pairs),
    },
    orderBy: { updatedAt: "desc" },
    include: {
      topic: { include: { chapter: { include: { subject: true } } } },
      attempts: { select: { id: true, score: true, maxScore: true, studentId: true } },
    },
  });

  return NextResponse.json({
    quizzes: quizzes.map((q) => ({
      id: q.id,
      title: q.title,
      topicId: q.topicId,
      topicTitle: q.topic.title,
      subjectName: q.topic.chapter.subject.name,
      chapterName: q.topic.chapter.name,
      questionCount: Array.isArray(q.questions) ? q.questions.length : 0,
      attemptCount: q.attempts.length,
      updatedAt: q.updatedAt,
    })),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = await readSeniorsJsonObject(request);
    if (!body || typeof body.topicId !== "string" || !body.topicId.trim() ||
        typeof body.title !== "string" || !body.title.trim() || !validQuizQuestions(body.questions)) {
      return NextResponse.json(
        { error: "topicId, title and valid questions are required" },
        { status: 400 },
      );
    }
    const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, {
      topicId: body.topicId,
    });
    if (denied) return denied;

    const quiz = await createQuiz(auth.tenantId, {
      topicId: body.topicId,
      title: body.title,
      questions: body.questions,
      mode: "draft",
    });

    void trackSeniorsEvent(auth.tenantId, "quiz_create", auth.session.userId, "teacher", {
      quizId: quiz.id,
    }).catch(() => {});

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, quiz }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save quiz" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = await readSeniorsJsonObject(request);
    if (!body || typeof body.quizId !== "string" || !body.quizId.trim() ||
        typeof body.title !== "string" || !body.title.trim() || !validQuizQuestions(body.questions)) {
      return NextResponse.json(
        { error: "quizId, title and valid questions are required" },
        { status: 400 },
      );
    }
    const denied = await assertTeacherCanEditQuiz(
      auth.tenantId,
      auth.session.userId,
      body.quizId,
    );
    if (denied) return denied;

    const quiz = await updateQuizDraft(auth.tenantId, {
      quizId: body.quizId,
      title: body.title,
      questions: body.questions,
      mode: "draft",
    });

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, quiz });
  } catch {
    return NextResponse.json({ error: "Failed to save quiz draft" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const quizId = request.nextUrl.searchParams.get("quizId");
    if (!quizId) {
      return NextResponse.json({ error: "quizId is required" }, { status: 400 });
    }
    const denied = await assertTeacherCanEditQuiz(auth.tenantId, auth.session.userId, quizId);
    if (denied) return denied;
    await deleteQuiz(auth.tenantId, quizId);
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete quiz" }, { status: 500 });
  }
}
