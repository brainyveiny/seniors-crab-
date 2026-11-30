import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireStudentApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  let tenantId = "";
  let userId = "";
  let role: "teacher" | "student" = "student";

  const teacher = await requireTeacherApi(request, slug);
  if (!isApiError(teacher)) {
    tenantId = teacher.tenantId;
    userId = teacher.session.userId;
    role = "teacher";
  } else {
    const student = await requireStudentApi(request, slug);
    if (isApiError(student)) return student;
    tenantId = student.tenantId;
    userId = student.session.userId;
    role = "student";
  }

  const prisma = getPrismaClient();
  const [pollRows, voteRows, closeRows] = await Promise.all([
    prisma.seniorsAnalyticsEvent.findMany({
      where: { tenantId, eventType: "classroom_poll" },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: { tenantId, eventType: "classroom_poll_vote" },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: { tenantId, eventType: "classroom_poll_close" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const closedIds = new Set(
    closeRows
      .map((r) => {
        const m = (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<string, unknown>;
        return typeof m.pollId === "string" ? m.pollId : "";
      })
      .filter(Boolean),
  );

  const polls = pollRows.map((p) => {
    const m = (p.metadata && typeof p.metadata === "object" ? p.metadata : {}) as Record<string, unknown>;
    const options = Array.isArray(m.options) ? (m.options as string[]) : [];
    const counts = options.map(() => 0);
    let myVote: number | null = null;
    const seenVoters = new Set<string>();

    for (const v of voteRows) {
      const vm = (v.metadata && typeof v.metadata === "object" ? v.metadata : {}) as Record<string, unknown>;
      if (vm.pollId !== p.id) continue;
      const voterKey = v.userId ?? v.id;
      if (seenVoters.has(voterKey)) continue;
      seenVoters.add(voterKey);
      const optIdx = typeof vm.optionIndex === "number" ? vm.optionIndex : -1;
      if (optIdx >= 0 && optIdx < counts.length) {
        counts[optIdx] += 1;
      }
      if (v.userId === userId) {
        myVote = optIdx;
      }
    }

    return {
      id: p.id,
      question: typeof m.question === "string" ? m.question : "Quick Poll",
      subject: typeof m.subject === "string" ? m.subject : "Class",
      options,
      counts,
      totalVotes: counts.reduce((a, b) => a + b, 0),
      isClosed: closedIds.has(p.id),
      myVote,
      createdByName: typeof m.createdByName === "string" ? m.createdByName : "Teacher",
      createdAt: p.createdAt.toISOString(),
    };
  });

  return NextResponse.json({ polls, role });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const body = (await request.json()) as {
    action?: "create" | "vote" | "close";
    question?: string;
    subject?: string;
    options?: string[];
    pollId?: string;
    optionIndex?: number;
  };

  const prisma = getPrismaClient();

  if (body.action === "create") {
    const auth = await requireTeacherApi(request, slug);
    if (isApiError(auth)) return auth;
    const question = (body.question ?? "").trim();
    const options = (body.options ?? []).map((o) => o.trim()).filter(Boolean);
    if (!question || options.length < 2) {
      return NextResponse.json(
        { error: "Question and at least 2 options are required." },
        { status: 400 },
      );
    }
    const created = await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "classroom_poll",
        userId: auth.session.userId,
        role: "teacher",
        metadata: {
          question,
          subject: (body.subject ?? "Class").trim(),
          options,
          createdByName: auth.session.fullName,
        },
      },
    });
    return NextResponse.json({ ok: true, id: created.id });
  }

  if (body.action === "close") {
    const auth = await requireTeacherApi(request, slug);
    if (isApiError(auth)) return auth;
    if (!body.pollId) return NextResponse.json({ error: "pollId required" }, { status: 400 });
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "classroom_poll_close",
        userId: auth.session.userId,
        role: "teacher",
        metadata: { pollId: body.pollId },
      },
    });
    return NextResponse.json({ ok: true });
  }

  // Student vote
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;
  if (!body.pollId || typeof body.optionIndex !== "number") {
    return NextResponse.json({ error: "pollId and optionIndex required" }, { status: 400 });
  }
  await prisma.seniorsAnalyticsEvent.create({
    data: {
      tenantId: auth.tenantId,
      eventType: "classroom_poll_vote",
      userId: auth.session.userId,
      role: "student",
      metadata: {
        pollId: body.pollId,
        optionIndex: body.optionIndex,
      },
    },
  });
  return NextResponse.json({ ok: true });
}
