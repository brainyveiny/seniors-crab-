/**
 * Academic Health dashboard for school admins (Deliverable E-D):
 * syllabus completion by grade and subject, exam readiness, and doubt
 * volume / turnaround. Derived only from data Seniors already stores; every
 * assumption is listed in `assumptions` and shown in the UI.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getActiveAcademicYearId } from "@/infrastructure/seniors/seniors-repository";
import {
  doubtTurnaround,
  examReadinessScore,
  median,
  pct,
  readinessBand,
} from "@/shared/lib/academic-health";

export type AcademicHealthReport = Awaited<ReturnType<typeof loadAcademicHealth>>;

export const ACADEMIC_HEALTH_ASSUMPTIONS = {
  contentReady:
    "Content ready = share of the subject's syllabus topics whose Topic Studio content is marked complete (notes, practice and model answers plus an overview).",
  studentCompletion:
    "Student completion = share of (student × topic) pairs in the class that students have marked complete in Seniors. Seniors cannot see what was taught offline in class.",
  readiness:
    "Exam readiness = 60% student completion + 40% average quiz score on that subject's topics in the last 60 days. With no quiz attempts it uses completion only. 70+ ready, 40-69 building, under 40 at risk.",
  doubts:
    "Doubts are questions students ask the AI doubt solver. Turnaround = time from a question to the first answer in the same thread (median). Unanswered = questions with no reply (e.g. the AI was offline).",
} as const;

const DAY = 24 * 3600 * 1000;

export async function loadAcademicHealth(tenantId: string) {
  const prisma = getPrismaClient();
  const yearId = await getActiveAcademicYearId(tenantId);
  const since30 = new Date(Date.now() - 30 * DAY);
  const since60 = new Date(Date.now() - 60 * DAY);
  const since7 = new Date(Date.now() - 7 * DAY);
  const activeTopics = { tenantId, ...(yearId ? { academicYearId: yearId } : {}) };

  const [classes, topics, profiles, completions, attempts, exams, threads, messages] =
    await Promise.all([
      prisma.seniorsClass.findMany({
        where: { tenantId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          section: true,
          subjects: { select: { id: true, name: true }, orderBy: { sortOrder: "asc" } },
        },
      }),
      prisma.seniorsTopic.findMany({
        where: { tenantId, ...(yearId ? { academicYearId: yearId } : {}) },
        select: {
          id: true,
          contentStatus: true,
          chapter: { select: { subjectId: true } },
        },
      }),
      prisma.seniorsStudentProfile.findMany({
        where: { tenantId },
        select: { studentId: true, classId: true },
      }),
      prisma.seniorsTopicProgress.findMany({
        where: { tenantId, isCompleted: true, topic: activeTopics },
        select: { topicId: true, studentId: true },
      }),
      prisma.seniorsQuizAttempt.findMany({
        where: { tenantId, submittedAt: { gte: since60 }, score: { not: null }, quiz: { tenantId, topic: activeTopics } },
        select: { studentId: true, score: true, maxScore: true, quiz: { select: { topicId: true } } },
      }),
      prisma.seniorsExam.findMany({
        where: { tenantId, examAt: { gte: new Date(), lte: new Date(Date.now() + 45 * DAY) } },
        orderBy: { examAt: "asc" },
        take: 30,
        select: { id: true, title: true, subjectName: true, examAt: true, targetClassId: true },
      }),
      prisma.seniorsAiThread.findMany({
        where: { tenantId, updatedAt: { gte: since30 } },
        select: {
          id: true,
          studentId: true,
          topic: { select: { chapter: { select: { subject: { select: { name: true } } } } } },
        },
      }),
      prisma.seniorsAiMessage.findMany({
        where: { thread: { tenantId }, createdAt: { gte: since30 } },
        select: { threadId: true, role: true, createdAt: true },
        orderBy: { createdAt: "asc" },
        take: 20000,
      }),
    ]);

  const classOfStudent = new Map(profiles.map((p) => [p.studentId, p.classId]));
  const studentsPerClass = new Map<string, number>();
  for (const p of profiles) studentsPerClass.set(p.classId, (studentsPerClass.get(p.classId) ?? 0) + 1);

  const topicsBySubject = new Map<string, { id: string; contentStatus: string }[]>();
  const subjectOfTopic = new Map<string, string>();
  for (const t of topics) {
    const list = topicsBySubject.get(t.chapter.subjectId) ?? [];
    list.push({ id: t.id, contentStatus: t.contentStatus });
    topicsBySubject.set(t.chapter.subjectId, list);
    subjectOfTopic.set(t.id, t.chapter.subjectId);
  }

  // completed (student, topic) pairs keyed by `${classId}|${subjectId}`
  const completedPairs = new Map<string, number>();
  for (const c of completions) {
    const classId = classOfStudent.get(c.studentId);
    const subjectId = subjectOfTopic.get(c.topicId);
    if (!classId || !subjectId) continue;
    const key = `${classId}|${subjectId}`;
    completedPairs.set(key, (completedPairs.get(key) ?? 0) + 1);
  }
  const quizSums = new Map<string, { sum: number; n: number }>();
  for (const a of attempts) {
    const classId = classOfStudent.get(a.studentId);
    const subjectId = subjectOfTopic.get(a.quiz.topicId);
    if (!classId || !subjectId || !a.maxScore) continue;
    const key = `${classId}|${subjectId}`;
    const entry = quizSums.get(key) ?? { sum: 0, n: 0 };
    entry.sum += ((a.score ?? 0) / a.maxScore) * 100;
    entry.n += 1;
    quizSums.set(key, entry);
  }

  const grades = classes.map((cls) => {
    const studentCount = studentsPerClass.get(cls.id) ?? 0;
    const subjects = cls.subjects.map((subj) => {
      const list = topicsBySubject.get(subj.id) ?? [];
      const key = `${cls.id}|${subj.id}`;
      const complete = list.filter((t) => t.contentStatus === "complete").length;
      const completion = pct(completedPairs.get(key) ?? 0, list.length * studentCount);
      const quiz = quizSums.get(key);
      const quizAvg = quiz && quiz.n > 0 ? Math.round(quiz.sum / quiz.n) : null;
      const readiness = examReadinessScore(completion, quizAvg);
      return {
        id: subj.id,
        name: subj.name,
        topicCount: list.length,
        contentReadyPct: pct(complete, list.length),
        contentMissing: list.filter((t) => t.contentStatus === "missing").length,
        studentCompletionPct: completion,
        quizAvgPct: quizAvg,
        quizAttempts: quiz?.n ?? 0,
        readiness,
        band: readinessBand(readiness),
      };
    });
    const totalTopics = subjects.reduce((s, x) => s + x.topicCount, 0);
    const weighted = (field: "contentReadyPct" | "studentCompletionPct") =>
      totalTopics === 0
        ? 0
        : Math.round(subjects.reduce((s, x) => s + x[field] * x.topicCount, 0) / totalTopics);
    return {
      id: cls.id,
      label: [cls.name, cls.section].filter(Boolean).join(" "),
      studentCount,
      contentReadyPct: weighted("contentReadyPct"),
      studentCompletionPct: weighted("studentCompletionPct"),
      subjects,
    };
  });

  const norm = (s: string) => s.trim().toLowerCase();
  const upcomingExams = exams.flatMap((exam) => {
    const targetClasses = exam.targetClassId
      ? grades.filter((g) => g.id === exam.targetClassId)
      : grades.filter((g) => g.subjects.some((s) => norm(s.name) === norm(exam.subjectName)));
    return targetClasses.map((g) => {
      const subject = g.subjects.find((s) => norm(s.name) === norm(exam.subjectName));
      const readiness = subject
        ? subject.readiness
        : examReadinessScore(g.studentCompletionPct, null);
      return {
        id: `${exam.id}-${g.id}`,
        title: exam.title,
        subjectName: exam.subjectName || "All subjects",
        classLabel: g.label,
        examAt: exam.examAt.toISOString(),
        daysLeft: Math.max(0, Math.ceil((exam.examAt.getTime() - Date.now()) / DAY)),
        readiness,
        band: readinessBand(readiness),
      };
    });
  });

  // Doubts
  const threadSubject = new Map(
    threads.map((t) => [t.id, t.topic?.chapter.subject.name ?? "General"]),
  );
  const userMessages = messages.filter((m) => m.role === "user");
  const turnaround = doubtTurnaround(messages);
  const bySubject = new Map<string, number>();
  for (const m of userMessages) {
    const name = threadSubject.get(m.threadId) ?? "General";
    bySubject.set(name, (bySubject.get(name) ?? 0) + 1);
  }
  const askers = new Set(threads.map((t) => t.studentId));

  const allSubjects = grades.flatMap((g) => g.subjects);
  const schoolTopics = allSubjects.reduce((s, x) => s + x.topicCount, 0);
  const overallContent =
    schoolTopics === 0
      ? 0
      : Math.round(allSubjects.reduce((s, x) => s + x.contentReadyPct * x.topicCount, 0) / schoolTopics);
  const studentTotal = profiles.length;
  const overallCompletion =
    studentTotal === 0
      ? 0
      : Math.round(
          grades.reduce((s, g) => s + g.studentCompletionPct * g.studentCount, 0) / studentTotal,
        );
  const readinessValues = upcomingExams.map((e) => e.readiness);

  return {
    generatedAt: new Date().toISOString(),
    hasActiveYear: Boolean(yearId),
    summary: {
      contentReadyPct: overallContent,
      studentCompletionPct: overallCompletion,
      examReadiness:
        readinessValues.length > 0
          ? Math.round(readinessValues.reduce((a, b) => a + b, 0) / readinessValues.length)
          : null,
      upcomingExamCount: exams.length,
      doubts30d: userMessages.length,
      doubts7d: userMessages.filter((m) => new Date(m.createdAt) >= since7).length,
      medianTurnaroundSeconds: median(turnaround.answeredSeconds),
      unansweredDoubts: turnaround.unanswered,
      studentsAsking: askers.size,
      gapTopics: allSubjects.reduce((s, x) => s + x.contentMissing, 0),
    },
    grades,
    upcomingExams,
    doubtsBySubject: [...bySubject.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    assumptions: ACADEMIC_HEALTH_ASSUMPTIONS,
  };
}
