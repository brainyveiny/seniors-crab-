import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getTenantRetentionPolicy } from "@/infrastructure/seniors/guardian-consent";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

function clampDays(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;
  const policy = await getTenantRetentionPolicy(auth.tenantId);
  return NextResponse.json({ policy }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const body = await readSeniorsJsonObject(request);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const current = await getTenantRetentionPolicy(auth.tenantId);
  const next = {
    academicDays: clampDays(body.academicDays, current.academicDays, 30, 3650),
    wellbeingDays: clampDays(body.wellbeingDays, current.wellbeingDays, 7, 365),
    aiDoubtDays: clampDays(body.aiDoubtDays, current.aiDoubtDays, 1, 365),
    mediaDays: clampDays(body.mediaDays, current.mediaDays, 30, 1825),
    deletionSlaDays: clampDays(body.deletionSlaDays, current.deletionSlaDays, 1, 90),
    legalHoldDefault:
      typeof body.legalHoldDefault === "boolean" ? body.legalHoldDefault : current.legalHoldDefault,
    noticeVersion:
      typeof body.noticeVersion === "string" && body.noticeVersion.trim()
        ? body.noticeVersion.trim().slice(0, 40)
        : current.noticeVersion,
  };

  const prisma = getPrismaClient();
  const saved = await prisma.seniorsRetentionPolicy.upsert({
    where: { tenantId: auth.tenantId },
    create: { tenantId: auth.tenantId, ...next, updatedBy: auth.session.userId },
    update: { ...next, updatedBy: auth.session.userId },
  });

  await prisma.seniorsAnalyticsEvent.create({
    data: {
      tenantId: auth.tenantId,
      eventType: "privacy.retention_policy.updated",
      userId: auth.session.userId,
      role: "school-admin",
      metadata: next,
    },
  });

  return NextResponse.json({ ok: true, policy: saved });
}
