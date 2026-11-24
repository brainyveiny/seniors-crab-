import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireStudentApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import {
  deleteAssignmentDraft,
  getAssignmentDraft,
  saveAssignmentDraft,
} from "@/infrastructure/seniors/seniors-mutations";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const assignmentId = request.nextUrl.searchParams.get("assignmentId");
  if (!assignmentId) {
    return NextResponse.json({ error: "assignmentId is required" }, { status: 400 });
  }

  try {
    const draft = await getAssignmentDraft(
      auth.tenantId,
      assignmentId,
      auth.session.userId,
    );
    return NextResponse.json({ ok: true, draft });
  } catch (error) {
    const errCode = (error as { code?: string })?.code;
    const message = error instanceof Error ? error.message : "Failed to load draft";
    if (errCode === "ALREADY_SUBMITTED") {
      return NextResponse.json({ error: message, code: "ALREADY_SUBMITTED" }, { status: 403 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      assignmentId?: string;
      answerText?: string;
      attachmentUrls?: string[];
      clientVersion?: number;
      expectedUpdatedAt?: string;
    };

    if (!body.assignmentId) {
      return NextResponse.json({ error: "assignmentId is required" }, { status: 400 });
    }

    const draft = await saveAssignmentDraft(
      auth.tenantId,
      body.assignmentId,
      auth.session.userId,
      {
        answerText: body.answerText,
        attachmentUrls: body.attachmentUrls,
        clientVersion: body.clientVersion,
        expectedUpdatedAt: body.expectedUpdatedAt,
      },
    );

    return NextResponse.json({ ok: true, draft });
  } catch (error) {
    const errCode = (error as { code?: string })?.code;
    const message = error instanceof Error ? error.message : "Failed to save draft";
    if (errCode === "ALREADY_SUBMITTED") {
      return NextResponse.json({ error: message, code: "ALREADY_SUBMITTED" }, { status: 403 });
    }
    if (errCode === "DRAFT_CONFLICT") {
      const serverDraft = (error as { serverDraft?: unknown })?.serverDraft;
      return NextResponse.json(
        { error: message, code: "DRAFT_CONFLICT", serverDraft },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const assignmentId = request.nextUrl.searchParams.get("assignmentId");
  if (!assignmentId) {
    return NextResponse.json({ error: "assignmentId is required" }, { status: 400 });
  }

  try {
    await deleteAssignmentDraft(
      auth.tenantId,
      assignmentId,
      auth.session.userId,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete draft";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
