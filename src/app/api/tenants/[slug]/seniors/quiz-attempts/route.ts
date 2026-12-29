import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { submitQuizAttempt } from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import type { SeniorsQuizQuestion } from "@/domain/seniors/types";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const quizId = request.nextUrl.searchParams.get("quizId");
  if (!quizId) {
    return NextResponse.json({ error: "quizId is required" }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const [quiz, studentProfile] = await Promise.all([
    prisma.seniorsQuiz.findFirst({
      where: { id: quizId, tenantId: auth.tenantId, status: "published" },
      include: {
        topic: {
          select: {
            chapter: {
              select: {
                subject: {
                  select: { classId: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId: auth.tenantId, studentId: auth.session.userId },
      select: { classId: true },
    }),
  ]);
  if (!quiz) return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  const quizClassId = quiz.topic?.chapter?.subject?.classId;
  if (!studentProfile?.classId || !quizClassId || studentProfile.classId !== quizClassId) {
    return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  }

  const questions = (quiz.questions as unknown as SeniorsQuizQuestion[]) ?? [];
  const lastAttempt = await prisma.seniorsQuizAttempt.findFirst({
    where: { quizId, studentId: auth.session.userId, tenantId: auth.tenantId },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    quiz: {
      id: quiz.id,
      title: quiz.title,
      quizVersion: (quiz.publishedAt ?? quiz.updatedAt).toISOString(),
      questions: questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
      })),
    },
    lastAttempt: lastAttempt
      ? {
          id: lastAttempt.id,
          score: lastAttempt.score,
          maxScore: lastAttempt.maxScore,
          submittedAt: lastAttempt.submittedAt,
          answers: lastAttempt.answers,
          quizVersion: lastAttempt.quizVersion?.toISOString() ?? null,
        }
      : null,
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = await readSeniorsJsonObject(request);
    if (!body || typeof body.quizId !== "string" || !body.quizId.trim() ||
        (body.quizVersion !== undefined && (typeof body.quizVersion !== "string" || !Number.isFinite(Date.parse(body.quizVersion)))) ||
        (body.submissionKey !== undefined && (typeof body.submissionKey !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.submissionKey))) ||
        !body.answers || typeof body.answers !== "object" || Array.isArray(body.answers) ||
        !Object.values(body.answers).every((value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= -1)) {
      return NextResponse.json({ error: "quizId and answers are required" }, { status: 400 });
    }

    const attempt = await submitQuizAttempt(
      auth.tenantId,
      body.quizId,
      auth.session.userId,
      body.answers as Record<string, number>,
      body.quizVersion as string | undefined,
      body.submissionKey as string | undefined,
    );

    if (!attempt.replayed) void trackSeniorsEvent(auth.tenantId, "quiz_attempt", auth.session.userId, "student", {
      quizId: body.quizId,
      score: attempt.score,
      maxScore: attempt.maxScore,
    }).catch(() => {});

    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({
      ok: true,
      replayed: attempt.replayed,
      attempt: {
        id: attempt.id,
        score: attempt.score,
        maxScore: attempt.maxScore,
        submittedAt: attempt.submittedAt,
        quizVersion: attempt.quizVersion?.toISOString() ?? null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Quiz not found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "Quiz is not assigned to your class") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message === "Quiz answers are invalid or out of date") return NextResponse.json({ error: message }, { status: 400 });
    if (message === "Quiz has changed; refresh before submitting") return NextResponse.json({ error: message }, { status: 409 });
    if (message === "Quiz submission already recorded with different answers") return NextResponse.json({ error: message }, { status: 409 });
    if (message === "Quiz needs teacher review") return NextResponse.json({ error: message }, { status: 409 });
    console.error("[quiz-attempts POST]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Failed to submit quiz" }, { status: 500 });
  }
}
