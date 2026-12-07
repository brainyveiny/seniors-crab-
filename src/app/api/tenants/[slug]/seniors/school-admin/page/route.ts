import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  loadSchoolAdminDashboard,
  loadSchoolAdminSection,
} from "@/application/seniors/role-server";

import { isSeniorsCalendarDate } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

const SECTIONS = [
  "teachers",
  "students",
  "attendance",
  "parent-services",
  "enquiries",
  "parents",
  "classes",
  "exams",
  "timetable",
  "content",
  "announcements",
  "classwork",
  "settings",
] as const;

type Section = (typeof SECTIONS)[number];

function isSection(value: string): value is Section {
  return (SECTIONS as readonly string[]).includes(value);
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const view = request.nextUrl.searchParams.get("view")?.trim() || "dashboard";

  const date = request.nextUrl.searchParams.get("date")?.trim() || undefined;
  if (view === "attendance" && date && !isSeniorsCalendarDate(date)) {
    return NextResponse.json({ error: "date must be a valid YYYY-MM-DD calendar date" }, { status: 400 });
  }

  try {
    if (view === "dashboard") {
      const data = await loadSchoolAdminDashboard(slug, auth);
      return NextResponse.json({ ok: true, view, data }, { headers: { "Cache-Control": "private, no-store" } });
    }

    if (!isSection(view)) {
      return NextResponse.json({ error: "Unknown view" }, { status: 400 });
    }

    const loaded = await loadSchoolAdminSection(slug, view, {
      classId: request.nextUrl.searchParams.get("classId")?.trim() || undefined,
      date,
      rosterPage: Number(request.nextUrl.searchParams.get("page") || "1"),
    }, auth);
    const { session: _session, ...data } = loaded as { session?: unknown } & Record<
      string,
      unknown
    >;
    return NextResponse.json({ ok: true, view, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to load school page" }, { status: 500 });
  }
}
