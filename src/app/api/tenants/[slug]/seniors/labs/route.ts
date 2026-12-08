import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getFreshTeacherAssignmentScope, isApiError, requireStudentApi, requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import type { TeacherSubjectPair } from "@/infrastructure/seniors/teacher-subject-scope";

type RouteContext = { params: Promise<{ slug: string }> };
const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

export type LabDefinition = {
  id: string; title: string; subject: string; className?: string; steps: string[];
  rubric: { criterion: string; maxMarks: number }[];
  createdByName: string; createdAt: string;
};
export type LabSubmission = {
  id: string; labId: string; studentId: string; studentName: string;
  completedSteps: number[]; observations: string; score: number | null;
  maxScore: number; teacherFeedback: string; submittedAt: string;
};

function metadata(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function text(value: unknown, limit = 250): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}
function positive(value: unknown, limit: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= limit;
}
function stepsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.slice(0, 40).map((step) => text(step, 500)).filter(Boolean) : [];
}
function rubricOf(value: unknown): LabDefinition["rubric"] {
  return Array.isArray(value) ? value.slice(0, 30).flatMap((row) => {
    const entry = metadata(row);
    const criterion = text(entry.criterion, 300);
    return criterion && positive(entry.maxMarks, 100) ? [{ criterion, maxMarks: entry.maxMarks }] : [];
  }) : [];
}
function completedOf(value: unknown): number[] {
  return Array.isArray(value) ? [...new Set(value.filter((v) => Number.isInteger(v) && v >= 0 && v < 40))] : [];
}
function matchingLabPair(pairs: TeacherSubjectPair[], meta: Record<string, unknown>) {
  return pairs.find((pair) => pair.classId === meta.classId && pair.subjectId === meta.subjectId);
}
async function studentPairs(tenantId: string, studentId: string) {
  const prisma = getPrismaClient();
  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId, class: { tenantId } }, select: { classId: true },
  });
  if (!profile) return [];
  const rows = await prisma.seniorsSubject.findMany({
    where: { tenantId, classId: profile.classId, class: { tenantId } }, select: { id: true, name: true },
  });
  return rows.map((row) => ({ classId: profile.classId, subjectId: row.id, subjectName: row.name }));
}
const blocked = () => NextResponse.json({ error: "Lab not found for your class and subject." }, { ...PRIVATE, status: 404 });
const invalid = (error: string) => NextResponse.json({ error }, { ...PRIVATE, status: 400 });

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const teacher = await requireTeacherApi(request, slug);
  const role = isApiError(teacher) ? "student" : "teacher";
  const auth = isApiError(teacher) ? await requireStudentApi(request, slug) : teacher;
  if (isApiError(auth)) return auth;
  const { tenantId } = auth;
  const userId = auth.session.userId;
  const prisma = getPrismaClient();
  const pairs = role === "teacher" ? (await getFreshTeacherAssignmentScope(tenantId, userId)).pairs : await studentPairs(tenantId, userId);
  if (!pairs.length) return NextResponse.json({ labs: [], submissions: [], role, teachingOptions: [] }, PRIVATE);
  const classIds = [...new Set(pairs.map((pair) => pair.classId))];
  const classes = role === "teacher" ? await prisma.seniorsClass.findMany({
    where: { tenantId, id: { in: classIds } }, select: { id: true, name: true },
  }) : [];
  const classLabels = new Map(classes.map((row) => [row.id, row.name]));
  const teachingOptions = role === "teacher" ? pairs.map((pair) => ({ ...pair, className: classLabels.get(pair.classId) ?? "Class" })) : [];

  const scopedLabRows = await prisma.seniorsAnalyticsEvent.findMany({
    where: { tenantId, eventType: "lab_rubric_defined", OR: pairs.map(({ classId, subjectId }) => ({
      AND: [{ metadata: { path: ["classId"], equals: classId } }, { metadata: { path: ["subjectId"], equals: subjectId } }],
    })) },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
  const labPairById = new Map(scopedLabRows.map((row) => [row.id, matchingLabPair(pairs, metadata(row.metadata))]));
  const labs: LabDefinition[] = scopedLabRows.flatMap((row) => {
    const pair = labPairById.get(row.id);
    if (!pair) return [];
    const m = metadata(row.metadata);
    return [{ id: row.id, title: text(m.title) || "Practical lab", subject: pair.subjectName, className: classLabels.get(pair.classId),
      steps: stepsOf(m.steps), rubric: rubricOf(m.rubric), createdByName: text(m.createdByName),
      createdAt: row.createdAt.toISOString() }];
  });
  if (!labs.length) return NextResponse.json({ labs, submissions: [], role, teachingOptions }, PRIVATE);
  const roster = await prisma.seniorsStudentProfile.findMany({
    where: { tenantId, classId: { in: classIds }, class: { tenantId }, student: { tenantId, userType: "student" },
      ...(role === "student" ? { studentId: userId } : {}) },
    select: { studentId: true, classId: true },
  });
  const classByStudentId = new Map(roster.map((row) => [row.studentId, row.classId]));
  const scopedSubmissionRows = await prisma.seniorsAnalyticsEvent.findMany({
    where: { tenantId, eventType: "lab_submission", userId: { in: [...classByStudentId.keys()] },
      OR: labs.map((lab) => ({ metadata: { path: ["labId"], equals: lab.id } })) },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  const submissionRows = scopedSubmissionRows.filter((row) => {
    const pair = labPairById.get(text(metadata(row.metadata).labId));
    return pair && classByStudentId.get(row.userId ?? "") === pair.classId;
  });
  const grades = submissionRows.length ? await prisma.seniorsAnalyticsEvent.findMany({
    where: { tenantId, eventType: "lab_grade", OR: submissionRows.map((row) => ({
      metadata: { path: ["submissionId"], equals: row.id },
    })) },
    orderBy: { createdAt: "desc" }, take: 160,
  }) : [];
  const gradeBySubmission = new Map<string, Record<string, unknown>>();
  for (const row of grades) {
    const meta = metadata(row.metadata);
    const key = text(meta.submissionId);
    if (key && !gradeBySubmission.has(key)) gradeBySubmission.set(key, meta);
  }
  const submissions: LabSubmission[] = submissionRows.map((row) => {
    const m = metadata(row.metadata);
    const grade = gradeBySubmission.get(row.id);
    return { id: row.id, labId: text(m.labId), studentId: row.userId ?? "", studentName: text(m.studentName),
      completedSteps: completedOf(m.completedSteps), observations: text(m.observations, 4000),
      score: typeof grade?.score === "number" ? grade.score : null, maxScore: positive(m.maxScore, 3000) ? m.maxScore : 10,
      teacherFeedback: text(grade?.feedback, 2000), submittedAt: row.createdAt.toISOString() };
  });
  return NextResponse.json({ labs, submissions, role, teachingOptions }, PRIVATE);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const body = await readSeniorsJsonObject(request);
  if (!body || !["create_lab", "grade_lab", "submit_lab"].includes(text(body.action))) return invalid("Invalid lab request.");
  const prisma = getPrismaClient();
  try {
    if (body.action === "create_lab" || body.action === "grade_lab") {
      const auth = await requireTeacherApi(request, slug);
      if (isApiError(auth)) return auth;
      return await prisma.$transaction(async (tx) => {
        const { tenantId } = auth;
        const scope = await getFreshTeacherAssignmentScope(tenantId, auth.session.userId, tx);
        if (!scope.hasAssignments) return blocked();
        if (body.action === "create_lab") {
          const title = text(body.title), subject = text(body.subject).toLowerCase();
          const rubric = rubricOf(body.rubric);
          const pairs = scope.pairs.filter((pair) => (!text(body.classId) || pair.classId === text(body.classId)) &&
            (!text(body.subjectId) || pair.subjectId === text(body.subjectId)) &&
            (!subject || pair.subjectName.toLowerCase() === subject));
          if (!title || !rubric.length) return invalid("A title and a valid rubric are required.");
          if (pairs.length !== 1) return invalid("Choose one class and subject you currently teach.");
          const pair = pairs[0]!;
          const row = await tx.seniorsAnalyticsEvent.create({ data: {
            tenantId, eventType: "lab_rubric_defined", userId: auth.session.userId, role: "teacher",
            metadata: { title, subject: pair.subjectName, classId: pair.classId, subjectId: pair.subjectId,
              steps: stepsOf(body.steps), rubric, createdByName: auth.session.fullName },
          } });
          return NextResponse.json({ ok: true, id: row.id }, PRIVATE);
        }
        const submissionId = text(body.submissionId);
        if (!submissionId || typeof body.score !== "number" || !Number.isFinite(body.score) || body.score < 0) return invalid("A submission and valid score are required.");
        const submission = await tx.seniorsAnalyticsEvent.findFirst({ where: { id: submissionId, tenantId, eventType: "lab_submission" } });
        if (!submission?.userId) return blocked();
        const m = metadata(submission.metadata);
        const lab = await tx.seniorsAnalyticsEvent.findFirst({ where: { id: text(m.labId), tenantId, eventType: "lab_rubric_defined" } });
        const pair = matchingLabPair(scope.pairs, metadata(lab?.metadata));
        if (!pair) return blocked();
        const profile = await tx.seniorsStudentProfile.findFirst({
          where: { tenantId, classId: pair.classId, studentId: submission.userId, class: { tenantId },
            student: { tenantId, userType: "student" } }, select: { id: true },
        });
        if (!profile) return blocked();
        const maxScore = rubricOf(metadata(lab?.metadata).rubric).reduce((n, item) => n + item.maxMarks, 0);
        if (body.score > maxScore) return invalid("Score exceeds the published rubric maximum.");
        await tx.seniorsAnalyticsEvent.create({ data: {
          tenantId, eventType: "lab_grade", userId: auth.session.userId, role: "teacher",
          metadata: { submissionId, score: body.score, feedback: text(body.feedback, 2000) },
        } });
        return NextResponse.json({ ok: true }, PRIVATE);
      }, { isolationLevel: "Serializable" });
    }

    const auth = await requireStudentApi(request, slug);
    if (isApiError(auth)) return auth;
    const { tenantId } = auth;
    const labId = text(body.labId);
    if (!labId) return invalid("labId is required");
    return await prisma.$transaction(async (tx) => {
      const lab = await tx.seniorsAnalyticsEvent.findFirst({ where: { id: labId, tenantId, eventType: "lab_rubric_defined" } });
      const m = metadata(lab?.metadata);
      const classId = text(m.classId), subjectId = text(m.subjectId);
      if (!lab || !classId || !subjectId) return blocked();
      const [profile, subject] = await Promise.all([
        tx.seniorsStudentProfile.findFirst({ where: { tenantId, classId, studentId: auth.session.userId, class: { tenantId } }, select: { id: true } }),
        tx.seniorsSubject.findFirst({ where: { id: subjectId, tenantId, classId, class: { tenantId } }, select: { id: true } }),
      ]);
      if (!profile || !subject) return blocked();
      const existing = await tx.seniorsAnalyticsEvent.findFirst({
        where: { tenantId, userId: auth.session.userId, eventType: "lab_submission", metadata: { path: ["labId"], equals: labId } },
        select: { id: true },
      });
      if (existing) return NextResponse.json({ error: "You already submitted this lab." }, { ...PRIVATE, status: 409 });
      const maxScore = rubricOf(m.rubric).reduce((n, item) => n + item.maxMarks, 0);
      if (!maxScore) return blocked();
      const row = await tx.seniorsAnalyticsEvent.create({ data: {
        tenantId, eventType: "lab_submission", userId: auth.session.userId, role: "student",
        metadata: { labId, studentName: auth.session.fullName, completedSteps: completedOf(body.completedSteps).filter((i) => i < stepsOf(m.steps).length),
          observations: text(body.observations, 4000), maxScore },
      } });
      return NextResponse.json({ ok: true, id: row.id }, PRIVATE);
    }, { isolationLevel: "Serializable" });
  } catch {
    return NextResponse.json({ error: "Could not save lab changes." }, { ...PRIVATE, status: 500 });
  }
}
