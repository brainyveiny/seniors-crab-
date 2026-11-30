import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import { previewSeniorsDoubt, SeniorsDoubtSolverOfflineError } from "@/application/seniors/ai-doubt-solver";
import {
  doubtPreviewScopeError,
  loadDoubtPreviewScope,
  type DoubtPreviewRole,
} from "@/application/seniors/doubt-preview-scope";
import { isSeniorsLlmConfigured, SeniorsLlmError } from "@/infrastructure/ai/seniors-llm";

type RouteContext = { params: Promise<{ slug: string }> };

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
    return NextResponse.json({ ok: true, ...scope, configured: isSeniorsLlmConfigured() });
  } catch (error) {
    console.error("[seniors/ai/doubt-preview GET]", error);
    const message = error instanceof Error ? error.message : "Failed to load preview options";
    return NextResponse.json({ error: message }, { status: 500 });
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

  let body: {
    classId?: string;
    topicId?: string;
    question?: string;
    history?: { role?: string; content?: string }[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const classId = body.classId?.trim() || "";
  const topicId = body.topicId?.trim() || undefined;
  if (!classId) return NextResponse.json({ error: "Choose a class to preview" }, { status: 400 });

  try {
    const scope = await loadDoubtPreviewScope(resolved.tenantId, resolved.actor);
    const denied = doubtPreviewScopeError(scope, classId, topicId);
    if (denied) return NextResponse.json({ error: denied }, { status: 403 });

    const history = Array.isArray(body.history)
      ? body.history
          .filter((m) => typeof m?.content === "string")
          .map((m) => ({
            role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
            content: String(m.content),
          }))
      : [];
    const result = await previewSeniorsDoubt({
      tenantId: resolved.tenantId,
      classId,
      topicId,
      question: body.question ?? "",
      history,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof SeniorsDoubtSolverOfflineError) {
      return NextResponse.json(
        { error: error.message, configured: false, status: "offline", preview: true },
        { status: error.statusCode },
      );
    }
    console.error("[seniors/ai/doubt-preview POST]", error);
    if (error instanceof SeniorsLlmError) {
      return NextResponse.json({ error: error.message, retryable: error.retryable }, { status: error.statusCode });
    }
    const message = error instanceof Error ? error.message : "Failed to preview the answer";
    const status = message.includes("not found") || message.includes("clearer doubt") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
