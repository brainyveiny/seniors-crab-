import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getFreshTeacherAssignmentScope,
  isApiError,
  requireSchoolAdminApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  let tenantId = "";
  let actorId = "";
  let actorRole: "school-admin" | "teacher" = "teacher";

  const admin = await requireSchoolAdminApi(request, slug);
  if (!isApiError(admin)) {
    tenantId = admin.tenantId;
    actorId = admin.session.userId;
    actorRole = "school-admin";
  } else {
    const teacher = await requireTeacherApi(request, slug);
    if (isApiError(teacher)) return teacher;
    tenantId = teacher.tenantId;
    actorId = teacher.session.userId;
    actorRole = "teacher";
  }

  const prisma = getPrismaClient();
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [pulseRows, crisisRows, followupRows, teacherScope] = await Promise.all([
    prisma.seniorsAnalyticsEvent.findMany({
      where: {
        tenantId,
        eventType: "wellbeing_pulse",
        createdAt: { gte: fourteenDaysAgo },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: {
        tenantId,
        eventType: "wellbeing_crisis_support_shown",
        createdAt: { gte: fourteenDaysAgo },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: {
        tenantId,
        eventType: "wellbeing_followup",
        createdAt: { gte: fourteenDaysAgo },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    actorRole === "teacher"
      ? getFreshTeacherAssignmentScope(tenantId, actorId)
      : Promise.resolve(null),
  ]);

  const userIds = [
    ...new Set(
      [...pulseRows, ...crisisRows].map((r) => r.userId).filter((id): id is string => Boolean(id)),
    ),
  ];

  const users = userIds.length
    ? await prisma.platformUser.findMany({
        where: { tenantId, id: { in: userIds } },
        select: {
          id: true,
          fullName: true,
          seniorsStudentProfile: { select: { classId: true, class: { select: { name: true } } } },
        },
      })
    : [];

  const allowedUserIds = new Set<string>();
  const userMap = new Map<string, { name: string; className: string; classId: string | null }>();
  const restrictByClass = Boolean(actorRole === "teacher" && teacherScope?.hasAssignments);
  for (const u of users) {
    const classId = u.seniorsStudentProfile?.classId ?? null;
    if (
      !restrictByClass ||
      (teacherScope && classId && teacherScope.classIds.includes(classId))
    ) {
      allowedUserIds.add(u.id);
      userMap.set(u.id, {
        name: u.fullName,
        className: u.seniorsStudentProfile?.class?.name ?? "Student",
        classId,
      });
    }
  }

  const followedUpIds = new Set(
    followupRows
      .map((r) => {
        const m = (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<string, unknown>;
        return typeof m.eventId === "string" ? m.eventId : "";
      })
      .filter(Boolean),
  );

  const counts = { calm: 0, focused: 0, tired: 0, stressed: 0 };
  const alerts: {
    id: string;
    studentName: string;
    className: string;
    kind: "crisis_helpline" | "stressed";
    note: string;
    createdAt: string;
    followedUp: boolean;
  }[] = [];

  const scopedCrisisRows = restrictByClass
    ? crisisRows.filter((r) => Boolean(r.userId && allowedUserIds.has(r.userId)))
    : crisisRows;
  const scopedPulseRows = restrictByClass
    ? pulseRows.filter((r) => Boolean(r.userId && allowedUserIds.has(r.userId)))
    : pulseRows;

  for (const r of scopedCrisisRows) {
    const u = r.userId ? userMap.get(r.userId) : undefined;
    alerts.push({
      id: r.id,
      studentName: u?.name ?? "Student",
      className: u?.className ?? "",
      kind: "crisis_helpline",
      note: "Crisis helpline guidance was surfaced in Wellness Space (private chat hidden).",
      createdAt: r.createdAt.toISOString(),
      followedUp: followedUpIds.has(r.id),
    });
  }

  for (const r of scopedPulseRows) {
    const m = (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<string, unknown>;
    const mood = typeof m.mood === "string" ? m.mood : "calm";
    if (mood in counts) counts[mood as keyof typeof counts] += 1;

    if (mood === "stressed") {
      const u = r.userId ? userMap.get(r.userId) : undefined;
      alerts.push({
        id: r.id,
        studentName: u?.name ?? "Student",
        className: u?.className ?? "",
        kind: "stressed",
        note: typeof m.note === "string" ? m.note : "",
        createdAt: r.createdAt.toISOString(),
        followedUp: followedUpIds.has(r.id),
      });
    }
  }

  alerts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({
    counts,
    totalCheckins: scopedPulseRows.length,
    alerts: alerts.slice(0, 40),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  let tenantId = "";
  let actorId = "";
  let actorRole: "school-admin" | "teacher" = "teacher";

  const admin = await requireSchoolAdminApi(request, slug);
  if (!isApiError(admin)) {
    tenantId = admin.tenantId;
    actorId = admin.session.userId;
    actorRole = "school-admin";
  } else {
    const teacher = await requireTeacherApi(request, slug);
    if (isApiError(teacher)) return teacher;
    tenantId = teacher.tenantId;
    actorId = teacher.session.userId;
    actorRole = "teacher";
  }

  const body = (await request.json()) as { eventId?: string };
  if (!body.eventId) {
    return NextResponse.json({ error: "eventId is required" }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const targetEvent = await prisma.seniorsAnalyticsEvent.findFirst({
    where: {
      id: body.eventId,
      tenantId,
      eventType: { in: ["wellbeing_pulse", "wellbeing_crisis_support_shown"] },
    },
    select: { id: true, userId: true },
  });
  if (!targetEvent) {
    return NextResponse.json({ error: "Wellbeing alert not found" }, { status: 404 });
  }

  if (actorRole === "teacher") {
    const scope = await getFreshTeacherAssignmentScope(tenantId, actorId);
    if (scope.hasAssignments) {
      const studentProfile = targetEvent.userId
        ? await prisma.seniorsStudentProfile.findFirst({
            where: { tenantId, studentId: targetEvent.userId },
            select: { classId: true },
          })
        : null;
      if (!studentProfile?.classId || !scope.classIds.includes(studentProfile.classId)) {
        return NextResponse.json(
          { error: "You can only follow up on students in classes assigned to you." },
          { status: 403 },
        );
      }
    }
  }

  await prisma.seniorsAnalyticsEvent.create({
    data: {
      tenantId,
      eventType: "wellbeing_followup",
      userId: actorId,
      role: actorRole,
      metadata: { eventId: body.eventId },
    },
  });

  return NextResponse.json({ ok: true });
}
