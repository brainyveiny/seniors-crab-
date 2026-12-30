import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  CONSENT_FEATURES,
  CONSENT_FEATURE_NOTICES,
  CURRENT_NOTICE_VERSION,
  isConsentFeature,
} from "@/domain/seniors/guardian-consent";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireParentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };
const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireParentApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const links = await prisma.seniorsParentChild.findMany({
    where: { tenantId: auth.tenantId, parentId: auth.session.userId },
    select: {
      studentId: true,
      student: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  if (links.length === 0) {
    return NextResponse.json(
      { noticeVersion: CURRENT_NOTICE_VERSION, children: [], features: CONSENT_FEATURES.map((f) => CONSENT_FEATURE_NOTICES[f]), consents: [], history: [] },
      PRIVATE,
    );
  }

  const requestedChildId = request.nextUrl.searchParams.get("childId")?.trim() || "";
  const selected = requestedChildId
    ? links.find((l) => l.studentId === requestedChildId)
    : links[0];

  if (!selected) {
    return NextResponse.json({ error: "You can only manage consent for your linked child" }, { ...PRIVATE, status: 403 });
  }

  const rows = await prisma.seniorsGuardianConsent.findMany({
    where: { tenantId: auth.tenantId, studentId: selected.studentId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const activeByFeature: Record<string, { status: string; grantedAt: string; noticeVersion: string; method: string } | null> = {};
  for (const f of CONSENT_FEATURES) {
    const active = rows.find((r) => r.feature === f && r.status === "granted");
    activeByFeature[f] = active
      ? {
          status: active.status,
          grantedAt: active.grantedAt.toISOString(),
          noticeVersion: active.noticeVersion,
          method: active.method,
        }
      : null;
  }

  return NextResponse.json(
    {
      noticeVersion: CURRENT_NOTICE_VERSION,
      children: links.map((l) => ({ id: l.studentId, fullName: l.student.fullName })),
      selectedChild: { id: selected.studentId, fullName: selected.student.fullName },
      features: CONSENT_FEATURES.map((f) => CONSENT_FEATURE_NOTICES[f]),
      activeByFeature,
      history: rows.map((r) => ({
        id: r.id,
        feature: r.feature,
        status: r.status,
        noticeVersion: r.noticeVersion,
        method: r.method,
        grantedAt: r.grantedAt.toISOString(),
        withdrawnAt: r.withdrawnAt?.toISOString() ?? null,
        evidenceRef: r.evidenceRef,
      })),
    },
    PRIVATE,
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireParentApi(request, slug);
  if (isApiError(auth)) return auth;

  const body = await readSeniorsJsonObject(request);
  const childId = typeof body?.childId === "string" ? body.childId.trim() : "";
  const feature = body?.feature;
  const action = body?.action === "grant" ? "grant" : body?.action === "withdraw" ? "withdraw" : "";
  const noticeVersion =
    typeof body?.noticeVersion === "string" && body.noticeVersion.trim()
      ? body.noticeVersion.trim().slice(0, 40)
      : CURRENT_NOTICE_VERSION;

  if (!childId || !isConsentFeature(feature) || !action) {
    return NextResponse.json({ error: "childId, valid feature, and action ('grant' | 'withdraw') are required" }, { ...PRIVATE, status: 400 });
  }

  const prisma = getPrismaClient();
  const link = await prisma.seniorsParentChild.findFirst({
    where: { tenantId: auth.tenantId, parentId: auth.session.userId, studentId: childId },
    select: { id: true },
  });
  if (!link) {
    return NextResponse.json({ error: "You can only manage consent for your linked child" }, { ...PRIVATE, status: 403 });
  }

  const now = new Date();
  if (action === "grant") {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.seniorsGuardianConsent.findFirst({
        where: { tenantId: auth.tenantId, studentId: childId, guardianId: auth.session.userId, feature, status: "granted" },
        select: { id: true },
      });
      if (existing) return existing;
      const created = await tx.seniorsGuardianConsent.create({
        data: {
          tenantId: auth.tenantId,
          studentId: childId,
          guardianId: auth.session.userId,
          feature,
          status: "granted",
          noticeVersion,
          grantedAt: now,
          method: "parent_portal",
          recordedBy: auth.session.userId,
          evidenceRef: "",
        },
        select: { id: true },
      });
      await tx.seniorsAnalyticsEvent.create({
        data: {
          tenantId: auth.tenantId,
          eventType: "consent.granted",
          userId: auth.session.userId,
          role: "parent",
          metadata: { studentId: childId, feature, noticeVersion, method: "parent_portal" },
        },
      });
      return created;
    });
    return NextResponse.json({ ok: true, id: result.id, status: "granted", feature }, PRIVATE);
  }

  // Withdraw takes effect immediately at the server access boundary.
  const count = await prisma.$transaction(async (tx) => {
    const res = await tx.seniorsGuardianConsent.updateMany({
      where: {
        tenantId: auth.tenantId,
        studentId: childId,
        feature,
        status: "granted",
      },
      data: {
        status: "withdrawn",
        withdrawnAt: now,
      },
    });
    await tx.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "consent.withdrawn",
        userId: auth.session.userId,
        role: "parent",
        metadata: { studentId: childId, feature, noticeVersion, updatedCount: res.count },
      },
    });
    return res.count;
  });

  return NextResponse.json({ ok: true, status: "withdrawn", feature, updatedCount: count }, PRIVATE);
}
