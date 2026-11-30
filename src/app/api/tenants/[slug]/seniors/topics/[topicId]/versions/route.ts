import { after, NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditTopic,
  isApiError,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { FeatureNotSetUpError } from "@/infrastructure/seniors/seniors-optional-table";
import {
  createTopicVersion,
  listTopicVersions,
  restoreTopicVersion,
} from "@/infrastructure/seniors/seniors-topic-versions";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { reindexTopicQuietly } from "@/infrastructure/seniors/seniors-topic-embeddings";

type RouteContext = { params: Promise<{ slug: string; topicId: string }> };

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof FeatureNotSetUpError) {
    return NextResponse.json({ error: error.message, setupRequired: true }, { status: 503 });
  }
  const message = error instanceof Error ? error.message : fallback;
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug, topicId } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, { topicId });
  if (denied) return denied;
  try {
    const versions = await listTopicVersions(auth.tenantId, topicId);
    return NextResponse.json({ ok: true, versions });
  } catch (error) {
    return errorResponse(error, "Failed to load versions");
  }
}

/** POST { action: "snapshot", label? } | { action: "restore", versionId } */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug, topicId } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, { topicId });
  if (denied) return denied;
  let body: { action?: string; label?: string; versionId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const by = { id: auth.session.userId, name: auth.session.fullName };
  try {
    if (body.action === "snapshot") {
      const version = await createTopicVersion(
        auth.tenantId,
        topicId,
        by,
        body.label?.trim() || "Saved manually",
      );
      return NextResponse.json({ ok: true, version });
    }
    if (body.action === "restore") {
      if (!body.versionId) {
        return NextResponse.json({ error: "versionId is required" }, { status: 400 });
      }
      const result = await restoreTopicVersion(auth.tenantId, topicId, body.versionId, by);
      revalidateSeniorsDashboards(auth.tenantId);
      after(() => reindexTopicQuietly(auth.tenantId, topicId));
      return NextResponse.json({ ok: true, ...result });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return errorResponse(error, "Version action failed");
  }
}
