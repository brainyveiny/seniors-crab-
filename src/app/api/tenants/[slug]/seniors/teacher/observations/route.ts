import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  FeatureNotSetUpError,
  ObservationInputError,
  createTeacherObservation,
  deleteTeacherObservation,
  listTeacherObservations,
  loadTeacherObservationRoster,
} from "@/infrastructure/seniors/seniors-observations";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof FeatureNotSetUpError) {
    return NextResponse.json({ error: error.message, setupRequired: true }, { status: 503 });
  }
  if (error instanceof ObservationInputError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Roster (students in the teacher's assigned classes) + their observations. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  try {
    const roster = await loadTeacherObservationRoster(auth.tenantId, auth.session.userId);
    let setupRequired = false;
    let observations: Awaited<ReturnType<typeof listTeacherObservations>> = [];
    try {
      observations = await listTeacherObservations(
        auth.tenantId,
        auth.session.userId,
        roster.students.map((s) => s.id),
      );
    } catch (error) {
      if (error instanceof FeatureNotSetUpError) setupRequired = true;
      else throw error;
    }
    return NextResponse.json({
      ok: true,
      roster,
      observations,
      setupRequired,
      teacherId: auth.session.userId,
    });
  } catch (error) {
    return errorResponse(error, "Failed to load observations");
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid JSON");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const observation = await createTeacherObservation(
      auth.tenantId,
      { id: auth.session.userId, name: auth.session.fullName },
      body,
    );
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, observation });
  } catch (error) {
    return errorResponse(error, "Failed to save observation");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    await deleteTeacherObservation(auth.tenantId, auth.session.userId, id);
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Failed to delete observation");
  }
}
