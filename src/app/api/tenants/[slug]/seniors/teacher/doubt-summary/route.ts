import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import { loadTeacherDoubtSummary } from "@/application/seniors/teacher-doubt-summary";

type RouteContext = { params: Promise<{ slug: string }> };

/** GET ?classId=&ai=0 -> weekly summary of student AI doubts for the teacher's classes. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  try {
    const summary = await loadTeacherDoubtSummary(auth.tenantId, auth.session.userId, {
      classId: request.nextUrl.searchParams.get("classId")?.trim() || undefined,
      useAi: request.nextUrl.searchParams.get("ai") !== "0",
    });
    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load doubt summary";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
