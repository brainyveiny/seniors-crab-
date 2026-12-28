import { readSeniorsJsonObject, isSeniorsStringList } from "@/infrastructure/seniors/seniors-request";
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

function draftError(error: unknown, action: "load" | "save" | "delete") {
  const code = (error as { code?: string })?.code;
  if (code === "ALREADY_SUBMITTED") {
    return NextResponse.json({ error: "Assignment has already been submitted or graded.", code }, { status: 403 });
  }
  if (code === "DRAFT_CONFLICT") {
    return NextResponse.json({
      error: "A newer draft has already been saved. Please review it.",
      code,
      serverDraft: (error as { serverDraft?: unknown })?.serverDraft,
    }, { status: 409 });
  }
  if (error instanceof Error && error.message === "Assignment not found") {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }
  if (error instanceof Error && error.message === "You do not have permission to access this assignment.") {
    return NextResponse.json({ error: "You do not have permission to access this assignment." }, { status: 403 });
  }
  console.error("[seniors/homework/draft]", action, error instanceof Error ? error.name : "UnknownError");
  return NextResponse.json({ error: `Could not ${action} draft. Please try again.` }, { status: 500 });
}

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
    return draftError(error, "load");
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const payload = await readSeniorsJsonObject(request);
    if (!payload ||
        (payload.assignmentId !== undefined && typeof payload.assignmentId !== "string") ||
        (payload.answerText !== undefined && typeof payload.answerText !== "string") ||
        (payload.attachmentUrls !== undefined && !isSeniorsStringList(payload.attachmentUrls)) ||
        (payload.clientVersion !== undefined && (typeof payload.clientVersion !== "number" || !Number.isSafeInteger(payload.clientVersion) || payload.clientVersion < 0)) ||
        (payload.expectedUpdatedAt != null && (typeof payload.expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(payload.expectedUpdatedAt))))) {
      return NextResponse.json({ error: "Invalid draft request." }, { status: 400 });
    }
    const body = payload as {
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
    return draftError(error, "save");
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
    return draftError(error, "delete");
  }
}
