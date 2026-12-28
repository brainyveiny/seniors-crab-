import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  loadStudentDashboard,
  loadStudentHomeDetails,
  loadStudentHomeEssentials,
} from "@/infrastructure/seniors/seniors-repository";
import { loadStudentTimetable } from "@/infrastructure/seniors/seniors-timetable";
import {
  loadStudentExamPrepData,
  loadStudentLearnData,
  loadStudentProgressData,
  loadStudentSchoolData,
} from "@/application/seniors/student-server";

type RouteContext = { params: Promise<{ slug: string }> };

const VIEWS = new Set([
  "home",
  "home-essentials",
  "home-details",
  "learn",
  "exam-prep",
  "school",
  "progress",
  "timetable",
]);

function serverTimingHeaders(authMs: number, dataMs: number) {
  return {
    "Server-Timing": `auth;dur=${authMs.toFixed(1)}, data;dur=${dataMs.toFixed(1)}`,
  };
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const authStart = performance.now();
  const auth = await requireStudentApi(request, slug);
  const authMs = performance.now() - authStart;
  if (isApiError(auth)) {
    auth.headers.set("Server-Timing", `auth;dur=${authMs.toFixed(1)}`);
    return auth;
  }

  const view = request.nextUrl.searchParams.get("view")?.trim() || "home";
  if (!VIEWS.has(view)) {
    return NextResponse.json({ error: "Unknown view" }, { status: 400 });
  }

  const dataStart = performance.now();
  try {
    const respond = (data: unknown) =>
      NextResponse.json(
        { ok: true, view, data },
        { headers: serverTimingHeaders(authMs, performance.now() - dataStart) },
      );

    if (view === "learn") return respond(await loadStudentLearnData(slug, auth));
    if (view === "exam-prep") {
      return respond(
        await loadStudentExamPrepData(slug, { tenantId: auth.tenantId, studentId: auth.session.userId }),
      );
    }
    if (view === "school") return respond({ announcements: await loadStudentSchoolData(slug, auth) });
    if (view === "progress") return respond(await loadStudentProgressData(slug, auth));
    if (view === "timetable") {
      return respond(await loadStudentTimetable(auth.tenantId, auth.session.userId));
    }
    if (view === "home-essentials") {
      return respond(
        await loadStudentHomeEssentials(slug, auth.tenantId, auth.session.userId, auth.session.fullName),
      );
    }
    if (view === "home-details") {
      return respond(await loadStudentHomeDetails(auth.tenantId, auth.session.userId));
    }

    return respond(
      await loadStudentDashboard(slug, auth.tenantId, auth.session.userId, auth.session.fullName),
    );
  } catch (error) {
    console.error("[page] student request failed", error instanceof Error ? error.name : "UnknownError");
    const message = "Could not load this page. Please try again.";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: serverTimingHeaders(authMs, performance.now() - dataStart) },
    );
  }
}
