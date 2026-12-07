import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { studentTopicScope } from "@/infrastructure/seniors/student-topic-scope";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = await readSeniorsJsonObject(request);
    const topicId = typeof body?.topicId === "string" ? body.topicId.trim() : "";
    const isStarred = body?.isStarred;
    if (!topicId || typeof isStarred !== "boolean") {
      return NextResponse.json({ error: "topicId and isStarred are required" }, { status: 400 });
    }

    const topic = await getPrismaClient().$transaction(async (tx) => {
      const allowed = await tx.seniorsTopic.findFirst({
        where: { ...studentTopicScope(auth.tenantId, auth.session.userId), id: topicId },
        select: { id: true, slug: true },
      });
      if (!allowed) return null;
      await tx.seniorsAnalyticsEvent.create({ data: {
        tenantId: auth.tenantId, eventType: "topic_starred",
        userId: auth.session.userId, role: "student",
        metadata: { topicId: allowed.id, topicSlug: allowed.slug, isStarred },
      } });
      return allowed;
    }, { isolationLevel: "Serializable" });
    if (!topic) return NextResponse.json({ error: "Topic not found" }, { status: 404 });

    revalidateTag(`student-subjects-${auth.tenantId}-${auth.session.userId}`, { expire: 0 });
    revalidateTag(`student-topic-${auth.tenantId}-${topic.slug}`, { expire: 0 });
    revalidateSeniorsDashboards(auth.tenantId);

    return NextResponse.json({
      ok: true,
      topicId: topic.id,
      isStarred,
    });
  } catch {
    return NextResponse.json({ error: "Failed to update star" }, { status: 500 });
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const topicIdQuery = request.nextUrl.searchParams.get("topicId")?.trim() || null;
    const prisma = getPrismaClient();
    const starEvents = await prisma.seniorsAnalyticsEvent.findMany({
      where: {
        tenantId: auth.tenantId,
        userId: auth.session.userId,
        eventType: "topic_starred",
      },
      select: { metadata: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });

    const starredTopicIds = new Set<string>();
    for (const ev of starEvents) {
      let meta: { topicId?: string; isStarred?: boolean } | null = null;
      if (typeof ev.metadata === "string") {
        try {
          meta = JSON.parse(ev.metadata);
        } catch {
          meta = null;
        }
      } else if (ev.metadata && typeof ev.metadata === "object") {
        meta = ev.metadata as { topicId?: string; isStarred?: boolean };
      }
      if (meta?.topicId) {
        if (meta.isStarred) {
          starredTopicIds.add(meta.topicId);
        } else {
          starredTopicIds.delete(meta.topicId);
        }
      }
    }

    const scope = studentTopicScope(auth.tenantId, auth.session.userId);
    if (topicIdQuery) {
      const visible = await prisma.seniorsTopic.findFirst({
        where: { ...scope, id: topicIdQuery }, select: { id: true },
      });
      if (!visible) return NextResponse.json({ error: "Topic not found" }, { status: 404 });
      return NextResponse.json(
        {
          ok: true,
          topicId: topicIdQuery,
          isStarred: starredTopicIds.has(topicIdQuery),
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    const visible = starredTopicIds.size === 0 ? [] : await prisma.seniorsTopic.findMany({
      where: { ...scope, id: { in: [...starredTopicIds] } }, select: { id: true },
    });
    return NextResponse.json(
      {
        ok: true,
        starredTopicIds: visible.map((topic) => topic.id),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch {
    return NextResponse.json({ error: "Failed to load starred topics" }, { status: 500 });
  }
}
