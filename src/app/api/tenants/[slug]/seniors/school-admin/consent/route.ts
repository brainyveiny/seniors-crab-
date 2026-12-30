import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  CONSENT_FEATURES,
  CURRENT_NOTICE_VERSION,
  isConsentFeature,
  sanitizeEvidenceRef,
} from "@/domain/seniors/guardian-consent";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

function csvCell(value: string): string {
  const s = String(value ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const [profiles, classes, consents, parentLinks] = await Promise.all([
    prisma.seniorsStudentProfile.findMany({
      where: { tenantId: auth.tenantId },
      select: { studentId: true, classId: true, rollNumber: true },
    }),
    prisma.seniorsClass.findMany({
      where: { tenantId: auth.tenantId },
      select: { id: true, name: true, section: true },
    }),
    prisma.seniorsGuardianConsent.findMany({
      where: { tenantId: auth.tenantId, status: "granted" },
      select: { studentId: true, feature: true, method: true, noticeVersion: true, grantedAt: true },
    }),
    prisma.seniorsParentChild.findMany({
      where: { tenantId: auth.tenantId },
      select: { studentId: true, parentId: true },
    }),
  ]);

  const studentIds = profiles.map((p) => p.studentId);
  const users = studentIds.length
    ? await prisma.platformUser.findMany({
        where: { tenantId: auth.tenantId, id: { in: studentIds } },
        select: { id: true, fullName: true },
      })
    : [];
  const nameMap = new Map(users.map((u) => [u.id, u.fullName]));
  const classMap = new Map(classes.map((c) => [c.id, `${c.name}${c.section ? ` ${c.section}` : ""}`]));
  const guardianMap = new Map<string, string[]>();
  for (const l of parentLinks) {
    const arr = guardianMap.get(l.studentId) ?? [];
    arr.push(l.parentId);
    guardianMap.set(l.studentId, arr);
  }

  const activeByStudent = new Map<string, Set<string>>();
  for (const c of consents) {
    const set = activeByStudent.get(c.studentId) ?? new Set<string>();
    set.add(c.feature);
    activeByStudent.set(c.studentId, set);
  }

  const byFeature: Record<string, number> = {};
  for (const f of CONSENT_FEATURES) byFeature[f] = 0;

  const missingCore: Array<{
    studentId: string;
    studentName: string;
    className: string;
    rollNumber: string;
    linkedGuardianIds: string[];
  }> = [];

  for (const p of profiles) {
    const granted = activeByStudent.get(p.studentId) ?? new Set<string>();
    for (const f of CONSENT_FEATURES) {
      if (granted.has(f)) byFeature[f] += 1;
    }
    if (!granted.has("core_academic")) {
      missingCore.push({
        studentId: p.studentId,
        studentName: nameMap.get(p.studentId) ?? "Student",
        className: classMap.get(p.classId) ?? "",
        rollNumber: p.rollNumber || "",
        linkedGuardianIds: guardianMap.get(p.studentId) ?? [],
      });
    }
  }

  if (request.nextUrl.searchParams.get("format") === "csv") {
    const header = ["Student", "Class", "Roll", ...CONSENT_FEATURES].map(csvCell).join(",");
    const lines = profiles.map((p) => {
      const granted = activeByStudent.get(p.studentId) ?? new Set<string>();
      return [
        nameMap.get(p.studentId) ?? "Student",
        classMap.get(p.classId) ?? "",
        p.rollNumber || "",
        ...CONSENT_FEATURES.map((f) => (granted.has(f) ? "granted" : "missing")),
      ]
        .map(csvCell)
        .join(",");
    });
    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="seniors-consent-coverage.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json(
    {
      noticeVersion: CURRENT_NOTICE_VERSION,
      totalStudents: profiles.length,
      byFeature,
      missingCoreCount: missingCore.length,
      missingCore,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * School-assisted paper consent recording.
 * Strict DPDP guard: school admin CANNOT grant on a parent's behalf without:
 * - verified SeniorsParentChild link for (tenantId, guardianId, studentId)
 * - non-empty evidenceRef (paper form binder/serial ID — never raw documents)
 * - explicit secondConfirmation: true
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const body = await readSeniorsJsonObject(request);
  const studentId = typeof body?.studentId === "string" ? body.studentId.trim() : "";
  const guardianId = typeof body?.guardianId === "string" ? body.guardianId.trim() : "";
  const feature = body?.feature;
  const noticeVersion =
    typeof body?.noticeVersion === "string" && body.noticeVersion.trim()
      ? body.noticeVersion.trim().slice(0, 40)
      : CURRENT_NOTICE_VERSION;
  const evidenceRef = sanitizeEvidenceRef(body?.evidenceRef);
  const secondConfirmation = body?.secondConfirmation === true;

  if (!studentId || !guardianId || !isConsentFeature(feature)) {
    return NextResponse.json({ error: "studentId, guardianId, and valid feature are required" }, { status: 400 });
  }
  if (!evidenceRef) {
    return NextResponse.json(
      { error: "Paper consent requires a non-empty evidenceRef (form binder/serial reference)." },
      { status: 400 },
    );
  }
  if (!secondConfirmation) {
    return NextResponse.json(
      { error: "Second confirmation is required to record paper-based guardian consent." },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  const link = await prisma.seniorsParentChild.findFirst({
    where: { tenantId: auth.tenantId, studentId, parentId: guardianId },
    select: { id: true },
  });
  if (!link) {
    return NextResponse.json(
      { error: "Guardian is not verified/linked to this student." },
      { status: 403 },
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.seniorsGuardianConsent.findFirst({
      where: { tenantId: auth.tenantId, studentId, guardianId, feature, status: "granted" },
      select: { id: true },
    });
    if (existing) return existing;

    const created = await tx.seniorsGuardianConsent.create({
      data: {
        tenantId: auth.tenantId,
        studentId,
        guardianId,
        feature,
        status: "granted",
        noticeVersion,
        grantedAt: new Date(),
        method: "school_assisted_paper_recorded",
        recordedBy: auth.session.userId,
        evidenceRef,
      },
      select: { id: true },
    });
    await tx.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "consent.paper_recorded",
        userId: auth.session.userId,
        role: "school-admin",
        metadata: {
          studentId,
          guardianId,
          feature,
          noticeVersion,
          evidenceRef,
          method: "school_assisted_paper_recorded",
        },
      },
    });
    return created;
  });

  return NextResponse.json({ ok: true, id: result.id, status: "granted", method: "school_assisted_paper_recorded" });
}
