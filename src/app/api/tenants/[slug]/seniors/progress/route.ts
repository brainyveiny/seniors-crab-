import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { retrySerializable } from "@/infrastructure/database/retry-serializable";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { studentTopicScope } from "@/infrastructure/seniors/student-topic-scope";
import { upsertTopicProgress } from "@/infrastructure/seniors/seniors-mutations";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = await readSeniorsJsonObject(request);
    const topicId = typeof body?.topicId === "string" ? body.topicId.trim() : "";
    const progressPercent = body?.progressPercent;
    const isCompleted = body?.isCompleted;
    if (!topicId || (progressPercent !== undefined &&
        (typeof progressPercent !== "number" || !Number.isInteger(progressPercent) || progressPercent < 0 || progressPercent > 100)) ||
        (isCompleted !== undefined && typeof isCompleted !== "boolean")) {
      return NextResponse.json({ error: "Invalid topic or progress" }, { status: 400 });
    }

    const row = await retrySerializable(() => getPrismaClient().$transaction(async (tx) => {
      const topic = await tx.seniorsTopic.findFirst({
        where: { ...studentTopicScope(auth.tenantId, auth.session.userId), id: topicId },
        select: { id: true },
      });
      if (!topic) return null;
      return upsertTopicProgress(auth.tenantId, topic.id, auth.session.userId, {
        progressPercent, isCompleted,
      }, tx);
    }, { isolationLevel: "Serializable" }));
    if (!row) return NextResponse.json({ error: "Topic not found" }, { status: 404 });

    revalidateTag(`student-subjects-${auth.tenantId}-${auth.session.userId}`, { expire: 0 });
    revalidateSeniorsDashboards(auth.tenantId);

    return NextResponse.json({
      ok: true,
      progress: {
        topicId: row.topicId,
        progressPercent: row.progressPercent,
        isCompleted: row.isCompleted,
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to save progress" }, { status: 500 });
  }
}
