import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  loadTeacherAnnouncementsData,
  loadTeacherAssignmentsData,
  loadTeacherAttendanceData,
  loadTeacherClassworkData,
  loadTeacherContentData,
  loadTeacherDashboard,
  loadTeacherQuizzesData,
  loadTeacherStudentsData,
} from "@/application/seniors/role-server";

import { isSeniorsCalendarDate } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

const VIEWS = new Set([
  "dashboard",
  "content",
  "assignments",
  "quizzes",
  "classwork",
  "attendance",
  "announcements",
  "students",
]);

/**
 * Lightweight JSON for teacher portal tabs.
 * Browser keeps an in-memory cache so sidebar clicks do not re-hit the DB.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;

  const view = request.nextUrl.searchParams.get("view")?.trim() || "dashboard";
  if (!VIEWS.has(view)) {
    return NextResponse.json({ error: "Unknown view" }, { status: 400 });
  }

  const date = request.nextUrl.searchParams.get("date")?.trim() || undefined;
  if (view === "attendance" && date && !isSeniorsCalendarDate(date)) {
    return NextResponse.json({ error: "date must be a valid YYYY-MM-DD calendar date" }, { status: 400 });
  }

  try {
    const classId = request.nextUrl.searchParams.get("classId")?.trim() || null;
    const data =
      view === "dashboard"
        ? await loadTeacherDashboard(slug, classId, auth)
        : view === "content"
          ? await loadTeacherContentData(slug, auth)
          : view === "assignments"
            ? await loadTeacherAssignmentsData(slug, auth)
            : view === "quizzes"
              ? await loadTeacherQuizzesData(slug, auth)
              : view === "classwork"
                ? await loadTeacherClassworkData(slug, auth)
                : view === "announcements"
                  ? await loadTeacherAnnouncementsData(slug, auth)
                  : view === "attendance"
                    ? await loadTeacherAttendanceData(slug, {
                        classId: classId ?? undefined,
                        date: date ?? undefined,
                      }, auth)
                    : await loadTeacherStudentsData(slug, auth);

    // Drop JWT session blob -clients only need display fields where applicable
    const { session, ...rest } = data as { session?: { fullName?: string } } & Record<
      string,
      unknown
    >;
    return NextResponse.json({
      ok: true,
      view,
      data: {
        ...rest,
        ...(view === "dashboard"
          ? { session: { fullName: session?.fullName ?? "Teacher" } }
          : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to load teacher page" }, { status: 500 });
  }
}
