import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  assertTeacherCanEditTopic,
  isApiError,
  requireSchoolAdminApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import {
  MasterLibraryError,
  applyMasterToTopic,
  createMasterFromTopic,
  createMasterTopic,
  deleteMasterTopic,
  listMasterTopics,
  loadTopicMasterUsage,
  transitionMasterTopic,
  updateMasterTopic,
  type MasterActor,
  type MasterTopicInput,
} from "@/application/seniors/master-library";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

/** `?as=admin` authenticates the school admin session, otherwise the teacher session. */
async function resolveActor(request: NextRequest, slug: string) {
  const asAdmin = request.nextUrl.searchParams.get("as") === "admin";
  const auth = asAdmin ? await requireSchoolAdminApi(request, slug) : await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const actor: MasterActor = {
    id: auth.session.userId,
    name: auth.session.fullName,
    role: asAdmin ? "school-admin" : "teacher",
  };
  return { tenantId: auth.tenantId, actor };
}

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof MasterLibraryError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : fallback;
  const setup = /SeniorsMasterTopic|does not exist/i.test(message);
  return NextResponse.json(
    {
      error: setup
        ? "The master library is not set up yet. Apply prisma/migrations/20261120150000_master_library."
        : message,
      setupRequired: setup || undefined,
    },
    { status: setup ? 503 : 500 },
  );
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const resolved = await resolveActor(request, slug);
  if (resolved instanceof NextResponse) return resolved;
  const { tenantId, actor } = resolved;
  const sp = request.nextUrl.searchParams;
  try {
    const topicId = sp.get("topicId")?.trim();
    if (topicId) {
      if (actor.role === "teacher") {
        const denied = await assertTeacherCanEditTopic(tenantId, actor.id, { topicId });
        if (denied) return denied;
      }
      return NextResponse.json({ ok: true, usage: await loadTopicMasterUsage(tenantId, topicId) });
    }
    const items = await listMasterTopics(tenantId, actor, {
      status: sp.get("status")?.trim() || undefined,
      subjectName: sp.get("subject")?.trim() || undefined,
    });
    return NextResponse.json({ ok: true, items, actor: { id: actor.id, role: actor.role } });
  } catch (error) {
    return errorResponse(error, "Failed to load the master library");
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const resolved = await resolveActor(request, slug);
  if (resolved instanceof NextResponse) return resolved;
  const { tenantId, actor } = resolved;

  let body: MasterTopicInput & { action?: string; id?: string; topicId?: string; note?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    switch (body.action) {
      case "create":
        return NextResponse.json({ ok: true, item: await createMasterTopic(tenantId, actor, body) }, { status: 201 });
      case "update":
        if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
        return NextResponse.json({ ok: true, item: await updateMasterTopic(tenantId, actor, body.id, body) });
      case "submit":
      case "approve":
      case "reject":
        if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
        return NextResponse.json({
          ok: true,
          item: await transitionMasterTopic(tenantId, actor, body.id, body.action, body.note ?? ""),
        });
      case "delete":
        if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
        return NextResponse.json(await deleteMasterTopic(tenantId, actor, body.id));
      case "from-topic":
      case "apply": {
        if (!body.topicId) return NextResponse.json({ error: "topicId is required" }, { status: 400 });
        if (actor.role === "teacher") {
          const denied = await assertTeacherCanEditTopic(tenantId, actor.id, { topicId: body.topicId });
          if (denied) return denied;
        }
        if (body.action === "from-topic") {
          return NextResponse.json(
            { ok: true, item: await createMasterFromTopic(tenantId, actor, body.topicId) },
            { status: 201 },
          );
        }
        if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
        const result = await applyMasterToTopic(tenantId, actor, body.id, body.topicId);
        revalidateSeniorsDashboards(tenantId);
        return NextResponse.json(result);
      }
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    return errorResponse(error, "Master library request failed");
  }
}
