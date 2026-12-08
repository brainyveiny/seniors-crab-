import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireStudentApi,
  requireTeacherApi,
  getFreshTeacherAssignmentScope,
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
  const scope = role === "teacher" ? await getFreshTeacherAssignmentScope(tenantId, userId) : null;
  const profile = role === "student" ? await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId: userId, class: { tenantId } }, select: { classId: true },
  }) : null;
  const classIds = scope?.classIds ?? (profile?.classId ? [profile.classId] : []);
  const classes = scope ? await prisma.seniorsClass.findMany({
    where: { tenantId, id: { in: classIds } }, select: { id: true, name: true, section: true },
  }) : [];
  const pollRows = await prisma.seniorsAnalyticsEvent.findMany({
    where: { tenantId, eventType: "classroom_poll", OR: classIds.map((classId) => ({ metadata: { path: ["classId"], equals: classId } })) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const pollIds = pollRows.map((p) => p.id);
  const related = pollIds.map((pollId) => ({ metadata: { path: ["pollId"], equals: pollId } }));

  const [voteRows, closeRows] =
    pollIds.length > 0
      ? await Promise.all([
          prisma.seniorsAnalyticsEvent.findMany({
            where: { tenantId, eventType: "classroom_poll_vote", OR: related },
            orderBy: { createdAt: "asc" },
          }),
          prisma.seniorsAnalyticsEvent.findMany({
            where: { tenantId, eventType: "classroom_poll_close", OR: related },
            orderBy: { createdAt: "desc" },
          }),
        ])
      : [[], []];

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
      canClose: role === "teacher" && p.userId === userId,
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

  return NextResponse.json({ polls, role, classes }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  let body: {
    action?: "create" | "vote" | "close";
    question?: string;
    subject?: string;
    classId?: string;
    options?: string[];
    pollId?: string;
    optionIndex?: number;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const prisma = getPrismaClient();

  if (body.action === "create") {
    const auth = await requireTeacherApi(request, slug);
    if (isApiError(auth)) return auth;
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 400) : "";
    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    const options = Array.isArray(body.options)
      ? body.options
          .filter((o): o is string => typeof o === "string")
          .map((o) => o.trim().slice(0, 160))
          .filter(Boolean)
          .slice(0, 10)
      : [];
    if (!question || options.length < 2) {
      return NextResponse.json(
        { error: "Question and at least 2 options are required." },
        { status: 400 },
      );
    }
    return prisma.$transaction(async (tx) => {
      const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId, tx);
      if (!scope.classIds.includes(classId)) return NextResponse.json({ error: "Choose a class you teach." }, { status: 403 });
      const created = await tx.seniorsAnalyticsEvent.create({
        data: {
          tenantId: auth.tenantId,
          eventType: "classroom_poll",
          userId: auth.session.userId,
          role: "teacher",
          metadata: {
            question,
            classId,
            subject: (typeof body.subject === "string" ? body.subject.trim().slice(0, 120) : "") || "Class",
            options,
            createdByName: auth.session.fullName,
          },
        },
      });
      return NextResponse.json({ ok: true, id: created.id });
    }, { isolationLevel: "Serializable" });
  }

  if (body.action === "close") {
    const auth = await requireTeacherApi(request, slug);
    if (isApiError(auth)) return auth;
    const pollId = typeof body.pollId === "string" ? body.pollId.trim() : "";
    if (!pollId) return NextResponse.json({ error: "pollId required" }, { status: 400 });

    return await prisma.$transaction(async (tx) => {
      const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId, tx);
      const rows = await tx.$queryRaw<{ id: string; metadata: unknown }[]>`
        SELECT id, metadata FROM "SeniorsAnalyticsEvent"
        WHERE id = ${pollId} AND "tenantId" = ${auth.tenantId}
          AND "eventType" = 'classroom_poll' AND "userId" = ${auth.session.userId}
        FOR UPDATE
      `;
      const poll = rows[0];
      const classId = (poll?.metadata as { classId?: string } | null)?.classId;
      if (!poll || !classId || !scope.classIds.includes(classId)) {
        return NextResponse.json({ error: "Poll not found" }, { status: 404 });
      }

      const existingClose = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "SeniorsAnalyticsEvent"
        WHERE "tenantId" = ${auth.tenantId}
          AND "eventType" = 'classroom_poll_close'
          AND metadata->>'pollId' = ${pollId}
        LIMIT 1
      `;
      if (existingClose.length === 0) {
        await tx.seniorsAnalyticsEvent.create({
          data: {
            tenantId: auth.tenantId,
            eventType: "classroom_poll_close",
            userId: auth.session.userId,
            role: "teacher",
            metadata: { pollId },
          },
        });
      }
      return NextResponse.json({ ok: true });
    });
  }

  // Student vote
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;
  const pollId = typeof body.pollId === "string" ? body.pollId.trim() : "";
  if (!pollId || typeof body.optionIndex !== "number" || !Number.isInteger(body.optionIndex)) {
    return NextResponse.json({ error: "pollId and integer optionIndex required" }, { status: 400 });
  }
  const optionIndex = body.optionIndex;

  const outcome = await prisma.$transaction(async (tx) => {
    const pollRows = await tx.$queryRaw<{ id: string; metadata: unknown }[]>`
      SELECT id, metadata FROM "SeniorsAnalyticsEvent"
      WHERE id = ${pollId}
        AND "tenantId" = ${auth.tenantId}
        AND "eventType" = 'classroom_poll'
      LIMIT 1
      FOR UPDATE
    `;
    const poll = pollRows[0];
    if (!poll) {
      return { status: 404 as const, error: "Poll not found" };
    }

    const meta = (poll.metadata && typeof poll.metadata === "object" ? poll.metadata : {}) as Record<string, unknown>;
    const classId = typeof meta.classId === "string" ? meta.classId : "";
    const profile = classId ? await tx.seniorsStudentProfile.findFirst({
      where: { tenantId: auth.tenantId, studentId: auth.session.userId, classId, class: { tenantId: auth.tenantId } },
      select: { id: true },
    }) : null;
    if (!profile) return { status: 404 as const, error: "Poll not found" };
    const options = Array.isArray(meta.options) ? meta.options : [];
    if (optionIndex < 0 || optionIndex >= options.length) {
      return { status: 400 as const, error: "Invalid poll option" };
    }

    const closed = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "SeniorsAnalyticsEvent"
      WHERE "tenantId" = ${auth.tenantId}
        AND "eventType" = 'classroom_poll_close'
        AND metadata->>'pollId' = ${pollId}
      LIMIT 1
    `;
    if (closed.length > 0) {
      return { status: 409 as const, error: "This poll is closed" };
    }

    const existingVote = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "SeniorsAnalyticsEvent"
      WHERE "tenantId" = ${auth.tenantId}
        AND "eventType" = 'classroom_poll_vote'
        AND "userId" = ${auth.session.userId}
        AND metadata->>'pollId' = ${pollId}
      LIMIT 1
    `;
    if (existingVote.length > 0) {
      return { status: 409 as const, error: "You have already voted in this poll" };
    }

    await tx.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "classroom_poll_vote",
        userId: auth.session.userId,
        role: "student",
        metadata: {
          pollId,
          optionIndex,
        },
      },
    });
    return { status: 200 as const };
  });

  if (outcome.status !== 200) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return NextResponse.json({ ok: true });
}
