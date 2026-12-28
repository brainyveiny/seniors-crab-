import type { AuthSession } from "@/infrastructure/auth/session";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getStudentSessionFromCookies } from "@/infrastructure/auth/session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { seniorsTenantLoginRedirect } from "@/shared/lib/seniors-platform-urls";
import {
  getActiveAcademicYearId,
  loadHomeworkDetail,
  loadStudentDashboard,
  loadStudentHomeEssentials,
  loadStudentExamBrief,
  loadStudentExams,
  loadStudentHomework,
  loadStudentSubjects,
  loadStudentPreviousPapers,
  loadStudentPreviousPaperDetail,
} from "@/infrastructure/seniors/seniors-repository";
import { loadStudentTimetable } from "@/infrastructure/seniors/seniors-timetable";
import type { TopicPageData } from "@/presentation/components/templates/seniors/student/StudentTopicPage";
import type { SeniorsQuizQuestion, StudentPracticeTopic } from "@/domain/seniors/types";
import { buildStudentProgress } from "@/domain/seniors/student-progress";
import { normalizeTopicDiagrams } from "@/domain/seniors/topic-diagrams";
import { resolveRolePortalAccessCached } from "@/infrastructure/seniors/seniors-user-guard";

export const requireStudent = cache(async (tenant: string) => {
  const session = await getStudentSessionFromCookies();
  if (!session || session.tenant !== tenant || session.role !== "student") {
    redirect(seniorsTenantLoginRedirect(tenant, "student"));
  }
  if (!isDatabaseConfigured()) {
    redirect(seniorsTenantLoginRedirect(tenant, "student"));
  }
  const access = await resolveRolePortalAccessCached(
    tenant,
    session.userId,
    "student",
    session.tv,
  );
  if (!access.ok) {
    if (access.reason === "tenant_not_found") redirect("/seniors");
    if (access.reason === "school_suspended") redirect(`/${encodeURIComponent(tenant)}`);
    redirect(seniorsTenantLoginRedirect(tenant, "student"));
  }
  return { session, tenantRow: access.tenant };
});

export async function loadStudentHomeData(tenant: string) {
  const { session, tenantRow } = await requireStudent(tenant);
  const data = await loadStudentDashboard(
    tenant,
    tenantRow.id,
    session.userId,
    session.fullName,
  );
  return { data, session };
}

export async function loadStudentHomeEssentialsData(tenant: string) {
  const { session, tenantRow } = await requireStudent(tenant);
  const data = await loadStudentHomeEssentials(
    tenant,
    tenantRow.id,
    session.userId,
    session.fullName,
  );
  return { data, session };
}

type VerifiedStudentIdentity = { session: AuthSession; tenantId: string };

function studentLoaderIdentity(tenant: string, identity?: VerifiedStudentIdentity) {
  return identity
    ? Promise.resolve({ session: identity.session, tenantRow: { id: identity.tenantId } })
    : requireStudent(tenant);
}

export async function loadStudentLearnData(tenant: string, identity?: VerifiedStudentIdentity) {
  const { session, tenantRow } = await studentLoaderIdentity(tenant, identity);
  const prisma = getPrismaClient();
  const yearId = await getActiveAcademicYearId(tenantRow.id);
  const [subjects, profile, year] = await Promise.all([
    yearId ? loadStudentSubjects(tenantRow.id, yearId, session.userId) : Promise.resolve([]),
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId: tenantRow.id, studentId: session.userId },
      include: { class: true },
    }),
    yearId
      ? prisma.seniorsAcademicYear.findUnique({ where: { id: yearId } })
      : Promise.resolve(null),
  ]);

  return {
    subjects,
    student: {
      fullName: session.fullName,
      className: profile?.class?.name || "Class not assigned",
      sectionName: profile?.class?.section || "",
      board: profile?.class?.board || "CBSE",
      academicYear: year?.label || "2025-26",
    },
  };
}

export async function loadStudentTopicData(
  tenant: string,
  topicSlug: string,
): Promise<TopicPageData | null> {
  const { session, tenantRow } = await requireStudent(tenant);
  return loadStudentTopicPageData(tenantRow.id, topicSlug, session.userId);
}

/** API-friendly loader (no redirects). */
export async function loadStudentTopicPageData(
  tenantId: string,
  topicSlug: string,
  studentId: string,
): Promise<TopicPageData | null> {
  return loadStudentTopicPageForStudent(tenantId, topicSlug, studentId);
}

async function loadStudentTopicPageForStudent(
  tenantId: string,
  topicSlug: string,
  studentId: string,
): Promise<TopicPageData | null> {
  const { unstable_cache } = await import("next/cache");
  const { seniorsDashboardsTag } = await import(
    "@/infrastructure/seniors/seniors-dashboard-cache"
  );
  const prisma = getPrismaClient();

  const [profile, academicYearId] = await Promise.all([
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId, studentId },
      select: { classId: true },
    }),
    getActiveAcademicYearId(tenantId),
  ]);
  if (!profile?.classId || !academicYearId) return null;

  const cached = await unstable_cache(
    () => buildStudentTopicPageData(tenantId, topicSlug, academicYearId),
    ["student-topic-page", tenantId, topicSlug, academicYearId],
    {
      revalidate: 60,
      tags: [seniorsDashboardsTag(tenantId), `student-topic-${tenantId}-${topicSlug}`],
    },
  )();

  if (!cached || cached.classId !== profile.classId) return null;
  const { classId: _classId, ...topic } = cached;

  // Student-specific starred state
  const starEvents = await prisma.seniorsAnalyticsEvent.findMany({
    where: {
      tenantId,
      userId: studentId,
      eventType: "topic_starred",
    },
    select: { metadata: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  let isStarred = false;
  for (const ev of starEvents) {
    let meta: { topicId?: string; isStarred?: boolean } | null = null;
    if (typeof ev.metadata === "string") {
      try {
        meta = JSON.parse(ev.metadata);
      } catch {
        meta = null;
      }
    } else if (ev.metadata && typeof ev.metadata === "object") {
      meta = ev.metadata as { topicId?: string; isStarred?: boolean };
    }
    if (meta?.topicId === topic.id) {
      isStarred = Boolean(meta.isStarred);
    }
  }

  return { ...topic, isStarred };
}

async function buildStudentTopicPageData(
  tenantId: string,
  topicSlug: string,
  academicYearId: string,
): Promise<(TopicPageData & { classId: string }) | null> {
  const prisma = getPrismaClient();
  const topic = await prisma.seniorsTopic.findFirst({
    where: { tenantId, slug: topicSlug, academicYearId },
    include: {
      chapter: { include: { subject: true } },
      contents: {
        where: { status: "published" },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          contentType: true,
          title: true,
          body: true,
          fileUrl: true,
          uploadedByName: true,
          updatedAt: true,
        },
      },
    },
  });
  if (!topic) return null;

  const [chapters, homework, quizzes] = await Promise.all([
    prisma.seniorsChapter.findMany({
      where: {
        tenantId,
        subjectId: topic.chapter.subjectId,
      },
      orderBy: { sortOrder: "asc" },
      select: {
        topics: {
          where: { academicYearId },
          orderBy: { sortOrder: "asc" },
          select: { slug: true, number: true, title: true },
        },
      },
    }),
    prisma.seniorsAssignment.findMany({
      where: {
        tenantId,
        topicLinks: { some: { topicId: topic.id } },
      },
      take: 5,
      select: {
        id: true,
        title: true,
        dueAt: true,
        questionCount: true,
      },
    }),
    prisma.seniorsQuiz.findMany({
      where: { tenantId, topicId: topic.id, status: "published" },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        questions: true,
        publishedAt: true, updatedAt: true,
        status: true,
      },
    }),
  ]);

  const siblings = chapters.flatMap((ch) => ch.topics);
  const idx = siblings.findIndex((s) => s.slug === topicSlug);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;

  const publishedQuizzes = quizzes
    .filter((q) => {
      const questions = (q.questions as unknown as SeniorsQuizQuestion[]) ?? [];
      return questions.length > 0;
    })
    .map((q) => ({
      id: q.id,
      title: q.title,
      quizVersion: (q.publishedAt ?? q.updatedAt).toISOString(),
      questions: (q.questions as unknown as SeniorsQuizQuestion[]) ?? [],
    }));

  return {
    classId: topic.chapter.subject.classId,
    id: topic.id,
    slug: topic.slug,
    number: topic.number,
    title: topic.title,
    subjectName: topic.chapter.subject.name,
    chapterName: topic.chapter.name,
    chapterNumber: topic.chapter.number,
    learningObjective: topic.learningObjective,
    teacherExplanation: topic.teacherExplanation,
    keywords: topic.keywords,
    diagramUrl: topic.diagramUrl,
    diagrams: normalizeTopicDiagrams(topic.diagrams, topic.diagramUrl),
    contentStatus: topic.contentStatus,
    contents: topic.contents.map((c) => ({
      id: c.id,
      contentType: c.contentType,
      title: c.title,
      body: c.body,
      fileUrl: c.fileUrl,
      uploadedByName: c.uploadedByName,
      updatedAt: c.updatedAt,
    })),
    homework: homework.map((h) => ({
      id: h.id,
      title: h.title,
      dueAt: h.dueAt,
      questionCount: h.questionCount,
    })),
    quizzes: publishedQuizzes,
    quiz: publishedQuizzes[0] ?? null,
    prevSlug: prev?.slug ?? null,
    nextSlug: next?.slug ?? null,
    prevTitle: prev ? `${prev.number} ${prev.title}` : null,
    nextTitle: next ? `${next.number} ${next.title}` : null,
    topicPosition: idx >= 0 ? idx + 1 : 1,
    topicTotal: siblings.length,
  };
}

export async function loadStudentHomeworkList(tenant: string) {
  const { session, tenantRow } = await requireStudent(tenant);
  return loadStudentHomework(tenantRow.id, session.userId, { includeSubmitted: true, currentYearOnly: true });
}

export async function loadStudentHomeworkDetail(tenant: string, assignmentId: string) {
  const { session, tenantRow } = await requireStudent(tenant);
  return loadHomeworkDetail(tenantRow.id, assignmentId, session.userId);
}

export async function loadStudentExamsList(tenant: string) {
  const { session, tenantRow } = await requireStudent(tenant);
  return loadStudentExams(tenantRow.id, session.userId);
}

export async function loadStudentExamBriefData(tenant: string, examId: string) {
  const { session, tenantRow } = await requireStudent(tenant);
  return loadStudentExamBrief(tenantRow.id, session.userId, examId);
}

export type { StudentPracticeTopic } from "@/domain/seniors/types";

export async function loadStudentExamPrepData(
  tenant: string,
  opts?: { tenantId: string; studentId: string },
) {
  const auth =
    opts ??
    (await (async () => {
      const { session, tenantRow } = await requireStudent(tenant);
      return { tenantId: tenantRow.id, studentId: session.userId };
    })());
  const prisma = getPrismaClient();
  const yearId = await getActiveAcademicYearId(auth.tenantId);
  const [exams, subjects] = await Promise.all([
    loadStudentExams(auth.tenantId, auth.studentId),
    yearId
      ? loadStudentSubjects(auth.tenantId, yearId, auth.studentId)
      : Promise.resolve([]),
  ]);

  const flatTopics = subjects.flatMap((s) =>
    s.chapters.flatMap((c) =>
      c.topics.map((t) => ({
        id: t.id,
        slug: t.slug,
        title: t.title,
        number: t.number,
        subjectName: s.name,
        chapterName: c.name,
        progressPercent: t.progressPercent,
      })),
    ),
  );
  const topicIds = flatTopics.map((t) => t.id);

  const [publishedQuizzes, attempts, revisionContents] = await Promise.all([
    topicIds.length === 0
      ? Promise.resolve([])
      : prisma.seniorsQuiz.findMany({
        where: {
          tenantId: auth.tenantId,
          topicId: { in: topicIds },
          status: "published",
        },
        select: { id: true, topicId: true, questions: true },
      }),
    topicIds.length === 0
      ? Promise.resolve([])
      : prisma.seniorsQuizAttempt.findMany({
        where: {
          tenantId: auth.tenantId,
          studentId: auth.studentId,
          score: { not: null },
          quiz: { topicId: { in: topicIds } },
        },
        orderBy: { submittedAt: "desc" },
        select: {
          score: true,
          maxScore: true,
          quiz: { select: { topicId: true } },
        },
      }),
    topicIds.length === 0
      ? Promise.resolve([])
      : prisma.seniorsTopicContent.findMany({
        where: {
          tenantId: auth.tenantId,
          topicId: { in: topicIds },
          contentType: {
            in: ["previous_paper", "revision_note", "model_answer", "revision"],
          },
        },
        select: { topicId: true, contentType: true },
      }),
  ]);

  const quizByTopic = new Set<string>();
  for (const q of publishedQuizzes) {
    const questions = (q.questions as unknown as SeniorsQuizQuestion[]) ?? [];
    if (questions.length > 0) quizByTopic.add(q.topicId);
  }

  const topicsWithPapers = new Set(
    revisionContents
      .filter((c) => c.contentType === "previous_paper")
      .map((c) => c.topicId),
  );
  const topicsWithRevision = new Set(revisionContents.map((c) => c.topicId));

  const latestPctByTopic = new Map<string, number>();
  for (const a of attempts) {
    const tid = a.quiz.topicId;
    if (latestPctByTopic.has(tid)) continue;
    if (
      typeof a.maxScore === "number" &&
      a.maxScore > 0 &&
      typeof a.score === "number"
    ) {
      const pct = Math.round((a.score / a.maxScore) * 100);
      latestPctByTopic.set(tid, pct);
    }
  }

  // Deduplicate flatTopics by topic ID
  const seenPracticeTopicIds = new Set<string>();
  const uniqueFlatTopics = flatTopics.filter((t) => {
    if (seenPracticeTopicIds.has(t.id)) return false;
    seenPracticeTopicIds.add(t.id);
    return true;
  });

  const practiceTopics: StudentPracticeTopic[] = uniqueFlatTopics.map((t) => {
    const hasQuiz = quizByTopic.has(t.id);
    const lastQuizPercent = latestPctByTopic.has(t.id)
      ? (latestPctByTopic.get(t.id) as number)
      : null;

    let reason = "";
    let suggested = false;
    let category: "weak" | "needs_practice" | "continue_learning" | undefined = undefined;

    // Rule 1: A topic with a latest quiz score below 60% belongs in Weak Topics.
    if (hasQuiz && lastQuizPercent !== null && lastQuizPercent < 60) {
      suggested = true;
      reason = `Last quiz ${lastQuizPercent}%`;
      category = "weak";
    }
    // Rule 2: A topic with no quiz attempt but an available published quiz belongs in Needs Practice.
    else if (hasQuiz && lastQuizPercent === null) {
      reason = "Quiz not attempted yet";
      category = "needs_practice";
    }
    // Rule 3: A partially completed topic without evidence of poor assessment performance belongs in Continue Learning.
    else if (t.progressPercent > 0 && t.progressPercent < 100) {
      reason = `In progress (${t.progressPercent}%)`;
      category = "continue_learning";
    } else if (lastQuizPercent !== null) {
      reason = `Last quiz ${lastQuizPercent}%`;
    }

    return {
      ...t,
      hasQuiz,
      lastQuizPercent,
      reason,
      suggested,
      category,
    };
  });

  // Category 1: Weak Topics (actual quiz attempt with latest valid score < 60%)
  const weakTopics: StudentPracticeTopic[] = [];
  const weakSeen = new Set<string>();

  // Category 2: Needs Practice (published quiz never attempted)
  const needsPracticeTopics: StudentPracticeTopic[] = [];
  const needsPracticeSeen = new Set<string>();

  // Category 3: Continue Learning (genuine progress > 0% and < 100% without poor assessment evidence)
  const continueLearningTopics: StudentPracticeTopic[] = [];
  const continueLearningSeen = new Set<string>();

  for (const t of practiceTopics) {
    const isWeak = t.hasQuiz && t.lastQuizPercent !== null && t.lastQuizPercent < 60;
    const isNeedsPractice = t.hasQuiz && t.lastQuizPercent === null;
    const isContinueLearning =
      t.progressPercent > 0 &&
      t.progressPercent < 100 &&
      !(t.lastQuizPercent !== null && t.lastQuizPercent < 60);

    if (isWeak && !weakSeen.has(t.id)) {
      weakSeen.add(t.id);
      weakTopics.push({
        ...t,
        category: "weak",
        suggested: true,
        reason: `Last quiz ${t.lastQuizPercent}%`,
      });
    }

    if (isNeedsPractice && !needsPracticeSeen.has(t.id)) {
      needsPracticeSeen.add(t.id);
      needsPracticeTopics.push({
        ...t,
        category: "needs_practice",
        suggested: false,
        reason: "Quiz not attempted yet",
      });
    }

    if (isContinueLearning && !continueLearningSeen.has(t.id)) {
      continueLearningSeen.add(t.id);
      continueLearningTopics.push({
        ...t,
        category: "continue_learning",
        suggested: false,
        reason: `In progress (${t.progressPercent}%)`,
      });
    }
  }

  // Sort weak topics by lowest score first
  weakTopics.sort((a, b) => (a.lastQuizPercent ?? 0) - (b.lastQuizPercent ?? 0));

  const subjectsSummary = subjects.map((s) => {
    const allTopics = s.chapters.flatMap((c) => c.topics);
    const total = allTopics.length;
    const completed = allTopics.filter(
      (t) => Boolean((t as { isCompleted?: boolean }).isCompleted) || (t.progressPercent || 0) >= 100,
    ).length;
    const avgProgress =
      total > 0
        ? Math.round(
          allTopics.reduce((acc, t) => acc + (t.progressPercent || 0), 0) / total,
        )
        : 0;
    return {
      id: s.id,
      name: s.name,
      chapterCount: s.chapters.length,
      topicCount: total,
      completedCount: completed,
      progressPercent: avgProgress,
      firstTopicSlug: allTopics[0]?.slug ?? null,
    };
  });

  const recentPapersRaw = await loadStudentPreviousPapers(auth.tenantId, auth.studentId);
  const recentPapers = recentPapersRaw.slice(0, 4).map((p) => ({
    id: p.id,
    title: p.title,
    subjectName: p.subjectName,
    chapterName: p.chapterName,
    publishedAt: p.publishedAt,
    fileUrl: p.fileUrl,
  }));

  const papersTopic =
    flatTopics.find((t) => topicsWithPapers.has(t.id)) ||
    flatTopics.find((t) => topicsWithRevision.has(t.id)) ||
    null;
  const mockTopic =
    practiceTopics.find((t) => t.hasQuiz) ||
    flatTopics[0] ||
    null;
  const continueTopic = continueLearningTopics[0] || null;

  return {
    exams,
    weakTopics,
    needsPracticeTopics,
    continueLearningTopics,
    practiceTopics,
    subjects: subjectsSummary,
    recentPapers,
    totalPapersCount: recentPapersRaw.length,
    papersHref: "student/papers",
    mockHref: mockTopic
      ? `student/learn/${mockTopic.slug}?tab=quiz`
      : "student/learn",
    continueLearningHref: continueTopic
      ? `student/learn/${continueTopic.slug}`
      : "student/learn",
  };
}

export async function loadStudentPracticeQuizzes(
  tenant: string,
  topicIds: string[],
  opts?: { tenantId: string; studentId: string },
) {
  const auth =
    opts ??
    (await (async () => {
      const { session, tenantRow } = await requireStudent(tenant);
      return { tenantId: tenantRow.id, studentId: session.userId };
    })());
  const prisma = getPrismaClient();
  const yearId = await getActiveAcademicYearId(auth.tenantId);
  const uniqueIds = [...new Set(topicIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return [];

  const subjects = yearId
    ? await loadStudentSubjects(auth.tenantId, yearId, auth.studentId)
    : [];
  const allowed = new Map(
    subjects.flatMap((s) =>
      s.chapters.flatMap((c) =>
        c.topics.map((t) => [
          t.id,
          {
            id: t.id,
            slug: t.slug,
            title: t.title,
            number: t.number,
            subjectName: s.name,
          },
        ] as const),
      ),
    ),
  );

  const ordered = uniqueIds
    .map((id) => allowed.get(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  if (ordered.length === 0) return [];

  const quizzes = await prisma.seniorsQuiz.findMany({
    where: {
      tenantId: auth.tenantId,
      topicId: { in: ordered.map((t) => t.id) },
      status: "published",
    },
    select: { id: true, topicId: true, title: true, questions: true, publishedAt: true, updatedAt: true },
    orderBy: { createdAt: "asc" },
  });

  const quizByTopic = new Map<string, (typeof quizzes)[number]>();
  for (const q of quizzes) {
    const questions = (q.questions as unknown as SeniorsQuizQuestion[]) ?? [];
    if (questions.length === 0) continue;
    if (!quizByTopic.has(q.topicId)) quizByTopic.set(q.topicId, q);
  }

  return ordered.map((topic) => {
    const quiz = quizByTopic.get(topic.id);
    const questions = quiz
      ? ((quiz.questions as unknown as SeniorsQuizQuestion[]) ?? [])
      : [];
    return {
      topicId: topic.id,
      slug: topic.slug,
      title: topic.number ? `${topic.number} ${topic.title}` : topic.title,
      subjectName: topic.subjectName,
      quiz: quiz
        ? {
          id: quiz.id,
          title: quiz.title,
          quizVersion: (quiz.publishedAt ?? quiz.updatedAt).toISOString(),
          questions,
        }
        : null,
    };
  });
}

export async function loadStudentProgressData(tenant: string, identity?: VerifiedStudentIdentity) {
  const { session, tenantRow } = await studentLoaderIdentity(tenant, identity);
  const [subjects, quizAttempts, homework] = await Promise.all([
    getActiveAcademicYearId(tenantRow.id).then((yearId) =>
      yearId ? loadStudentSubjects(tenantRow.id, yearId, session.userId) : [],
    ),
    getPrismaClient().seniorsQuizAttempt.findMany({
      where: { tenantId: tenantRow.id, studentId: session.userId, score: { not: null }, quiz: { tenantId: tenantRow.id } },
      orderBy: { submittedAt: "desc" },
      take: 20,
      select: { id: true, quizId: true, score: true, maxScore: true, submittedAt: true, quiz: { select: { topicId: true, title: true } } },
    }),
    loadStudentHomework(tenantRow.id, session.userId, { includeSubmitted: true, currentYearOnly: true }),
  ]);
  const allTopics = subjects.flatMap((s) => s.chapters.flatMap((c) => c.topics));
  const topicsTotal = allTopics.length;
  const topicsCompleted = allTopics.filter((t) => t.progressPercent >= 100).length;
  const percent = topicsTotal > 0 ? Math.round((topicsCompleted / topicsTotal) * 100) : 0;
  const testAverage =
    quizAttempts.length > 0
      ? Math.round(
        quizAttempts.reduce((sum, a) => {
          const pct = a.maxScore ? ((a.score ?? 0) / a.maxScore) * 100 : 0;
          return sum + pct;
        }, 0) / quizAttempts.length,
      )
      : 0;

  const report = buildStudentProgress(
    subjects,
    quizAttempts.map((attempt) => ({
      id: attempt.id, quizId: attempt.quizId, quizTitle: attempt.quiz.title, topicId: attempt.quiz.topicId,
      score: attempt.score, maxScore: attempt.maxScore, submittedAt: attempt.submittedAt?.toISOString() ?? "",
    })),
    homework.filter((work) => work.submissionStatus === "graded" && work.gradedAt && Number.isFinite(new Date(work.gradedAt).getTime()))
      .sort((a, b) => new Date(b.gradedAt!).getTime() - new Date(a.gradedAt!).getTime())
      .map((work) => ({
        id: work.id, title: work.title, subject: work.subjectName, gradedAt: new Date(work.gradedAt!).toISOString(),
        score: work.score ?? null, hasFeedback: Boolean(work.feedback?.trim()),
      })),
  );

  return {
    subjects,
    report,
    progressSummary: {
      percent,
      topicsCompleted,
      topicsTotal,
      testAverage,
    },
  };
}

export async function loadStudentSchoolData(tenant: string, identity?: VerifiedStudentIdentity) {
  const { tenantRow, session } = await studentLoaderIdentity(tenant, identity);
  const prisma = getPrismaClient();
  const [profile, announcements] = await Promise.all([
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId: tenantRow.id, studentId: session.userId },
      select: { classId: true },
    }),
    prisma.seniorsAnnouncement.findMany({
      where: {
        tenantId: tenantRow.id,
        source: { in: ["school", "teacher"] },
      },
      orderBy: { publishedAt: "desc" },
    }),
  ]);
  const { isAnnouncementVisibleTo } = await import(
    "@/infrastructure/seniors/seniors-announcement-audience"
  );
  return announcements
    .filter((item) =>
      isAnnouncementVisibleTo(item, {
        role: "student",
        userId: session.userId,
        classIds: profile?.classId ? [profile.classId] : [],
      }),
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      publishedAt: item.publishedAt,
      source: (item.source === "school" ? "school" : "teacher") as "school" | "teacher",
      authorName:
        item.source === "school"
          ? "School office"
          : item.createdByName?.trim() || "Teacher",
    }));
}

export async function loadStudentTimetableData(tenant: string) {
  const { tenantRow, session } = await requireStudent(tenant);
  return loadStudentTimetable(tenantRow.id, session.userId);
}

// ─────────────────────────────────────────────────────────────
// Previous Papers Library
// ─────────────────────────────────────────────────────────────

export async function loadStudentPreviousPapersData(tenant: string, identity?: VerifiedStudentIdentity) {
  const { session, tenantRow } = await studentLoaderIdentity(tenant, identity);
  const papers = await loadStudentPreviousPapers(tenantRow.id, session.userId);

  // Derive unique subjects and chapters for client-side filtering
  const subjectMap = new Map<string, { id: string; name: string }>();
  const chapterMap = new Map<
    string,
    { id: string; name: string; number?: number; subjectId: string }
  >();
  for (const p of papers) {
    if (!subjectMap.has(p.subjectId)) subjectMap.set(p.subjectId, { id: p.subjectId, name: p.subjectName });
    if (!chapterMap.has(p.chapterId))
      chapterMap.set(p.chapterId, {
        id: p.chapterId,
        name: p.chapterName,
        number: p.chapterNumber,
        subjectId: p.subjectId,
      });
  }

  return {
    papers,
    subjects: [...subjectMap.values()],
    chapters: [...chapterMap.values()],
    totalCount: papers.length,
  };
}

export async function loadStudentPreviousPaperDetailData(
  tenant: string,
  contentId: string,
  identity?: VerifiedStudentIdentity,
) {
  const { session, tenantRow } = await studentLoaderIdentity(tenant, identity);
  return loadStudentPreviousPaperDetail(tenantRow.id, session.userId, contentId);
}
