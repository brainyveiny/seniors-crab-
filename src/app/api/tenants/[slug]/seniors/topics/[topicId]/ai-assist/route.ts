import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditTopic,
  isApiError,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { getSeniorsLlmConfig } from "@/infrastructure/ai/seniors-llm";
import { draftTopicSuggestions } from "@/application/seniors/topic-coauthor";
import { isCoauthorMode } from "@/shared/lib/topic-coauthor";

type RouteContext = { params: Promise<{ slug: string; topicId: string }> };

/** Whether the co-authoring assistant can run (no secrets returned). */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const config = getSeniorsLlmConfig();
  return NextResponse.json({ ok: true, online: Boolean(config), provider: config?.provider ?? null });
}

/** POST { mode, count?, questions? } -> suggestions for the teacher to review. Saves nothing. */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug, topicId } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, { topicId });
  if (denied) return denied;
  const limited = await enforceDistributedRateLimit(
    [
      {
        key: `ai-assist:${auth.tenantId}:${auth.session.userId}`,
        maxRequests: 30,
        windowMs: 60 * 60 * 1000,
      },
    ],
    "Too many assistant requests. Please wait before trying again.",
  );
  if (limited) return limited;
  let body: { mode?: string; count?: number; questions?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isCoauthorMode(body.mode)) {
    return NextResponse.json({ error: "Unknown assistant mode" }, { status: 400 });
  }
  try {
    const result = await draftTopicSuggestions(auth.tenantId, topicId, body.mode, {
      count: typeof body.count === "number" ? body.count : undefined,
      questions: typeof body.questions === "string" ? body.questions : undefined,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[topics/ai-assist POST]", error);
    return NextResponse.json({ error: "Assistant failed" }, { status: 500 });
  }
}
