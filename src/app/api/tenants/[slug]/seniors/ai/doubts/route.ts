import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  askSeniorsDoubt,
  deleteSeniorsAiThread,
  getSeniorsDoubtSafetyResponse,
  listSeniorsAiThreads,
  loadSeniorsAiThread,
  SeniorsDoubtSolverOfflineError,
} from "@/application/seniors/ai-doubt-solver";
import { isSeniorsLlmConfigured, SeniorsLlmError } from "@/infrastructure/ai/seniors-llm";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";

type RouteContext = { params: Promise<{ slug: string }> };
const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };
const DAY_MS = 24 * 60 * 60 * 1000;
class StudentDoubtBudgetError extends Error {
  constructor(readonly statusCode: number) { super("Student doubt service budget unavailable"); }
}
class StudentDoubtProviderDisabledError extends Error {}
// A general provider key or teacher-side opt-in is not approval for student data.
function studentLiveAiAllowed() {
  return process.env.SENIORS_ENABLE_STUDENT_LIVE_AI === "true";
}
function studentLiveAiConfigured() {
  return studentLiveAiAllowed() && isSeniorsLlmConfigured();
}
function budgetLimit(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const threadId = request.nextUrl.searchParams.get("threadId")?.trim() || undefined;
  const topicId = request.nextUrl.searchParams.get("topicId")?.trim() || undefined;
  const list = request.nextUrl.searchParams.get("list") === "1";

  try {
    if (list) {
      const threads = await listSeniorsAiThreads(auth.tenantId, auth.session.userId);
      return NextResponse.json({ ok: true, threads, configured: studentLiveAiConfigured() }, PRIVATE);
    }
    const thread = await loadSeniorsAiThread(auth.tenantId, auth.session.userId, { threadId, topicId });
    return NextResponse.json({
      ok: true,
      thread,
      configured: studentLiveAiConfigured(),
    }, PRIVATE);
  } catch {
    console.warn("[seniors/ai/doubts GET] request failed");
    return NextResponse.json({ error: "Failed to load doubts" }, { ...PRIVATE, status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  let body: {
    question?: string;
    topicId?: string;
    topicSlug?: string;
    threadId?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body.question !== "string" ||
      [body.topicId, body.topicSlug, body.threadId].some((value) =>
        value !== undefined && typeof value !== "string")) {
    return NextResponse.json({ error: "Invalid doubt request" }, { status: 400 });
  }

  const safety = getSeniorsDoubtSafetyResponse(body.question);
  if (safety) return NextResponse.json({ ok: true, ...safety }, PRIVATE);

  if (studentLiveAiAllowed()) {
    const { requireGuardianConsent } = await import("@/infrastructure/seniors/guardian-consent");
    const hasConsent = await requireGuardianConsent(auth.tenantId, auth.session.userId, "live_ai");
    if (!hasConsent) {
      return NextResponse.json(
        { error: "Guardian consent required for live AI doubt assistance", consentRequired: "live_ai" },
        { ...PRIVATE, status: 403 },
      );
    }
  }

  const limited = await enforceDistributedRateLimit(
    [{ key: `doubts:${auth.tenantId}:${auth.session.userId}`, maxRequests: 20, windowMs: 60 * 60 * 1000 }],
    "You've reached your hourly limit for doubt questions. Try again later.",
  );
  if (limited) return limited;

  try {
    const result = await askSeniorsDoubt({
      tenantId: auth.tenantId,
      studentId: auth.session.userId,
      question: body.question ?? "",
      topicId: body.topicId?.trim() || undefined,
      topicSlug: body.topicSlug?.trim() || undefined,
      threadId: body.threadId?.trim() || undefined,
      // No charge to this budget for local support or a no-notes answer.
      // Each admitted model turn can make at most two metered attempts.
      beforeProviderRequest: async () => {
        if (!studentLiveAiAllowed()) throw new StudentDoubtProviderDisabledError();
        const budget = await enforceDistributedRateLimit([
          { key: `doubts:day:student:${auth.tenantId}:${auth.session.userId}`, maxRequests: budgetLimit("SENIORS_STUDENT_AI_DAILY_LIMIT", 30), windowMs: DAY_MS },
          { key: `doubts:day:tenant:${auth.tenantId}`, maxRequests: budgetLimit("SENIORS_STUDENT_AI_TENANT_DAILY_LIMIT", 500), windowMs: DAY_MS },
          { key: "doubts:day:global", maxRequests: budgetLimit("SENIORS_STUDENT_AI_GLOBAL_DAILY_LIMIT", 5000), windowMs: DAY_MS },
        ], "The school doubt solver has reached its usage limit. Please try later or ask your teacher.");
        if (budget) throw new StudentDoubtBudgetError(budget.status);
      },
    });
    return NextResponse.json({ ok: true, ...result, configured: studentLiveAiConfigured() }, PRIVATE);
  } catch (error) {
    if (error instanceof StudentDoubtProviderDisabledError) {
      return NextResponse.json({ error: "Live AI is not enabled for students. Please ask your teacher.", retryable: false, offline: true }, { ...PRIVATE, status: 503 });
    }
    if (error instanceof StudentDoubtBudgetError) {
      const status = error.statusCode === 429 ? 429 : 503;
      return NextResponse.json({
        error: status === 429 ? "The school doubt solver has reached its usage limit. Please try later or ask your teacher." : "The school doubt solver is temporarily unavailable. Please try again later.",
        retryable: false,
      }, { ...PRIVATE, status });
    }
    if (error instanceof SeniorsDoubtSolverOfflineError) {
      return NextResponse.json(
        { error: error.message, retryable: false, offline: true }, { ...PRIVATE, status: 503 },
      );
    }
    if (error instanceof SeniorsLlmError) {
      const status = error.statusCode === 429 ? 429 : error.statusCode === 504 ? 504 : error.retryable ? 503 : 502;
      console.warn("[seniors/ai/doubts POST] provider unavailable", status);
      return NextResponse.json(
        { error: "The school doubt solver could not answer right now.", retryable: error.retryable },
        { status },
      );
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "Conversation not found.") return NextResponse.json({ error: message }, { ...PRIVATE, status: 404 });
    if (message === "Topic not found for your class." || message.startsWith("Ask a clearer doubt")) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error("[seniors/ai/doubts POST] unexpected failure");
    return NextResponse.json({ error: "Failed to answer doubt" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const threadId = request.nextUrl.searchParams.get("threadId")?.trim();
  if (!threadId) {
    return NextResponse.json({ error: "threadId is required" }, { status: 400 });
  }

  try {
    const deleted = await deleteSeniorsAiThread(auth.tenantId, auth.session.userId, threadId);
    if (!deleted) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, PRIVATE);
  } catch {
    console.warn("[seniors/ai/doubts DELETE] request failed");
    return NextResponse.json({ error: "Failed to delete conversation" }, { ...PRIVATE, status: 500 });
  }
}
