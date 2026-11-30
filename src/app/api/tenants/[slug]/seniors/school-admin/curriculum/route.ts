import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  CurriculumAdminError,
  loadCurriculumAdminData,
  runCurriculumAdminAction,
  type CurriculumAdminAction,
} from "@/infrastructure/seniors/seniors-curriculum-admin";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const data = await loadCurriculumAdminData(auth.tenantId);
  return NextResponse.json({ section: "curriculum", ...data });
}

const ACTIONS = new Set([
  "create-chapter",
  "update-chapter",
  "delete-chapter",
  "create-topic",
  "update-topic",
  "delete-topic",
]);

/** School-admin chapter/topic management. Every lookup is scoped to the session tenant. */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  let body: CurriculumAdminAction;
  try {
    body = (await request.json()) as CurriculumAdminAction;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || !ACTIONS.has(body.action)) {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  try {
    const result = await runCurriculumAdminAction(auth.tenantId, body);
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof CurriculumAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Failed to save";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
