import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { validatePilotRequest } from "@/shared/lib/pilot-request";
import {
  createPilotRequest,
  FeatureNotSetUpError,
} from "@/infrastructure/seniors/seniors-pilot-requests";

export const dynamic = "force-dynamic";

/** Small per-IP window so the public form can't be used to flood the table. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

/** Public: submit a "Request a School Pilot" enquiry. */
export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "Too many requests. Please try again in a few minutes." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Honeypot: real users never fill the hidden "website" field.
  if (typeof body.website === "string" && body.website.trim()) {
    return NextResponse.json({ ok: true });
  }

  const result = validatePilotRequest(body);
  if (!result.ok) {
    return NextResponse.json(
      { error: "Please fix the highlighted fields.", fieldErrors: result.errors },
      { status: 400 },
    );
  }

  try {
    const source = request.headers.get("referer") ?? "";
    await createPilotRequest(result.value, source);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof FeatureNotSetUpError) {
      return NextResponse.json(
        {
          error:
            "Pilot requests are temporarily unavailable. Please email us instead and we'll get back to you.",
        },
        { status: 503 },
      );
    }
    console.error("[seniors] pilot request failed", error);
    return NextResponse.json({ error: "Could not send your request. Please try again." }, { status: 500 });
  }
}
