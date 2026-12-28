import { validateClassRecordingBody } from "@/domain/seniors/class-recording-reference";
import { after, NextResponse } from "next/server";
import { reindexTopicQuietly } from "@/infrastructure/seniors/seniors-topic-embeddings";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditTopic,
  getFreshTeacherAssignmentScope,
  isApiError,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import {
  createTopicContent,
  deleteTopicContent,
  updateTopicContent,
} from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getActiveAcademicYearId } from "@/infrastructure/seniors/seniors-repository";
import { trackSeniorsEvent } from "@/infrastructure/seniors/seniors-repository";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

import { teacherTopicWhere } from "@/infrastructure/seniors/teacher-subject-scope";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const [yearId, scope] = await Promise.all([
    getActiveAcademicYearId(auth.tenantId),
    getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId),
  ]);
  const contents = await prisma.seniorsTopicContent.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(yearId ? { academicYearId: yearId } : {}),
      topic: teacherTopicWhere(auth.tenantId, scope.pairs),
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: { topic: { include: { chapter: { include: { subject: true } } } } },
  });

  return NextResponse.json({
    contents: contents.map((c) => ({
      id: c.id,
      title: c.title,
      contentType: c.contentType,
      topicTitle: c.topic.title,
      subjectName: c.topic.chapter.subject.name,
      chapterName: c.topic.chapter.name,
      uploadedByName: c.uploadedByName,
      updatedAt: c.updatedAt,
    })),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      topicId?: string;
      contentType?: string;
      title?: string;
      body?: string;
      fileUrl?: string;
      bodyFormat?: string;
      learningObjective?: string;
      markingScheme?: string;
      answerFormat?: string;
      keywords?: string[];
      revisionChecklist?: string[];
      teacherExplanation?: string;
      diagramUrl?: string;
      diagrams?: { url: string; caption: string }[];
      contentStatus?: string;
      status?: string;
    };

    if (!body.topicId || !body.contentType || !body.title?.trim()) {
      return NextResponse.json(
        { error: "topicId, contentType and title are required" },
        { status: 400 },
      );
    }
    const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, {
      topicId: body.topicId,
    });
    if (denied) return denied;

    if (body.contentType === "studio_video" && !validateClassRecordingBody(body.body ?? "", body.fileUrl)) {
      return NextResponse.json({ error: "Use an approved recording URL without credentials or access tokens." }, { status: 400 });
    }

    const status =
      body.status === "draft" || body.status === "published" ? body.status : undefined;

    const content = await createTopicContent(auth.tenantId, {
      topicId: body.topicId,
      contentType: body.contentType,
      title: body.title,
      body: body.body,
      fileUrl: body.fileUrl,
      bodyFormat: body.bodyFormat,
      status,
      uploadedById: auth.session.userId,
      uploadedByName: auth.session.fullName,
      learningObjective: body.learningObjective,
      markingScheme: body.markingScheme,
      answerFormat: body.answerFormat,
      keywords: body.keywords,
      revisionChecklist: body.revisionChecklist,
      teacherExplanation: body.teacherExplanation,
      diagramUrl: body.diagramUrl,
      diagrams: body.diagrams,
      contentStatus: body.contentStatus,
    });

    revalidateSeniorsDashboards(auth.tenantId);
    void trackSeniorsEvent(auth.tenantId, "content_upload", auth.session.userId, "teacher", {
      contentId: content.id,
      topicId: body.topicId,
    }).catch(() => {});

    if (content.status === "published") after(() => reindexTopicQuietly(auth.tenantId, content.topicId));
    return NextResponse.json({ ok: true, content }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to upload content" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      contentId?: string;
      title?: string;
      body?: string;
      contentType?: string;
      fileUrl?: string;
      sortOrder?: number;
    };

    if (!body.contentId) {
      return NextResponse.json({ error: "contentId is required" }, { status: 400 });
    }
    const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, {
      contentId: body.contentId,
    });
    if (denied) return denied;

    const content = await updateTopicContent(auth.tenantId, {
      contentId: body.contentId,
      title: body.title,
      body: body.body,
      contentType: body.contentType,
      fileUrl: body.fileUrl,
      sortOrder: body.sortOrder,
    });

    revalidateSeniorsDashboards(auth.tenantId);
    // Editing published content moves it to draft; remove that stale text from the index.
    after(() => reindexTopicQuietly(auth.tenantId, content.topicId));
    return NextResponse.json({ ok: true, content });
  } catch {
    return NextResponse.json({ error: "Failed to update content" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const contentId = request.nextUrl.searchParams.get("contentId");
    if (!contentId) {
      return NextResponse.json({ error: "contentId is required" }, { status: 400 });
    }
    const denied = await assertTeacherCanEditTopic(auth.tenantId, auth.session.userId, {
      contentId,
    });
    if (denied) return denied;
    const existing = await getPrismaClient().seniorsTopicContent.findFirst({
      where: { id: contentId, tenantId: auth.tenantId }, select: { topicId: true, status: true },
    });
    await deleteTopicContent(auth.tenantId, contentId);
    if (existing?.status === "published") after(() => reindexTopicQuietly(auth.tenantId, existing.topicId));
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete content" }, { status: 500 });
  }
}
