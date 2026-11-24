import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      topicId?: string;
      isStarred?: boolean;
    };
    if (!body.topicId || typeof body.topicId !== "string") {
      return NextResponse.json({ error: "topicId is required" }, { status: 400 });
    }

    const prisma = getPrismaClient();

    // Verify topic belongs to tenant
    const topic = await prisma.seniorsTopic.findFirst({
      where: { id: body.topicId, tenantId: auth.tenantId },
      select: { id: true, slug: true },
    });
    if (!topic) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const isStarred = Boolean(body.isStarred);

    // Real database persistence via tenant- and student-scoped SeniorsAnalyticsEvent
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "topic_starred",
        userId: auth.session.userId,
        role: "student",
        metadata: {
          topicId: topic.id,
          topicSlug: topic.slug,
          isStarred,
        },
      },
    });

    revalidateTag(`student-subjects-${auth.tenantId}-${auth.session.userId}`, { expire: 0 });
    revalidateTag(`student-topic-${auth.tenantId}-${topic.slug}`, { expire: 0 });
    revalidateSeniorsDashboards(auth.tenantId);

    return NextResponse.json({
      ok: true,
      topicId: topic.id,
      isStarred,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update star";
    return NextResponse.json({ error: message }, { status: 500 });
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

    if (topicIdQuery) {
      return NextResponse.json(
        {
          ok: true,
          topicId: topicIdQuery,
          isStarred: starredTopicIds.has(topicIdQuery),
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        starredTopicIds: Array.from(starredTopicIds),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load starred topics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
