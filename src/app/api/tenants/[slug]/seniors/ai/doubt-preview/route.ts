import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { previewSeniorsDoubt, SeniorsDoubtSolverOfflineError } from "@/application/seniors/ai-doubt-solver";
import {
  doubtPreviewScopeError,
  loadDoubtPreviewScope,
  type DoubtPreviewRole,
} from "@/application/seniors/doubt-preview-scope";
import { isSeniorsLlmConfigured, SeniorsLlmError } from "@/infrastructure/ai/seniors-llm";

type RouteContext = { params: Promise<{ slug: string }> };
const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

/** `?as=admin` authenticates the school admin session, otherwise the teacher session. */
async function resolveActor(request: NextRequest, slug: string) {
  const asAdmin = request.nextUrl.searchParams.get("as") === "admin";
  const auth = asAdmin ? await requireSchoolAdminApi(request, slug) : await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const role: DoubtPreviewRole = asAdmin ? "school-admin" : "teacher";
  return { tenantId: auth.tenantId, actor: { id: auth.session.userId, role } };
}

/** GET -> classes / subjects / topics the staff member may preview. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const resolved = await resolveActor(request, slug);
  if (resolved instanceof NextResponse) return resolved;
  try {
    const scope = await loadDoubtPreviewScope(resolved.tenantId, resolved.actor);
    return NextResponse.json({ ok: true, ...scope, configured: isSeniorsLlmConfigured() }, PRIVATE);
  } catch {
    console.warn("[seniors/ai/doubt-preview GET] request failed");
    return NextResponse.json({ error: "Failed to load preview options" }, { status: 500 });
  }
}

/**
 * POST { classId, topicId?, question, history? } -> the answer a student of that
 * class would get. Nothing is stored: previews never show up as student doubts.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const resolved = await resolveActor(request, slug);
  if (resolved instanceof NextResponse) return resolved;

  const limited = await enforceDistributedRateLimit(
    [
      {
        key: `doubt-preview:${resolved.tenantId}:${resolved.actor.id}`,
        maxRequests: 30,
        windowMs: 60 * 60 * 1000,
      },
    ],
    "Too many preview requests. Please wait before trying again.",
  );
  if (limited) return limited;

  let body: {
    classId?: string;
    topicId?: string;
    question?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body.classId !== "string" || typeof body.question !== "string" ||
      (body.topicId !== undefined && typeof body.topicId !== "string")) {
    return NextResponse.json({ error: "Invalid doubt preview request" }, { ...PRIVATE, status: 400 });
  }
  const classId = body.classId.trim();
  const topicId = body.topicId?.trim() || undefined;
  if (!classId) return NextResponse.json({ error: "Choose a class to preview" }, { status: 400 });

  try {
    const scope = await loadDoubtPreviewScope(resolved.tenantId, resolved.actor);
    const denied = doubtPreviewScopeError(scope, classId, topicId);
    if (denied) return NextResponse.json({ error: denied }, { status: 403 });

    const result = await previewSeniorsDoubt({
      tenantId: resolved.tenantId,
      classId,
      topicId,
      subjectIds: resolved.actor.role === "teacher" ? scope.classes.find((row) => row.id === classId)?.subjects.map((subject) => subject.id) ?? [] : undefined,
      question: body.question ?? "",
    });
    return NextResponse.json({ ok: true, ...result }, PRIVATE);
  } catch (error) {
    if (error instanceof SeniorsDoubtSolverOfflineError) {
      return NextResponse.json(
        { error: error.message, configured: false, status: "offline", preview: true },
        { status: error.statusCode },
      );
    }
    if (error instanceof SeniorsLlmError) {
      const status = error.statusCode === 504 ? 504 : error.retryable ? 503 : 502;
      return NextResponse.json({ error: "The school doubt solver could not answer right now.", retryable: error.retryable }, { ...PRIVATE, status });
    }
    console.warn("[seniors/ai/doubt-preview POST] request failed");
    const message = error instanceof Error ? error.message : "";
    if (message === "Topic not found for this class." || message.startsWith("Ask a clearer doubt")) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to preview the answer" }, { status: 500 });
  }
}
