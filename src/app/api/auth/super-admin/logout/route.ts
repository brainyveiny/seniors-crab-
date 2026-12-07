import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { bumpSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { clearSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { clearAdminSessionCookie, clearSeniorsViewerCookie, getAdminSessionFromRequest } from "@/infrastructure/auth/session";

export async function POST(request: NextRequest) {
  let response: NextResponse;
  try {
    const current = await requireSuperAdminApi();
    if (!(current instanceof NextResponse)) await bumpSuperAdminSessionVersion(current.userId);
    if (current instanceof NextResponse && current.status >= 500) throw new Error("Revocation unavailable");
    response = NextResponse.json({ ok: true });
  } catch {
    response = NextResponse.json({ error: "Could not revoke all sessions. Sign in and try again." }, { status: 503 });
  }
  clearSuperAdminSessionCookie(response);
  const schoolSession = await getAdminSessionFromRequest(request);
  if (schoolSession?.impersonatedBy) {
    clearAdminSessionCookie(response);
    clearSeniorsViewerCookie(response);
  }
  return response;
}
