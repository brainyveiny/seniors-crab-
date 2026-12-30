import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { buildStudentDataExport } from "@/infrastructure/seniors/guardian-consent";
import {
  isApiError,
  requireParentApi,
  requireSchoolAdminApi,
} from "@/infrastructure/seniors/seniors-api-auth";

type RouteContext = { params: Promise<{ slug: string }> };

/**
 * Student JSON data export for verified guardian (`?childId=...`) or
 * school admin (`?studentId=...`). Strictly scoped to the authenticated tenant.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const studentIdParam = request.nextUrl.searchParams.get("studentId")?.trim() || "";
  const childIdParam = request.nextUrl.searchParams.get("childId")?.trim() || "";

  // School admin export path
  if (studentIdParam) {
    const auth = await requireSchoolAdminApi(request, slug);
    if (isApiError(auth)) return auth;
    const prisma = getPrismaClient();
    const exists = await prisma.platformUser.findFirst({
      where: { tenantId: auth.tenantId, id: studentIdParam },
      select: { id: true },
    });
    if (!exists) {
      return NextResponse.json({ error: "Student not found in this school" }, { status: 404 });
    }
    const payload = await buildStudentDataExport(auth.tenantId, studentIdParam);
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "privacy.export.downloaded",
        userId: auth.session.userId,
        role: "school-admin",
        metadata: { studentId: studentIdParam },
      },
    });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="student-export-${studentIdParam}.json"`,
      },
    });
  }

  // Verified guardian export path
  const auth = await requireParentApi(request, slug);
  if (isApiError(auth)) return auth;
  if (!childIdParam) {
    return NextResponse.json({ error: "childId is required" }, { status: 400 });
  }
  const prisma = getPrismaClient();
  const link = await prisma.seniorsParentChild.findFirst({
    where: { tenantId: auth.tenantId, parentId: auth.session.userId, studentId: childIdParam },
    select: { id: true },
  });
  if (!link) {
    return NextResponse.json({ error: "You can only export data for your linked child" }, { status: 403 });
  }
  const payload = await buildStudentDataExport(auth.tenantId, childIdParam);
  await prisma.seniorsAnalyticsEvent.create({
    data: {
      tenantId: auth.tenantId,
      eventType: "privacy.export.downloaded",
      userId: auth.session.userId,
      role: "parent",
      metadata: { studentId: childIdParam },
    },
  });
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="child-export-${childIdParam}.json"`,
    },
  });
}
