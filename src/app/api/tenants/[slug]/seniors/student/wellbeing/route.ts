import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";

type RouteContext = { params: Promise<{ slug: string }> };

const VALID_MOODS = new Set(["calm", "focused", "tired", "stressed"]);

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await prisma.seniorsAnalyticsEvent.findMany({
    where: {
      tenantId: auth.tenantId,
      userId: auth.session.userId,
      eventType: "wellbeing_pulse",
      createdAt: { gte: sevenDaysAgo },
    },
    orderBy: { createdAt: "desc" },
    take: 14,
  });

  const todayKey = new Date().toISOString().slice(0, 10);
  const entries = rows.map((r) => {
    const meta = (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<
      string,
      unknown
    >;
    return {
      id: r.id,
      mood: typeof meta.mood === "string" ? meta.mood : "calm",
      note: typeof meta.note === "string" ? meta.note : "",
      createdAt: r.createdAt.toISOString(),
    };
  });

  const todayEntry = entries.find((e) => e.createdAt.slice(0, 10) === todayKey) ?? null;

  return NextResponse.json({
    todayEntry,
    recent: entries.slice(0, 7),
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = (await request.json()) as {
      mood?: string;
      note?: string;
    };
    const mood = typeof body.mood === "string" && VALID_MOODS.has(body.mood) ? body.mood : "calm";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 280) : "";

    const prisma = getPrismaClient();
    const created = await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "wellbeing_pulse",
        userId: auth.session.userId,
        role: "student",
        metadata: {
          mood,
          note,
          stressFlag: mood === "stressed",
        },
      },
    });

    return NextResponse.json({
      ok: true,
      entry: {
        id: created.id,
        mood,
        note,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save check-in" },
      { status: 500 },
    );
  }
}
