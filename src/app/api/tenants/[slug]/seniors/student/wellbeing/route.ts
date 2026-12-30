import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };
const headers = { "Cache-Control": "private, no-store" };
const validMoods = new Set(["calm", "focused", "tired", "stressed"]);
const dayKey = (time: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(time);

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;
  try {
    const rows = await getPrismaClient().seniorsAnalyticsEvent.findMany({
      where: {
        tenantId: auth.tenantId, userId: auth.session.userId, role: "student", eventType: "wellbeing_pulse",
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
      select: { id: true, metadata: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 14,
    });
    const entries = rows.flatMap((row) => {
      const value = row.metadata;
      const mood = value && typeof value === "object" && !Array.isArray(value) ? value.mood : null;
      if (typeof mood !== "string" || !validMoods.has(mood)) return [];
      return [{ id: row.id, mood, createdAt: row.createdAt.toISOString() }];
    });
    const today = dayKey(new Date());
    return NextResponse.json({
      todayEntry: entries.find((entry) => dayKey(new Date(entry.createdAt)) === today) ?? null,
      recent: entries.slice(0, 7),
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Could not load check-ins" }, { status: 503, headers });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;
  const limited = await enforceDistributedRateLimit(
    [{ key: "wellbeing-pulse:" + auth.tenantId + ":" + auth.session.userId, maxRequests: 12, windowMs: 60 * 60 * 1000 }],
    "Too many check-ins. Try again later.",
  );
  if (limited) return limited;
  try {
    const body = await readSeniorsJsonObject(request);
    if (!body || typeof body.mood !== "string" || !validMoods.has(body.mood) ||
        (body.shareWithSchool !== undefined && typeof body.shareWithSchool !== "boolean")) {
      return NextResponse.json({ error: "Choose a valid mood and sharing preference" }, { status: 400, headers });
    }
    if (body.shareWithSchool === true) {
      const { requireGuardianConsent } = await import("@/infrastructure/seniors/guardian-consent");
      if (!(await requireGuardianConsent(auth.tenantId, auth.session.userId, "wellbeing_sharing"))) {
        return NextResponse.json(
          { error: "Guardian consent required to share mood check-ins with school", consentRequired: "wellbeing_sharing" },
          { status: 403, headers },
        );
      }
    }
    const mood = body.mood;
    const created = await getPrismaClient().seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId, userId: auth.session.userId, role: "student", eventType: "wellbeing_pulse",
        // Do not store notes or use a check-in as a crisis alert.
        metadata: { mood, shareWithSchool: body.shareWithSchool === true },
      },
      select: { id: true, createdAt: true },
    });
    return NextResponse.json({ ok: true, entry: { id: created.id, mood, createdAt: created.createdAt.toISOString() } }, { headers });
  } catch {
    return NextResponse.json({ error: "Could not save check-in" }, { status: 503, headers });
  }
}
