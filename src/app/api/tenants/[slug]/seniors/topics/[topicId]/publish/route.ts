import { after, NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditTopic,
  isApiError,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { publishTopicDraft } from "@/infrastructure/seniors/seniors-mutations";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { reindexTopicQuietly } from "@/infrastructure/seniors/seniors-topic-embeddings";

type RouteContext = { params: Promise<{ slug: string; topicId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug, topicId } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, { topicId });
  if (denied) return denied;

  try {
    await publishTopicDraft(auth.tenantId, topicId);
    revalidateSeniorsDashboards(auth.tenantId);
    after(() => reindexTopicQuietly(auth.tenantId, topicId));
    void trackSeniorsEvent(auth.tenantId, "topic_publish", auth.session.userId, "teacher", {
      topicId,
    }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[topics/publish POST]", error);
    return NextResponse.json({ error: "Failed to publish topic" }, { status: 500 });
  }
}
