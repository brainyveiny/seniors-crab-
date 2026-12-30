import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { listPlatformBroadcasts } from "@/application/seniors/seniors-product-admin";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { BroadcastInputError, broadcastAnnouncement } from "@/infrastructure/seniors/seniors-platform-mutations";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ broadcasts: await listPlatformBroadcasts() });
}

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  const body = await readSeniorsJsonObject(request);
  if (!body) return NextResponse.json({ error: "Invalid broadcast" }, { status: 400 });
  try {
    const result = await broadcastAnnouncement(auth, body);
    return NextResponse.json({ ok: true, ...result, broadcasts: await listPlatformBroadcasts() });
  } catch (error) {
    if (error instanceof BroadcastInputError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Broadcast could not be confirmed. Retry the same message without changing it." }, { status: 500 });
  }
}
