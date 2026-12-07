import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import {
  getFreshTeacherAssignmentScope, isApiError, requireSchoolAdminApi, requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };
const headers = { "Cache-Control": "private, no-store" };
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });
const cutoff = () => new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

async function staffScope(request: NextRequest, slug: string) {
  const admin = await requireSchoolAdminApi(request, slug);
  if (!isApiError(admin)) {
    return { tenantId: admin.tenantId, actorId: admin.session.userId, role: "school-admin" as const, classIds: null };
  }
  const teacher = await requireTeacherApi(request, slug);
  if (isApiError(teacher)) return teacher;
  const scope = await getFreshTeacherAssignmentScope(teacher.tenantId, teacher.session.userId);
  return { tenantId: teacher.tenantId, actorId: teacher.session.userId, role: "teacher" as const, classIds: scope.classIds };
}

function visibleStudents(tenantId: string, classIds: string[] | null): Prisma.PlatformUserWhereInput {
  return {
    tenantId, userType: "student",
    ...(classIds === null ? {} : {
      seniorsStudentProfile: { tenantId, classId: { in: classIds }, class: { tenantId } },
    }),
  };
}

function sharedPulse(tenantId: string, studentIds: string[]): Prisma.SeniorsAnalyticsEventWhereInput {
  return {
    tenantId, role: "student", eventType: "wellbeing_pulse",
    createdAt: { gte: cutoff() }, userId: { in: studentIds },
    metadata: { path: ["shareWithSchool"], equals: true },
  };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const scope = await staffScope(request, (await context.params).slug);
    if (scope instanceof NextResponse) return scope;
    const counts = { calm: 0, focused: 0, tired: 0, stressed: 0 };
    const empty = () => json({ counts, totalCheckins: 0, alerts: [] });
    if (scope.classIds !== null && scope.classIds.length === 0) return empty();
    const prisma = getPrismaClient();
    const students = await prisma.platformUser.findMany({
      where: visibleStudents(scope.tenantId, scope.classIds),
      select: { id: true, fullName: true, seniorsStudentProfile: { select: { class: { select: { name: true } } } } },
    });
    if (students.length === 0) return empty();
    const directory = new Map(students.map((student) => [student.id, student]));
    const pulses = await prisma.seniorsAnalyticsEvent.findMany({
      where: sharedPulse(scope.tenantId, [...directory.keys()]),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 300,
      select: { id: true, userId: true, createdAt: true, metadata: true },
    });
    const alerts = pulses.flatMap((row) => {
      const meta = row.metadata;
      const mood = meta && typeof meta === "object" && !Array.isArray(meta) ? meta.mood : null;
      if (typeof mood === "string" && Object.hasOwn(counts, mood)) counts[mood as keyof typeof counts]++;
      const student = row.userId ? directory.get(row.userId) : null;
      if (mood !== "stressed" || !student) return [];
      return [{
        id: row.id, studentName: student.fullName, className: student.seniorsStudentProfile?.class.name ?? "",
        kind: "stressed" as const, createdAt: row.createdAt.toISOString(),
      }];
    }).slice(0, 40);
    const followups = alerts.length ? await prisma.seniorsAnalyticsEvent.findMany({
      where: {
        tenantId: scope.tenantId, eventType: "wellbeing_followup",
        OR: alerts.map(({ id }) => ({ metadata: { path: ["eventId"], equals: id } })),
      },
      select: { metadata: true },
      take: 300,
    }) : [];
    const followed = new Set(followups.flatMap(({ metadata }) =>
      metadata && typeof metadata === "object" && !Array.isArray(metadata) &&
        typeof metadata.eventId === "string" ? [metadata.eventId] : [],
    ));
    return json({ counts, totalCheckins: pulses.length, alerts: alerts.map((row) => ({
      ...row, followedUp: followed.has(row.id),
    })) });
  } catch {
    return json({ error: "Could not load shared check-ins" }, 503);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const scope = await staffScope(request, (await context.params).slug);
    if (scope instanceof NextResponse) return scope;
    const body = await readSeniorsJsonObject(request);
    const id = typeof body?.eventId === "string" ? body.eventId.trim() : "";
    if (!id || id.length > 128) return json({ error: "Invalid check-in" }, 400);
    if (scope.classIds !== null && !scope.classIds.length) return json({ error: "Shared check-in not found" }, 404);
    const ok = await getPrismaClient().$transaction(async (tx) => {
      const target = await tx.seniorsAnalyticsEvent.findFirst({
        where: {
          id, tenantId: scope.tenantId, role: "student", eventType: "wellbeing_pulse", createdAt: { gte: cutoff() },
          AND: [
            { metadata: { path: ["shareWithSchool"], equals: true } },
            { metadata: { path: ["mood"], equals: "stressed" } },
          ],
        },
        select: { userId: true },
      });
      if (!target?.userId) return false;
      const student = await tx.platformUser.findFirst({
        where: { ...visibleStudents(scope.tenantId, scope.classIds), id: target.userId }, select: { id: true },
      });
      if (!student) return false;
      const existing = await tx.seniorsAnalyticsEvent.findFirst({
        where: {
          tenantId: scope.tenantId, eventType: "wellbeing_followup", metadata: { path: ["eventId"], equals: id },
        },
        select: { id: true },
      });
      if (!existing) {
        await tx.seniorsAnalyticsEvent.create({ data: {
          tenantId: scope.tenantId, userId: scope.actorId, role: scope.role,
          eventType: "wellbeing_followup", metadata: { eventId: id },
        } });
      }
      return true;
    }, { isolationLevel: "Serializable" });
    return ok ? json({ ok: true }) : json({ error: "Shared check-in not found" }, 404);
  } catch {
    return json({ error: "Could not record follow-up" }, 503);
  }
}
