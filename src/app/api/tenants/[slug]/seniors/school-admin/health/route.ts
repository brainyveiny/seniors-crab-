import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import { loadAcademicHealth } from "@/application/seniors/academic-health";

type RouteContext = { params: Promise<{ slug: string }> };

/** Academic Health report for this school (school admin only). */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;
  try {
    const report = await loadAcademicHealth(auth.tenantId);
    return NextResponse.json({ ok: true, report });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load academic health";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
