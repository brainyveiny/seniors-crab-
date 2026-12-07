import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getFreshTeacherAssignmentScope,
  isApiError,
  requireStudentApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";

type RouteContext = { params: Promise<{ slug: string }> };

export type LabDefinition = {
  id: string;
  title: string;
  subject: string;
  steps: string[];
  rubric: { criterion: string; maxMarks: number }[];
  createdByName: string;
  createdAt: string;
};

export type LabSubmission = {
  id: string;
  labId: string;
  studentId: string;
  studentName: string;
  completedSteps: number[];
  observations: string;
  score: number | null;
  maxScore: number;
  teacherFeedback: string;
  submittedAt: string;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  let tenantId = "";
  let role: "teacher" | "student" = "student";
  let userId = "";

  const teacher = await requireTeacherApi(request, slug);
  if (!isApiError(teacher)) {
    tenantId = teacher.tenantId;
    role = "teacher";
    userId = teacher.session.userId;
  } else {
    const student = await requireStudentApi(request, slug);
    if (isApiError(student)) return student;
    tenantId = student.tenantId;
    role = "student";
    userId = student.session.userId;
  }

  const prisma = getPrismaClient();
  const [labRows, subRows, gradeRows, scope] = await Promise.all([
    prisma.seniorsAnalyticsEvent.findMany({
      where: { tenantId, eventType: "lab_rubric_defined" },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: {
        tenantId,
        eventType: "lab_submission",
        ...(role === "student" ? { userId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: { tenantId, eventType: "lab_grade" },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    role === "teacher"
      ? getFreshTeacherAssignmentScope(tenantId, userId)
      : Promise.resolve(null),
  ]);

  const gradeBySubId = new Map<string, { score: number; feedback: string }>();
  for (const g of gradeRows) {
    const m = (g.metadata && typeof g.metadata === "object" ? g.metadata : {}) as Record<string, unknown>;
    const subId = typeof m.submissionId === "string" ? m.submissionId : "";
    if (subId && !gradeBySubId.has(subId)) {
      gradeBySubId.set(subId, {
        score: typeof m.score === "number" ? m.score : 0,
        feedback: typeof m.feedback === "string" ? m.feedback : "",
      });
    }
  }

  const allLabs: LabDefinition[] = labRows.map((r) => {
    const m = (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<string, unknown>;
    return {
      id: r.id,
      title: typeof m.title === "string" ? m.title : "Practical Lab",
      subject: typeof m.subject === "string" ? m.subject : "Science",
      steps: Array.isArray(m.steps) ? (m.steps as string[]) : [],
      rubric: Array.isArray(m.rubric)
        ? (m.rubric as { criterion: string; maxMarks: number }[])
        : [],
      createdByName: typeof m.createdByName === "string" ? m.createdByName : "Teacher",
      createdAt: r.createdAt.toISOString(),
    };
  });

  const labs =
    role === "teacher" && scope?.hasAssignments && scope.subjectNames.length > 0
      ? allLabs.filter(
          (lab, idx) =>
            labRows[idx]?.userId === userId ||
            scope.subjectNames.includes(lab.subject.trim().toLowerCase()),
        )
      : allLabs;
  const visibleLabIds = new Set(labs.map((l) => l.id));

  const submissions: LabSubmission[] = subRows
    .map((r) => {
      const m = (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<string, unknown>;
      const grade = gradeBySubId.get(r.id);
      return {
        id: r.id,
        labId: typeof m.labId === "string" ? m.labId : "",
        studentId: r.userId ?? "",
        studentName: typeof m.studentName === "string" ? m.studentName : "Student",
        completedSteps: Array.isArray(m.completedSteps) ? (m.completedSteps as number[]) : [],
        observations: typeof m.observations === "string" ? m.observations : "",
        score: grade ? grade.score : null,
        maxScore: typeof m.maxScore === "number" ? m.maxScore : 10,
        teacherFeedback: grade ? grade.feedback : "",
        submittedAt: r.createdAt.toISOString(),
      };
    })
    .filter((sub) => role === "student" || !scope?.hasAssignments || visibleLabIds.has(sub.labId));

  return NextResponse.json({ labs, submissions, role });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const body = (await request.json()) as {
    action?: "create_lab" | "submit_lab" | "grade_lab";
    title?: string;
    subject?: string;
    steps?: string[];
    rubric?: { criterion: string; maxMarks: number }[];
    labId?: string;
    completedSteps?: number[];
    observations?: string;
    maxScore?: number;
    submissionId?: string;
    score?: number;
    feedback?: string;
  };

  const prisma = getPrismaClient();

  if (body.action === "create_lab") {
    const auth = await requireTeacherApi(request, slug);
    if (isApiError(auth)) return auth;
    const title = (body.title ?? "").trim();
    if (!title) return NextResponse.json({ error: "Lab title is required" }, { status: 400 });
    const subject = (body.subject ?? "Science").trim();
    const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
    if (
      scope.hasAssignments &&
      scope.subjectNames.length > 0 &&
      !scope.subjectNames.includes(subject.toLowerCase())
    ) {
      return NextResponse.json(
        { error: "You can only create labs for subjects assigned to you." },
        { status: 403 },
      );
    }

    const created = await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "lab_rubric_defined",
        userId: auth.session.userId,
        role: "teacher",
        metadata: {
          title,
          subject,
          steps: (body.steps ?? []).map((s) => s.trim()).filter(Boolean),
          rubric: (body.rubric ?? []).filter((r) => r.criterion.trim()),
          createdByName: auth.session.fullName,
        },
      },
    });
    return NextResponse.json({ ok: true, id: created.id });
  }

  if (body.action === "grade_lab") {
    const auth = await requireTeacherApi(request, slug);
    if (isApiError(auth)) return auth;
    if (!body.submissionId) {
      return NextResponse.json({ error: "submissionId is required" }, { status: 400 });
    }
    const submission = await prisma.seniorsAnalyticsEvent.findFirst({
      where: { id: body.submissionId, tenantId: auth.tenantId, eventType: "lab_submission" },
    });
    if (!submission) {
      return NextResponse.json({ error: "Lab submission not found" }, { status: 404 });
    }
    const subMeta = (submission.metadata && typeof submission.metadata === "object"
      ? submission.metadata
      : {}) as Record<string, unknown>;
    const labId = typeof subMeta.labId === "string" ? subMeta.labId : "";
    const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
    if (scope.hasAssignments && scope.subjectNames.length > 0 && labId) {
      const lab = await prisma.seniorsAnalyticsEvent.findFirst({
        where: { id: labId, tenantId: auth.tenantId, eventType: "lab_rubric_defined" },
      });
      const labMeta = (lab?.metadata && typeof lab.metadata === "object"
        ? lab.metadata
        : {}) as Record<string, unknown>;
      const subj = typeof labMeta.subject === "string" ? labMeta.subject.trim().toLowerCase() : "";
      if (lab && lab.userId !== auth.session.userId && subj && !scope.subjectNames.includes(subj)) {
        return NextResponse.json(
          { error: "You can only grade labs for subjects assigned to you." },
          { status: 403 },
        );
      }
    }

    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "lab_grade",
        userId: auth.session.userId,
        role: "teacher",
        metadata: {
          submissionId: body.submissionId,
          score: Number(body.score ?? 0),
          feedback: (body.feedback ?? "").trim(),
        },
      },
    });
    return NextResponse.json({ ok: true });
  }

  // Student submission
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;
  if (!body.labId) {
    return NextResponse.json({ error: "labId is required" }, { status: 400 });
  }
  const targetLab = await prisma.seniorsAnalyticsEvent.findFirst({
    where: { id: body.labId, tenantId: auth.tenantId, eventType: "lab_rubric_defined" },
    select: { id: true },
  });
  if (!targetLab) {
    return NextResponse.json({ error: "Lab not found" }, { status: 404 });
  }
  const created = await prisma.seniorsAnalyticsEvent.create({
    data: {
      tenantId: auth.tenantId,
      eventType: "lab_submission",
      userId: auth.session.userId,
      role: "student",
      metadata: {
        labId: body.labId,
        studentName: auth.session.fullName,
        completedSteps: body.completedSteps ?? [],
        observations: (body.observations ?? "").trim(),
        maxScore: Number(body.maxScore ?? 10),
      },
    },
  });
  return NextResponse.json({ ok: true, id: created.id });
}
