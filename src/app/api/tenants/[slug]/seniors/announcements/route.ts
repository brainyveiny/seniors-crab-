import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  getFreshTeacherAssignmentScope,
  requireSchoolAdminApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { teacherCanViewAnnouncement } from "@/infrastructure/seniors/seniors-announcement-audience";
import { createAnnouncement } from "@/infrastructure/seniors/seniors-mutations";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import type { AuthSession } from "@/infrastructure/auth/session";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

async function requireAnnouncementPublisher(
  request: NextRequest,
  slug: string,
): Promise<
  | { session: AuthSession; tenantId: string; source: "school" | "teacher" }
  | NextResponse
> {
  const teacher = await requireTeacherApi(request, slug);
  if (!isApiError(teacher)) {
    return { ...teacher, source: "teacher" };
  }
  const admin = await requireSchoolAdminApi(request, slug);
  if (!isApiError(admin)) {
    return { ...admin, source: "school" };
  }
  return admin;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireAnnouncementPublisher(request, slug);
  if (auth instanceof NextResponse) return auth;

  const prisma = getPrismaClient();
  const announcements = await prisma.seniorsAnnouncement.findMany({
    where: { tenantId: auth.tenantId, source: auth.source },
    orderBy: { publishedAt: "desc" },
  });
  if (auth.source === "school") return NextResponse.json({ announcements });
  const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
  const roster = await prisma.seniorsStudentProfile.findMany({
    where: { tenantId: auth.tenantId, classId: { in: scope.classIds }, student: { tenantId: auth.tenantId, userType: "student" } },
    select: { studentId: true },
  });
  const students = new Set(roster.map((row) => row.studentId));
  return NextResponse.json({ announcements: announcements.filter((post) => teacherCanViewAnnouncement(post, scope.classIds, students)) },
    { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireAnnouncementPublisher(request, slug);
  if (auth instanceof NextResponse) return auth;

  try {
    const body = (await request.json()) as {
      title?: string;
      body?: string;
      audienceType?: "all" | "roles" | "people";
      audienceRoles?: string[];
      targetClassIds?: string[];
      targetUserIds?: string[];
    };
    if (!body.title?.trim() || !body.body?.trim()) {
      return NextResponse.json({ error: "title and body are required" }, { status: 400 });
    }
    if (auth.source === "teacher") {
      const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
      const ids = (value: unknown) => Array.isArray(value)
        ? [...new Set(value.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean))]
        : [];
      if (body.audienceType === "people") {
        const targetUserIds = ids(body.targetUserIds);
        const allowed = await getPrismaClient().seniorsStudentProfile.findMany({
          where: { tenantId: auth.tenantId, studentId: { in: targetUserIds }, classId: { in: scope.classIds },
            student: { tenantId: auth.tenantId, userType: "student" }, class: { tenantId: auth.tenantId } },
          select: { studentId: true },
        });
        if (!targetUserIds.length || new Set(allowed.map((row) => row.studentId)).size !== targetUserIds.length) {
          return NextResponse.json({ error: "Choose students in your assigned classes." }, { status: 403 });
        }
        body.targetUserIds = targetUserIds;
      } else {
        const targetClassIds = ids(body.targetClassIds);
        if (!targetClassIds.length || targetClassIds.some((id) => !scope.classIds.includes(id))) {
          return NextResponse.json({ error: "Choose at least one class you teach." }, { status: 403 });
        }
        body.targetClassIds = targetClassIds;
      }
    }
    const announcement = await createAnnouncement(auth.tenantId, {
      title: body.title,
      body: body.body,
      createdByName: auth.session.fullName,
      source: auth.source,
      ...(auth.source === "school"
        ? {
            audienceType: body.audienceType,
            audienceRoles: body.audienceRoles,
            targetClassIds: body.targetClassIds,
            targetUserIds: body.targetUserIds,
          }
        : {
            audienceType: body.audienceType === "people" ? "people" : "roles",
            audienceRoles: ["student"],
            targetClassIds:
              body.audienceType === "people" ? [] : body.targetClassIds ?? [],
            targetUserIds:
              body.audienceType === "people" ? body.targetUserIds ?? [] : [],
          }),
    });
    revalidateSeniorsDashboards(auth.tenantId);
    return NextResponse.json({ ok: true, announcement }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to publish announcement" }, { status: 500 });
  }
}
