import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  loadStudentPreviousPapersData,
  loadStudentPreviousPaperDetailData,
} from "@/application/seniors/student-server";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const contentId = request.nextUrl.searchParams.get("contentId")?.trim();

  try {
    if (contentId) {
      const paper = await loadStudentPreviousPaperDetailData(slug, contentId, auth);
      if (!paper) return NextResponse.json({ error: "Paper not found" }, { status: 404 });
      return NextResponse.json({ ok: true, paper });
    }

    const data = await loadStudentPreviousPapersData(slug, auth);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load papers";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
