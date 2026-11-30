import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import {
  FeatureNotSetUpError,
  listPilotRequests,
  updatePilotRequest,
} from "@/infrastructure/seniors/seniors-pilot-requests";
import { isPilotRequestStatus } from "@/shared/lib/pilot-request";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await listPilotRequests());
}

export async function PATCH(request: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await request.json()) as { id?: string; status?: string; adminNotes?: string };
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return NextResponse.json({ error: "Missing request id." }, { status: 400 });
    if (body.status !== undefined && !isPilotRequestStatus(body.status)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }
    const row = await updatePilotRequest(id, {
      status: isPilotRequestStatus(body.status) ? body.status : undefined,
      adminNotes: typeof body.adminNotes === "string" ? body.adminNotes : undefined,
    });
    await logPlatformAction(auth, "pilot-request.update", {
      summary: `${row.schoolName}: ${row.status}`,
      metadata: { id: row.id, status: row.status },
    });
    return NextResponse.json({ ok: true, request: row });
  } catch (error) {
    if (error instanceof FeatureNotSetUpError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const message = error instanceof Error ? error.message : "Failed to update";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
