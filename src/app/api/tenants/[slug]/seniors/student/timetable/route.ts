import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  clearPersonalTimetable,
  copySchoolTimetableToPersonal,
  deletePersonalTimetableSlot,
  loadStudentTimetable,
  upsertPersonalTimetableSlot,
} from "@/infrastructure/seniors/seniors-timetable";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const data = await loadStudentTimetable(auth.tenantId, auth.session.userId);
  return NextResponse.json({ ok: true, data });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      action?: string;
      id?: string;
      dayOfWeek?: number;
      periodIndex?: number;
      startTime?: string;
      endTime?: string;
      subjectName?: string;
      teacherName?: string;
      room?: string;
      note?: string;
      isBreak?: boolean;
    };

    if (!body || typeof body !== "object" || Array.isArray(body) ||
        (body.action !== undefined && !["copy-school", "delete", "clear-all", "upsert"].includes(body.action)) ||
        ["id", "startTime", "endTime", "subjectName", "teacherName", "room", "note"].some(
          (key) => { const value = (body as Record<string, unknown>)[key]; return value !== undefined && typeof value !== "string"; },
        ) ||
        (body.isBreak !== undefined && typeof body.isBreak !== "boolean") ||
        (body.dayOfWeek !== undefined && typeof body.dayOfWeek !== "number") ||
        (body.periodIndex !== undefined && typeof body.periodIndex !== "number")) {
      return NextResponse.json({ error: "Invalid timetable request." }, { status: 400 });
    }

    if (body.action === "copy-school") {
      const personalPeriods = await copySchoolTimetableToPersonal(
        auth.tenantId,
        auth.session.userId,
      );
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, personalPeriods });
    }

    if (body.action === "delete") {
      if (!body.id) {
        return NextResponse.json({ error: "Slot id required" }, { status: 400 });
      }
      await deletePersonalTimetableSlot(auth.tenantId, auth.session.userId, body.id);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "clear-all") {
      await clearPersonalTimetable(auth.tenantId, auth.session.userId);
      revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true });
    }

    if (body.dayOfWeek == null || !body.startTime || !body.endTime) {
      return NextResponse.json({ error: "Missing slot fields" }, { status: 400 });
    }

    const slot = await upsertPersonalTimetableSlot(auth.tenantId, auth.session.userId, {
      id: body.id,
      dayOfWeek: Number(body.dayOfWeek),
      periodIndex: body.periodIndex != null ? Number(body.periodIndex) : undefined,
      startTime: String(body.startTime),
      endTime: String(body.endTime),
      subjectName: String(body.subjectName ?? ""),
      teacherName: body.teacherName,
      room: body.room,
      note: body.note,
      isBreak: body.isBreak,
    });
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, slot });
  } catch (error) {
    const inputErrors = new Set([
      "Time must be HH:MM", "Invalid time", "dayOfWeek must be 1–7",
      "End time must be after start time", "Invalid timetable period",
      "Slot not found", "Class not assigned", "Your school has not published a timetable to copy.",
    ]);
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid timetable request." }, { status: 400 });
    }
    if (error instanceof Error && error.message === "A slot already exists at this time") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error && inputErrors.has(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[student timetable] save failed", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Could not save timetable. Please try again." }, { status: 500 });
  }
}
