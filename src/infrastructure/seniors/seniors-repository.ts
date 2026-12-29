import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  daysUntil,
  homeworkStatus,
  resolveContinueLearning,
} from "@/application/seniors/continue-learning";
import type {
  SeniorsExamItem,
  SeniorsExamStatus,
  SeniorsHomeworkItem,
  SeniorsHomeHomeworkItem,
  SeniorsStudentDashboardData,
  SeniorsStudentHomeDetailsData,
  SeniorsStudentHomeEssentialsData,
  SeniorsSubjectSummary,
  SeniorsTimetablePeriod,
  SeniorsTopicSummary,
  StudentExamBriefData,
  StudentExamBriefSubjectGroup,
  StudentExamBriefChapterGroup,
  StudentExamBriefTopic,
  StudentSyllabusTopicPrepStatus,
} from "@/domain/seniors/types";
// detectPaperFormat is imported dynamically in loadStudentPreviousPaperDetail
import { deriveExamStatus } from "@/domain/seniors/types";
import { isoWeekday } from "@/domain/seniors/timetable-utils";
import { seniorsDashboardsTag } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { loadClassTimetable, loadPersonalTimetable } from "@/infrastructure/seniors/seniors-timetable";

const STUDENT_DASHBOARD_REVALIDATE_SECONDS = 20;
const STUDENT_HOMEWORK_REVALIDATE_SECONDS = 20;
const STUDENT_EXAMS_REVALIDATE_SECONDS = 30;
const ACADEMIC_YEAR_REVALIDATE_SECONDS = 60;

export const getActiveAcademicYearId = cache(
  async (tenantId: string): Promise<string | null> => {
    return unstable_cache(
      async () => {
        const prisma = getPrismaClient();
        const year = await prisma.seniorsAcademicYear.findFirst({
          where: { tenantId, isActive: true },
          orderBy: { createdAt: "desc" },
        });
        return year?.id ?? null;
      },
      ["active-academic-year", tenantId],
      { revalidate: ACADEMIC_YEAR_REVALIDATE_SECONDS, tags: [seniorsDashboardsTag(tenantId)] },
    )();
  },
);

export const loadStudentSubjects = cache(
  async (
    tenantId: string,
    academicYearId: string,
    studentId: string,
  ): Promise<SeniorsSubjectSummary[]> => {
    const prisma = getPrismaClient();
    const profile = await prisma.seniorsStudentProfile.findFirst({
      where: { tenantId, studentId },
      select: { classId: true },
    });

    // A student with no class assigned must not see any course material.
    if (!profile?.classId) return [];

    // Cache the curriculum and student progress, but keep personal bookmarks dynamic
    const curriculumPromise = unstable_cache(
      async () => {
        return prisma.seniorsSubject.findMany({
          where: {
            tenantId,
            classId: profile.classId,
          },
          include: {
            chapters: {
              orderBy: { sortOrder: "asc" },
              include: {
                topics: {
                  where: { academicYearId },
                  orderBy: { sortOrder: "asc" },
                  include: {
                    contents: { select: { contentType: true } },
                    progress: {
                      where: { studentId },
                      select: { progressPercent: true, lastVisitedAt: true },
                    },
                  },
                },
              },
            },
          },
          orderBy: { sortOrder: "asc" },
        });
      },
      ["student-subjects-curriculum", tenantId, profile.classId, academicYearId, studentId],
      {
        revalidate: 30,
        tags: [`student-subjects-${tenantId}-${studentId}`, seniorsDashboardsTag(tenantId)],
      },
    )();

    // Student-specific bookmarks are resolved uncached directly from DB to prevent freezing stale states
    const bookmarkPromise = studentId
      ? prisma.seniorsAnalyticsEvent.findMany({
          where: {
            tenantId,
            userId: studentId,
            eventType: "topic_starred",
          },
          select: { metadata: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        })
      : [];

    const [subjects, starEvents] = await Promise.all([curriculumPromise, bookmarkPromise]);

    const starredTopicIds = new Set<string>();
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
      if (meta?.topicId) {
        if (meta.isStarred) {
          starredTopicIds.add(meta.topicId);
        } else {
          starredTopicIds.delete(meta.topicId);
        }
      }
    }

    return subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      chapters: subject.chapters.map((chapter) => {
        const topics: SeniorsTopicSummary[] = chapter.topics.map((topic) => ({
          id: topic.id,
          slug: topic.slug,
          number: topic.number,
          title: topic.title,
          contentStatus: topic.contentStatus as SeniorsTopicSummary["contentStatus"],
          progressPercent: topic.progress[0]?.progressPercent ?? 0,
          hasNotes: topic.contents.some((c) => c.contentType === "notes"),
          isStarred: starredTopicIds.has(topic.id),
          lastVisitedAt: topic.progress[0]?.lastVisitedAt
            ? typeof topic.progress[0].lastVisitedAt === "string"
              ? topic.progress[0].lastVisitedAt
              : topic.progress[0].lastVisitedAt instanceof Date
                ? topic.progress[0].lastVisitedAt.toISOString()
                : new Date(topic.progress[0].lastVisitedAt).toISOString()
            : null,
        }));
        return {
          id: chapter.id,
          number: chapter.number,
          name: chapter.name,
          topicCount: topics.length,
          completedCount: topics.filter((t) => t.progressPercent >= 100).length,
          topics,
        };
      }),
    }));
  },
);

export const getTeacherScope = cache(async (tenantId: string, teacherId: string) => {
  // React cache dedupes within the request, but assignment revocation is never stale across requests.
  const rows = await getPrismaClient().seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId, class: { tenantId }, subject: { tenantId, class: { tenantId } } },
    include: {
      class: { select: { id: true, name: true, section: true } },
      subject: { select: { id: true, name: true, classId: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const assignments = rows.filter((row) => row.classId === row.subject.classId).map((row) => ({
    id: row.id, classId: row.classId, className: row.class.name, section: row.class.section,
    subjectId: row.subjectId, subjectName: row.subject.name,
  }));
  return {
    hasAssignments: assignments.length > 0,
    classIds: [...new Set(assignments.map((a) => a.classId))],
    subjectIds: [...new Set(assignments.map((a) => a.subjectId))],
    assignments,
  };
});

export async function loadStudentHomeworkForClass(
  tenantId: string,
  studentId: string,
  classId: string | null,
  options?: { includeSubmitted?: boolean; currentYearOnly?: boolean },
): Promise<SeniorsHomeworkItem[]> {
  const includeSubmitted = options?.includeSubmitted ? "all" : "open";
  const currentYearOnly = options?.currentYearOnly === true;
  return unstable_cache(
    async () => {
      const prisma = getPrismaClient();
      const assignments = await prisma.seniorsAssignment.findMany({
        where: {
          tenantId,
          OR: [
            { targetClassId: null },
            ...(classId ? [{ targetClassId: classId }] : []),
          ],
          ...(currentYearOnly ? { academicYear: { tenantId, isActive: true, isArchived: false } } : {}),
          // Filter completed work in the query, BEFORE any bound, so older
          // completed submissions cannot consume all the open-work slots.
          ...(includeSubmitted === "open" ? {
            submissions: { none: { tenantId, studentId, status: { in: ["submitted", "graded"] } } },
          } : {}),
        },
        include: { submissions: { where: { tenantId, studentId } } },
        orderBy: [{ dueAt: "asc" }, { id: "asc" }],
        // Student classwork is one active school year. The student view has
        // no pagination, so do not silently cut off its assignments at 50.
        ...(currentYearOnly ? {} : { take: 50 }),
      });

      return assignments
        .map((a) => {
          const sub = a.submissions[0];
          const hasDraft =
            sub?.status === "pending" &&
            Boolean(
              (sub.answerText && sub.answerText.trim().length > 0) ||
                (sub.attachmentUrls && sub.attachmentUrls.length > 0),
            );
          return {
            id: a.id,
            title: a.title,
            subjectName: a.subjectName,
            chapterName: a.chapterName,
            dueAt: a.dueAt,
            questionCount: a.questionCount,
            maxMarks: a.maxMarks,
            status: homeworkStatus(a.dueAt),
            submissionStatus: (sub?.status as "pending" | "submitted" | "graded") ?? "pending",
            answerText: sub?.answerText ?? "",
            score: sub?.score ?? null,
            feedback: sub?.feedback ?? "",
            gradedAt: sub?.gradedAt ?? null,
            attachmentUrls: sub?.attachmentUrls ?? [],
            assignmentAttachmentUrls: a.attachmentUrls ?? [],
            hasDraft,
          };
        });
    },
    ["student-homework", tenantId, studentId, classId ?? "none", includeSubmitted, currentYearOnly ? "current-year" : "legacy"],
    {
      revalidate: STUDENT_HOMEWORK_REVALIDATE_SECONDS,
      tags: [seniorsDashboardsTag(tenantId)],
    },
  )();
}

/** Home displays only five open and five recently graded cards. Keep the
 * full Classwork loader separate, and never fetch draft/answer/attachment data here. */
export async function loadStudentHomeHomework(
  tenantId: string,
  studentId: string,
  classId: string | null,
): Promise<{ homework: SeniorsHomeHomeworkItem[]; homeworkReturned: SeniorsHomeHomeworkItem[] }> {
  const prisma = getPrismaClient();
  const scope = {
    tenantId,
    OR: [
      { targetClassId: null },
      ...(classId ? [{ targetClassId: classId }] : []),
    ],
    academicYear: { tenantId, isActive: true, isArchived: false },
  };
  const fields = {
    id: true, title: true, subjectName: true, chapterName: true,
    dueAt: true, questionCount: true,
  } as const;
  const [open, graded] = await Promise.all([
    prisma.seniorsAssignment.findMany({
      where: {
        ...scope,
        submissions: { none: { tenantId, studentId, status: { in: ["submitted", "graded"] } } },
      },
      select: fields,
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
      take: 5,
    }),
    prisma.seniorsAssignmentSubmission.findMany({
      where: { tenantId, studentId, status: "graded", assignment: scope },
      select: { score: true, feedback: true, assignment: { select: fields } },
      orderBy: [
        { gradedAt: { sort: "desc", nulls: "last" } },
        { assignment: { dueAt: "asc" } },
        { assignment: { id: "asc" } },
      ],
      take: 5,
    }),
  ]);
  const now = new Date();
  return {
    homework: open.map((a) => ({ ...a, status: homeworkStatus(a.dueAt, now) })),
    homeworkReturned: graded.map(({ assignment, score, feedback }) => ({
      ...assignment, score, feedback, status: homeworkStatus(assignment.dueAt, now),
    })),
  };
}

export async function loadStudentHomework(
  tenantId: string,
  studentId: string,
  options?: { includeSubmitted?: boolean; currentYearOnly?: boolean },
): Promise<SeniorsHomeworkItem[]> {
  const profile = await getPrismaClient().seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });
  return loadStudentHomeworkForClass(tenantId, studentId, profile?.classId ?? null, options);
}

export async function loadHomeworkDetail(
  tenantId: string,
  assignmentId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();
  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });
  const assignment = await prisma.seniorsAssignment.findFirst({
    where: {
      id: assignmentId,
      tenantId,
      OR: [
        { targetClassId: null },
        ...(profile?.classId ? [{ targetClassId: profile.classId }] : []),
      ],
    },
    include: {
      submissions: { where: { tenantId, studentId } },
    },
  });
  if (!assignment) return null;
  const sub = assignment.submissions[0];
  const isFinalized = sub?.status === "submitted" || sub?.status === "graded";
  const hasDraftContent =
    !isFinalized &&
    sub?.status === "pending" &&
    Boolean(sub.answerText?.trim() || (sub.attachmentUrls && sub.attachmentUrls.length > 0));

  return {
    id: assignment.id,
    title: assignment.title,
    description: assignment.description,
    subjectName: assignment.subjectName,
    chapterName: assignment.chapterName,
    dueAt: assignment.dueAt,
    assignedAt: assignment.createdAt,
    teacherName: assignment.createdByName?.trim() || null,
    questionCount: assignment.questionCount,
    maxMarks: assignment.maxMarks,
    attachmentUrls: assignment.attachmentUrls ?? [],
    status: homeworkStatus(assignment.dueAt),
    submissionStatus: (sub?.status as "pending" | "submitted" | "graded") ?? "pending",
    answerText: sub?.answerText ?? "",
    submissionAttachmentUrls: sub?.attachmentUrls ?? [],
    score: sub?.score ?? null,
    corrections: sub?.status === "graded" ? sub.corrections : [],
    feedback: sub?.feedback ?? "",
    gradedAt: sub?.gradedAt ?? null,
    hasDraft: hasDraftContent,
    draft:
      hasDraftContent && sub
        ? {
            id: sub.id,
            answerText: sub.answerText,
            attachmentUrls: sub.attachmentUrls,
            version: 1,
            updatedAt: sub.updatedAt,
          }
        : null,
  };
}

export async function loadStudentExams(tenantId: string, studentId: string): Promise<SeniorsExamItem[]> {
  return unstable_cache(
    async () => {
      const prisma = getPrismaClient();
      const profile = await prisma.seniorsStudentProfile.findFirst({
        where: { tenantId, studentId },
        select: { classId: true },
      });
      const whereClause = {
        tenantId,
        examAt: { gte: new Date() },
        OR: [
          { targetClassId: null },
          ...(profile?.classId ? [{ targetClassId: profile.classId }] : []),
        ],
      };

      try {
        const exams = await prisma.seniorsExam.findMany({
          where: whereClause,
          include: {
            topicLinks: {
              select: { topicId: true },
            },
          },
          orderBy: { examAt: "asc" },
          take: 10,
        });
        return exams.map((e) => ({
          id: e.id,
          title: e.title,
          subjectName: e.subjectName,
          examAt: e.examAt,
          daysLeft: daysUntil(e.examAt),
          durationMinutes: e.durationMinutes ?? null,
          totalMarks: e.totalMarks ?? null,
          passingMarks: e.passingMarks ?? null,
          instructions: e.instructions ?? null,
          status: (e.status as SeniorsExamStatus) ?? "scheduled",
          topicIds: e.topicLinks ? e.topicLinks.map((l) => l.topicId) : [],
        }));
      } catch (err: unknown) {
        // Resilient fallback for databases where migration has not been run
        try {
          const legacyExams = await prisma.seniorsExam.findMany({
            where: whereClause,
            select: {
              id: true,
              title: true,
              subjectName: true,
              examAt: true,
            },
            orderBy: { examAt: "asc" },
            take: 10,
          });
          return legacyExams.map((e) => ({
            id: e.id,
            title: e.title,
            subjectName: e.subjectName,
            examAt: e.examAt,
            daysLeft: daysUntil(e.examAt),
            durationMinutes: null,
            totalMarks: null,
            passingMarks: null,
            instructions: null,
            status: "scheduled" as SeniorsExamStatus,
            topicIds: [],
          }));
        } catch (fallbackErr: unknown) {
          console.error("[seniors-repository] loadStudentExams failed:", fallbackErr instanceof Error ? fallbackErr.name : "UnknownError");
          return [];
        }
      }
    },
    ["student-exams", tenantId, studentId],
    {
      revalidate: STUDENT_EXAMS_REVALIDATE_SECONDS,
      tags: [seniorsDashboardsTag(tenantId)],
    },
  )();
}

export async function loadStudentExamBrief(
  tenantId: string,
  studentId: string,
  examId: string,
): Promise<StudentExamBriefData | null> {
  const prisma = getPrismaClient();
  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });

  const whereClause = {
    id: examId,
    tenantId,
    OR: [
      { targetClassId: null },
      ...(profile?.classId ? [{ targetClassId: profile.classId }] : []),
    ],
  };

  let examRaw: any = null;

  try {
    examRaw = await prisma.seniorsExam.findFirst({
      where: whereClause,
      include: {
        targetClass: { select: { id: true, name: true, section: true } },
        topicLinks: {
          select: {
            topic: {
              select: {
                id: true,
                slug: true,
                number: true,
                title: true,
                chapter: {
                  select: {
                    id: true,
                    number: true,
                    name: true,
                    subject: {
                      select: {
                        id: true,
                        name: true,
                      },
                    },
                  },
                },
                quizzes: {
                  where: { status: "published" },
                  select: {
                    id: true,
                    attempts: {
                      where: { studentId },
                      orderBy: { createdAt: "desc" },
                      take: 1,
                      select: { score: true, maxScore: true },
                    },
                  },
                },
                progress: {
                  where: { studentId },
                  select: { progressPercent: true, lastVisitedAt: true },
                },
              },
            },
          },
        },
      },
    });
  } catch {
    // Resilient fallback for unmigrated database schema
    try {
      examRaw = await prisma.seniorsExam.findFirst({
        where: whereClause,
        select: {
          id: true,
          title: true,
          subjectName: true,
          examAt: true,
          targetClassId: true,
          className: true,
          targetClass: { select: { id: true, name: true, section: true } },
        },
      });
    } catch {
      return null;
    }
  }

  if (!examRaw) return null;

  const explicitStatus = (examRaw.status as SeniorsExamStatus) ?? "scheduled";
  const derivedStatus = deriveExamStatus({
    examAt: examRaw.examAt,
    status: explicitStatus,
  });

  const rawLinks = Array.isArray(examRaw.topicLinks) ? examRaw.topicLinks : [];

  let notStartedCount = 0;
  let inProgressCount = 0;
  let quizAttemptedCount = 0;
  let needsReviewCount = 0;

  // Group topics by Subject -> Chapter
  const subjectsMap = new Map<string, {
    subjectId: string;
    subjectName: string;
    chaptersMap: Map<string, {
      chapterId: string;
      chapterName: string;
      chapterNumber?: number;
      topics: StudentExamBriefTopic[];
    }>;
  }>();

  for (const link of rawLinks) {
    const topic = link.topic;
    if (!topic || !topic.chapter || !topic.chapter.subject) continue;

    const sub = topic.chapter.subject;
    const ch = topic.chapter;

    const progress = topic.progress?.[0]?.progressPercent ?? 0;
    const quiz = topic.quizzes?.[0];
    const latestAttempt = quiz?.attempts?.[0];

    let lastQuizPercent: number | null = null;
    if (latestAttempt && latestAttempt.score != null && latestAttempt.maxScore && latestAttempt.maxScore > 0) {
      lastQuizPercent = Math.round((latestAttempt.score / latestAttempt.maxScore) * 100);
    }

    let prepStatus: StudentSyllabusTopicPrepStatus;
    let prepStatusLabel: string;

    if (lastQuizPercent != null) {
      if (lastQuizPercent < 60) {
        prepStatus = "needs_review";
        prepStatusLabel = `Needs review (${lastQuizPercent}%)`;
        needsReviewCount++;
      } else {
        prepStatus = "quiz_attempted";
        prepStatusLabel = `Quiz attempted (${lastQuizPercent}%)`;
        quizAttemptedCount++;
      }
    } else if (progress > 0) {
      prepStatus = "in_progress";
      prepStatusLabel = `In progress (${progress}%)`;
      inProgressCount++;
    } else {
      prepStatus = "not_started";
      prepStatusLabel = "Not started";
      notStartedCount++;
    }

    const briefTopic: StudentExamBriefTopic = {
      id: topic.id,
      slug: topic.slug,
      number: topic.number,
      title: topic.title,
      chapterName: ch.name,
      chapterNumber: ch.number,
      subjectName: sub.name,
      progressPercent: progress,
      hasQuiz: Boolean(quiz),
      lastQuizPercent,
      prepStatus,
      prepStatusLabel,
    };

    if (!subjectsMap.has(sub.id)) {
      subjectsMap.set(sub.id, {
        subjectId: sub.id,
        subjectName: sub.name,
        chaptersMap: new Map(),
      });
    }

    const subEntry = subjectsMap.get(sub.id)!;
    if (!subEntry.chaptersMap.has(ch.id)) {
      subEntry.chaptersMap.set(ch.id, {
        chapterId: ch.id,
        chapterName: ch.name,
        chapterNumber: ch.number,
        topics: [],
      });
    }

    subEntry.chaptersMap.get(ch.id)!.topics.push(briefTopic);
  }

  const syllabusGroups: StudentExamBriefSubjectGroup[] = [];
  for (const sub of subjectsMap.values()) {
    const chapters: StudentExamBriefChapterGroup[] = [];
    for (const ch of sub.chaptersMap.values()) {
      chapters.push({
        chapterId: ch.chapterId,
        chapterName: ch.chapterName,
        chapterNumber: ch.chapterNumber,
        topics: ch.topics,
      });
    }
    syllabusGroups.push({
      subjectId: sub.subjectId,
      subjectName: sub.subjectName,
      chapters,
    });
  }

  const className = examRaw.targetClass
    ? `${examRaw.targetClass.name}${examRaw.targetClass.section ? ` ${examRaw.targetClass.section}` : ""}`
    : examRaw.className?.trim() || null;

  return {
    id: examRaw.id,
    title: examRaw.title,
    subjectName: examRaw.subjectName,
    examAt: examRaw.examAt,
    daysLeft: daysUntil(examRaw.examAt),
    className,
    durationMinutes: examRaw.durationMinutes ?? null,
    totalMarks: examRaw.totalMarks ?? null,
    passingMarks: examRaw.passingMarks ?? null,
    instructions: examRaw.instructions ?? null,
    status: derivedStatus,
    explicitStatus,
    summary: {
      totalTopics: rawLinks.length,
      notStartedCount,
      inProgressCount,
      quizAttemptedCount,
      needsReviewCount,
    },
    syllabusGroups,
  };
}

async function loadStudentHomeExamsForClass(
  tenantId: string,
  classId: string | null,
): Promise<SeniorsExamItem[]> {
  return unstable_cache(
    async () => {
      const exams = await getPrismaClient().seniorsExam.findMany({
        where: {
          tenantId,
          examAt: { gte: new Date() },
          OR: [
            { targetClassId: null },
            ...(classId ? [{ targetClassId: classId }] : []),
          ],
        },
        select: {
          id: true,
          title: true,
          subjectName: true,
          examAt: true,
          durationMinutes: true,
          totalMarks: true,
          passingMarks: true,
          instructions: true,
          status: true,
        },
        orderBy: { examAt: "asc" },
        take: 5,
      });
      return exams.map((e) => ({
        id: e.id,
        title: e.title,
        subjectName: e.subjectName,
        examAt: e.examAt,
        daysLeft: daysUntil(e.examAt),
        durationMinutes: e.durationMinutes ?? null,
        totalMarks: e.totalMarks ?? null,
        passingMarks: e.passingMarks ?? null,
        instructions: e.instructions ?? null,
        status: (e.status as SeniorsExamStatus) ?? "scheduled",
        topicIds: [],
      }));
    },
    ["student-home-exams", tenantId, classId ?? "none"],
    {
      revalidate: STUDENT_EXAMS_REVALIDATE_SECONDS,
      tags: [seniorsDashboardsTag(tenantId)],
    },
  )();
}

async function loadStudentHomeTopics(
  tenantId: string,
  academicYearId: string,
  studentId: string,
  classId: string | null,
): Promise<SeniorsTopicSummary[]> {
  if (!classId) return [];
  const prisma = getPrismaClient();
  const [topics, progressRows] = await Promise.all([
    unstable_cache(
      async () =>
        prisma.seniorsTopic.findMany({
          where: {
            tenantId,
            academicYearId,
            chapter: { tenantId, subject: { tenantId, classId } },
          },
          select: {
            id: true,
            slug: true,
            number: true,
            title: true,
            contentStatus: true,
            contents: { where: { contentType: "notes" }, take: 1, select: { id: true } },
          },
          orderBy: [
            { chapter: { subject: { sortOrder: "asc" } } },
            { chapter: { sortOrder: "asc" } },
            { sortOrder: "asc" },
          ],
        }),
      ["student-home-class-topics", tenantId, classId, academicYearId],
      { revalidate: 30, tags: [seniorsDashboardsTag(tenantId)] },
    )(),
    prisma.seniorsTopicProgress.findMany({
      where: { tenantId, studentId },
      select: { topicId: true, progressPercent: true },
    }),
  ]);

  const progressByTopic = new Map(progressRows.map((p) => [p.topicId, p.progressPercent]));
  return topics.map((topic) => ({
    id: topic.id,
    slug: topic.slug,
    number: topic.number,
    title: topic.title,
    contentStatus: topic.contentStatus as SeniorsTopicSummary["contentStatus"],
    progressPercent: progressByTopic.get(topic.id) ?? 0,
    hasNotes: topic.contents.length > 0,
  }));
}

export async function loadStudentHomeEssentials(
  tenantSlug: string,
  tenantId: string,
  studentId: string,
  studentName: string,
): Promise<SeniorsStudentHomeEssentialsData | null> {
  return unstable_cache(
    async () =>
      loadStudentHomeEssentialsUncached(tenantSlug, tenantId, studentId, studentName),
    ["student-home-essentials-v2", tenantSlug, tenantId, studentId, studentName],
    {
      revalidate: STUDENT_DASHBOARD_REVALIDATE_SECONDS,
      tags: [seniorsDashboardsTag(tenantId)],
    },
  )();
}

async function loadStudentHomeEssentialsUncached(
  tenantSlug: string,
  tenantId: string,
  studentId: string,
  studentName: string,
): Promise<SeniorsStudentHomeEssentialsData | null> {
  const prisma = getPrismaClient();
  const [academicYearId, profile, settings, quizAttempts] = await Promise.all([
    getActiveAcademicYearId(tenantId),
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId, studentId },
      select: { classId: true, class: { select: { name: true } } },
    }),
    prisma.seniorsSchoolSettings.findUnique({
      where: { tenantId },
      select: { schoolName: true },
    }),
    prisma.seniorsQuizAttempt.findMany({
      where: { tenantId, studentId, score: { not: null } },
      select: { score: true, maxScore: true },
      orderBy: { submittedAt: "desc" },
      take: 5,
    }),
  ]);
  if (!academicYearId) return null;

  const classId = profile?.classId ?? null;
  const [allTopics, { homework, homeworkReturned }, exams] = await Promise.all([
    loadStudentHomeTopics(tenantId, academicYearId, studentId, classId),
    loadStudentHomeHomework(tenantId, studentId, classId),
    loadStudentHomeExamsForClass(tenantId, classId),
  ]);

  const topicsTotal = allTopics.length;
  // Same rule as Learn / subject cards: progressPercent >= 100
  const topicsCompleted = allTopics.filter((t) => t.progressPercent >= 100).length;
  const progressPercent =
    topicsTotal > 0 ? Math.round((topicsCompleted / topicsTotal) * 100) : 0;

  const testAverage =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((sum, a) => {
            const pct = a.maxScore ? ((a.score ?? 0) / a.maxScore) * 100 : 0;
            return sum + pct;
          }, 0) / quizAttempts.length,
        )
      : 0;

  const sitePath = (segment: string) => `/${tenantSlug}/${segment}`;

  return {
    studentName,
    className: profile?.class?.name || "Class not assigned",
    schoolName: settings?.schoolName || "Greenwood High School",
    continueLearning: resolveContinueLearning({
      homework,
      exams,
      topics: allTopics,
      topicHref: (slug) => sitePath(`student/learn/${slug}`),
      homeworkHref: (id) => sitePath(`student/homework/${id}`),
      examPrepHref: sitePath("student/exam-prep"),
    }),
    homeworkDue: homework,
    homeworkReturned,
    upcomingExams: exams.slice(0, 5),
    progressSummary: {
      percent: progressPercent,
      topicsCompleted,
      topicsTotal,
      testAverage,
    },
  };
}

export async function loadStudentHomeDetails(
  tenantId: string,
  studentId: string,
): Promise<SeniorsStudentHomeDetailsData> {
  return unstable_cache(
    async () => loadStudentHomeDetailsUncached(tenantId, studentId),
    ["student-home-details", tenantId, studentId],
    {
      revalidate: STUDENT_DASHBOARD_REVALIDATE_SECONDS,
      tags: [seniorsDashboardsTag(tenantId)],
    },
  )();
}

async function loadStudentHomeDetailsUncached(
  tenantId: string,
  studentId: string,
): Promise<SeniorsStudentHomeDetailsData> {
  const prisma = getPrismaClient();
  const [profile, personalPeriods, announcements, teacherAnnouncements] = await Promise.all([
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId, studentId },
      select: {
        classId: true,
        class: {
          select: {
            name: true,
            section: true,
            subjects: { orderBy: { sortOrder: "asc" }, select: { name: true } },
          },
        },
      },
    }),
    loadPersonalTimetable(tenantId, studentId),
    prisma.seniorsAnnouncement.findMany({
      where: { tenantId, source: "school" },
      orderBy: { publishedAt: "desc" },
      take: 40,
    }),
    prisma.seniorsAnnouncement.findMany({
      where: { tenantId, source: "teacher" },
      orderBy: { publishedAt: "desc" },
      take: 40,
    }),
  ]);

  const schoolPeriods = profile?.classId
    ? await loadClassTimetable(tenantId, profile.classId)
    : ([] as SeniorsTimetablePeriod[]);

  const { isAnnouncementVisibleTo } = await import(
    "@/infrastructure/seniors/seniors-announcement-audience"
  );
  const studentClassIds = profile?.classId ? [profile.classId] : [];
  const visibleSchool = announcements.filter((item) =>
    isAnnouncementVisibleTo(item, {
      role: "student",
      userId: studentId,
      classIds: studentClassIds,
    }),
  );
  const visibleTeacher = teacherAnnouncements.filter((item) =>
    isAnnouncementVisibleTo(item, {
      role: "student",
      userId: studentId,
      classIds: studentClassIds,
    }),
  );

  const className = profile?.class
    ? [profile.class.name, profile.class.section].filter(Boolean).join(" ").trim()
    : "";

  return {
    announcements: visibleSchool.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      publishedAt: a.publishedAt,
    })),
    teacherUpdates: visibleTeacher.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      teacherName: a.createdByName || "Teacher",
      publishedAt: a.publishedAt,
    })),
    timetable: {
      className,
      schoolPeriods,
      personalPeriods,
      periods: schoolPeriods,
      subjectOptions: profile?.class?.subjects.map((s) => s.name) ?? [],
      todayDayOfWeek: isoWeekday(),
    },
  };
}

export async function loadStudentDashboard(
  tenantSlug: string,
  tenantId: string,
  studentId: string,
  studentName: string,
): Promise<SeniorsStudentDashboardData | null> {
  return unstable_cache(
    async () => loadStudentDashboardUncached(tenantSlug, tenantId, studentId, studentName),
    ["student-dashboard", tenantSlug, tenantId, studentId, studentName],
    {
      revalidate: STUDENT_DASHBOARD_REVALIDATE_SECONDS,
      tags: [seniorsDashboardsTag(tenantId)],
    },
  )();
}

async function loadStudentDashboardUncached(
  tenantSlug: string,
  tenantId: string,
  studentId: string,
  studentName: string,
): Promise<SeniorsStudentDashboardData | null> {
  const [essentials, details] = await Promise.all([
    loadStudentHomeEssentialsUncached(tenantSlug, tenantId, studentId, studentName),
    loadStudentHomeDetailsUncached(tenantId, studentId),
  ]);
  if (!essentials) return null;
  return { ...essentials, ...details };
}

export async function loadTopicBySlug(
  tenantId: string,
  slug: string,
  studentId?: string,
) {
  const prisma = getPrismaClient();
  const [academicYearId, profile] = await Promise.all([
    getActiveAcademicYearId(tenantId),
    studentId
      ? prisma.seniorsStudentProfile.findFirst({
          where: { tenantId, studentId },
          select: { classId: true },
        })
      : Promise.resolve(null),
  ]);
  if (!academicYearId) return null;
  if (studentId && !profile?.classId) return null;

  const topic = await prisma.seniorsTopic.findFirst({
    where: { tenantId, slug, academicYearId },
    include: {
      chapter: { include: { subject: { include: { class: true } } } },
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
      progress: studentId ? { where: { studentId } } : false,
    },
  });
  if (!topic) return null;

  // Class-gate direct topic access: a student may only open topics that
  // belong to their assigned class. No class = no access.
  if (studentId && topic.chapter.subject.classId !== profile?.classId) {
    return null;
  }

  const quizzes = await prisma.seniorsQuiz.findMany({
    where: { tenantId, topicId: topic.id, status: "published" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      questions: true,
      status: true,
    },
  });

  return { ...topic, quizzes };
}

// ─────────────────────────────────────────────────────────────
// Previous Papers Library
// ─────────────────────────────────────────────────────────────

export async function loadStudentPreviousPapers(
  tenantId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();

  // Resolve the student's classId — no class = no access
  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });
  if (!profile?.classId) return [];

  // Fetch previous_paper content records for topics in the student's class.
  // Do NOT load body in list view to avoid memory pressure on large datasets.
  const records = await prisma.seniorsTopicContent.findMany({
    where: {
      tenantId,
      contentType: "previous_paper",
      status: "published",
      topic: {
        chapter: {
          subject: { classId: profile.classId },
        },
      },
    },
    select: {
      id: true,
      title: true,
      fileUrl: true,
      bodyFormat: true,
      body: false, // excluded from list view
      publishedAt: true,
      sortOrder: true,
      topic: {
        select: {
          id: true,
          title: true,
          number: true,
          slug: true,
          chapter: {
            select: {
              id: true,
              name: true,
              sortOrder: true,
              subject: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [{ topic: { chapter: { sortOrder: "asc" } } }, { sortOrder: "asc" }, { publishedAt: "desc" }],
  });

  return records.map((r) => {
    // detect format without loading body
    const hasFile = Boolean(r.fileUrl?.trim());
    let format: string;
    let formatLabel: string;
    if (hasFile) {
      const lower = (r.fileUrl ?? "").toLowerCase();
      if (lower.endsWith(".pdf") || lower.includes(".pdf?") || lower.includes("application/pdf")) {
        format = "pdf"; formatLabel = "PDF Document";
      } else if (/\.(jpg|jpeg|png|webp|gif|svg)(\?.*)?$/i.test(r.fileUrl ?? "")) {
        format = "document"; formatLabel = "Image scan";
      } else {
        format = "document"; formatLabel = "Document URL";
      }
    } else {
      format = r.bodyFormat === "markdown" ? "markdown" : "html";
      formatLabel = r.bodyFormat === "markdown" ? "Markdown" : "HTML content";
    }

    return {
      id: r.id,
      title: r.title,
      subjectId: r.topic.chapter.subject.id,
      subjectName: r.topic.chapter.subject.name,
      chapterId: r.topic.chapter.id,
      chapterName: r.topic.chapter.name,
      chapterNumber: r.topic.chapter.sortOrder ?? undefined,
      topicId: r.topic.id,
      topicTitle: r.topic.title,
      topicNumber: r.topic.number ?? undefined,
      topicSlug: r.topic.slug,
      format,
      formatLabel,
      fileUrl: r.fileUrl ?? undefined,
      hasContent: true,
      publishedAt: r.publishedAt ?? undefined,
    };
  });
}

export async function loadStudentPreviousPaperDetail(
  tenantId: string,
  studentId: string,
  contentId: string,
) {
  const prisma = getPrismaClient();

  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });
  if (!profile?.classId) return null;

  const record = await prisma.seniorsTopicContent.findFirst({
    where: {
      id: contentId,
      tenantId,
      contentType: "previous_paper",
      status: "published",
      topic: {
        chapter: {
          subject: { classId: profile.classId },
        },
      },
    },
    select: {
      id: true,
      title: true,
      body: true,
      bodyFormat: true,
      fileUrl: true,
      publishedAt: true,
      uploadedByName: true,
      topic: {
        select: {
          id: true,
          title: true,
          number: true,
          slug: true,
          chapter: {
            select: {
              id: true,
              name: true,
              sortOrder: true,
              subject: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!record) return null;

  const { detectPaperFormat } = await import("@/domain/seniors/types");
  const { format, formatLabel } = detectPaperFormat(
    record.fileUrl,
    record.body,
    record.bodyFormat,
  );

  return {
    id: record.id,
    title: record.title,
    subjectId: record.topic.chapter.subject.id,
    subjectName: record.topic.chapter.subject.name,
    chapterId: record.topic.chapter.id,
    chapterName: record.topic.chapter.name,
    chapterNumber: record.topic.chapter.sortOrder ?? undefined,
    topicId: record.topic.id,
    topicTitle: record.topic.title,
    topicNumber: record.topic.number ?? undefined,
    topicSlug: record.topic.slug,
    format,
    formatLabel,
    fileUrl: record.fileUrl ?? undefined,
    hasContent: Boolean(record.body?.trim() || record.fileUrl?.trim()),
    publishedAt: record.publishedAt ?? undefined,
    body: record.body ?? "",
    bodyFormat: record.bodyFormat ?? "html",
    uploadedByName: record.uploadedByName ?? undefined,
  };
}

export async function trackSeniorsEvent(
  tenantId: string,
  eventType: string,
  userId?: string,
  role?: string,
  metadata: Record<string, unknown> = {},
) {
  const prisma = getPrismaClient();
  await prisma.seniorsAnalyticsEvent.create({
    data: {
      tenantId,
      eventType,
      userId,
      role,
      metadata: metadata as object,
    },
  });
}
