import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireSeniorsPortalApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { BriefInputError, BriefNotSetUpError } from "@/infrastructure/seniors/seniors-brief";

export const BRIEF_AUTHOR_ROLES = new Set(["teacher", "school-admin"]);

/** Any portal session for this school; `?role=` picks which cookie wins. */
export async function requireBriefReader(request: NextRequest, slug: string) {
  const role = request.nextUrl.searchParams.get("role");
  const auth = await requireSeniorsPortalApi(request, slug, role);
  if (isApiError(auth)) return auth;
  return { ...auth, isAuthor: BRIEF_AUTHOR_ROLES.has(auth.session.role) };
}

export async function requireBriefAuthor(request: NextRequest, slug: string) {
  const auth = await requireBriefReader(request, slug);
  if (auth instanceof NextResponse) return auth;
  if (!auth.isAuthor) {
    return NextResponse.json({ error: "Only teachers and school admins can write Brief articles" }, { status: 403 });
  }
  return auth;
}

export function briefErrorResponse(error: unknown, fallback: string) {
  if (error instanceof BriefNotSetUpError) {
    return NextResponse.json({ error: error.message, setupRequired: true }, { status: 503 });
  }
  if (error instanceof BriefInputError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[seniors/brief]", error instanceof Error ? error.name : "UnknownError");
  return NextResponse.json({ error: fallback }, { status: 500 });
}
