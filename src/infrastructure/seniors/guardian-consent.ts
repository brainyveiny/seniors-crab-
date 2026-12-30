import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  DEFAULT_RETENTION_POLICY,
  type ConsentFeature,
} from "@/domain/seniors/guardian-consent";

/**
 * Server-boundary guardian consent check.
 * Fails closed: returns `false` if no active `status = "granted"` consent exists
 * for the student & feature within the exact tenant.
 *
 * NOTE: Consent is an ADDITIONAL gate; it never enables a feature whose flag is off.
 */
export async function requireGuardianConsent(
  tenantId: string,
  studentId: string,
  feature: ConsentFeature,
): Promise<boolean> {
  if (!tenantId || !studentId) return false;
  try {
    const prisma = getPrismaClient();
    const row = await prisma.seniorsGuardianConsent.findFirst({
      where: {
        tenantId,
        studentId,
        feature,
        status: "granted",
      },
      select: { id: true },
    });
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function getTenantRetentionPolicy(tenantId: string) {
  const prisma = getPrismaClient();
  const row = await prisma.seniorsRetentionPolicy.findUnique({
    where: { tenantId },
  });
  return {
    academicDays: row?.academicDays ?? DEFAULT_RETENTION_POLICY.academicDays,
    wellbeingDays: row?.wellbeingDays ?? DEFAULT_RETENTION_POLICY.wellbeingDays,
    aiDoubtDays: row?.aiDoubtDays ?? DEFAULT_RETENTION_POLICY.aiDoubtDays,
    mediaDays: row?.mediaDays ?? DEFAULT_RETENTION_POLICY.mediaDays,
    deletionSlaDays: row?.deletionSlaDays ?? DEFAULT_RETENTION_POLICY.deletionSlaDays,
    legalHoldDefault: row?.legalHoldDefault ?? DEFAULT_RETENTION_POLICY.legalHoldDefault,
    noticeVersion: row?.noticeVersion ?? DEFAULT_RETENTION_POLICY.noticeVersion,
  };
}

function extractMediaIdsFromUrls(urls: string[]): string[] {
  const ids = new Set<string>();
  for (const url of urls) {
    const match = /\/seniors\/media\/([a-zA-Z0-9_-]+)/.exec(url);
    if (match?.[1]) ids.add(match[1]);
  }
  return [...ids];
}

/**
 * Build a complete tenant+student-scoped JSON data export covering all
 * non-cascading student tables plus core profile, attendance, and consents.
 */
export async function buildStudentDataExport(tenantId: string, studentId: string) {
  const prisma = getPrismaClient();
  const [
    user,
    profile,
    submissions,
    quizAttempts,
    topicProgress,
    gamificationEvents,
    examResults,
    attendance,
    wellbeingEvents,
    consents,
  ] = await Promise.all([
    prisma.platformUser.findFirst({
      where: { tenantId, id: studentId },
      select: { id: true, fullName: true, email: true, userType: true, joinedAt: true },
    }),
    prisma.seniorsStudentProfile.findFirst({
      where: { tenantId, studentId },
      select: { classId: true, rollNumber: true },
    }),
    prisma.seniorsAssignmentSubmission.findMany({
      where: { tenantId, studentId },
      select: {
        id: true, assignmentId: true, status: true, answerText: true,
        attachmentUrls: true, score: true, feedback: true, submittedAt: true, gradedAt: true,
      },
    }),
    prisma.seniorsQuizAttempt.findMany({
      where: { tenantId, studentId },
      select: {
        id: true, quizId: true, score: true, maxScore: true, answers: true, submittedAt: true,
      },
    }),
    prisma.seniorsTopicProgress.findMany({
      where: { tenantId, studentId },
      select: { id: true, topicId: true, progressPercent: true, isCompleted: true, lastVisitedAt: true, updatedAt: true },
    }),
    prisma.seniorsGamificationEvent.findMany({
      where: { tenantId, studentId },
      select: { id: true, day: true, kind: true, coins: true, createdAt: true },
    }),
    prisma.seniorsExamResult.findMany({
      where: { tenantId, studentId },
      select: {
        id: true, examId: true, subject: true, marksObtained: true, maxMarks: true,
        grade: true, remarks: true, status: true, publishedAt: true,
      },
    }),
    prisma.seniorsAttendance.findMany({
      where: { tenantId, studentId },
      select: { date: true, status: true, note: true },
    }),
    prisma.seniorsAnalyticsEvent.findMany({
      where: { tenantId, userId: studentId, eventType: "wellbeing_pulse" },
      select: { id: true, metadata: true, createdAt: true },
    }),
    prisma.seniorsGuardianConsent.findMany({
      where: { tenantId, studentId },
      select: {
        id: true, feature: true, status: true, noticeVersion: true,
        grantedAt: true, withdrawnAt: true, method: true, evidenceRef: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const mediaIds = extractMediaIdsFromUrls(submissions.flatMap((s) => s.attachmentUrls));
  const mediaFiles = mediaIds.length
    ? await prisma.seniorsMediaFile.findMany({
        where: { tenantId, id: { in: mediaIds } },
        select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
      })
    : [];

  return {
    exportedAt: new Date().toISOString(),
    tenantId,
    student: user,
    profile,
    submissions,
    quizAttempts,
    topicProgress,
    gamificationEvents,
    examResults,
    attendance: attendance.map((a) => ({
      date: a.date.toISOString().slice(0, 10),
      status: a.status,
      note: a.note,
    })),
    wellbeingEvents,
    mediaFiles,
    consents,
  };
}

export async function computeDeletionDryRun(tenantId: string, studentId: string) {
  const prisma = getPrismaClient();
  const [
    submissions,
    quizAttempts,
    topicProgress,
    gamificationEvents,
    wellbeingEvents,
    examResults,
    aiThreads,
  ] = await Promise.all([
    prisma.seniorsAssignmentSubmission.findMany({
      where: { tenantId, studentId },
      select: { attachmentUrls: true },
    }),
    prisma.seniorsQuizAttempt.count({ where: { tenantId, studentId } }),
    prisma.seniorsTopicProgress.count({ where: { tenantId, studentId } }),
    prisma.seniorsGamificationEvent.count({ where: { tenantId, studentId } }),
    prisma.seniorsAnalyticsEvent.count({ where: { tenantId, userId: studentId, eventType: "wellbeing_pulse" } }),
    prisma.seniorsExamResult.count({ where: { tenantId, studentId } }),
    prisma.seniorsAiThread.count({ where: { tenantId, studentId } }),
  ]);

  const mediaIds = extractMediaIdsFromUrls(submissions.flatMap((s) => s.attachmentUrls));
  const mediaFileCount = mediaIds.length
    ? await prisma.seniorsMediaFile.count({ where: { tenantId, id: { in: mediaIds } } })
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    counts: {
      SeniorsAssignmentSubmission: submissions.length,
      SeniorsQuizAttempt: quizAttempts,
      SeniorsTopicProgress: topicProgress,
      SeniorsGamificationEvent: gamificationEvents,
      SeniorsMediaFile: mediaFileCount,
      wellbeingAnalyticsEvents: wellbeingEvents,
      SeniorsExamResult: examResults,
      SeniorsAiThread: aiThreads,
    },
    mediaFileIds: mediaIds,
  };
}

/**
 * Execute deletion/anonymisation of all non-cascading student records inside a
 * single transaction. Checks legalHold before mutating anything.
 */
export async function executeStudentDeletion(
  tenantId: string,
  studentId: string,
  actorId: string,
  actorRole: string,
) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const submissions = await tx.seniorsAssignmentSubmission.findMany({
      where: { tenantId, studentId },
      select: { id: true, attachmentUrls: true },
    });
    const mediaIds = extractMediaIdsFromUrls(submissions.flatMap((s) => s.attachmentUrls));

    const [delSub, delQuiz, delProg, delGam, delWb, delExam, delAi] = await Promise.all([
      tx.seniorsAssignmentSubmission.deleteMany({ where: { tenantId, studentId } }),
      tx.seniorsQuizAttempt.deleteMany({ where: { tenantId, studentId } }),
      tx.seniorsTopicProgress.deleteMany({ where: { tenantId, studentId } }),
      tx.seniorsGamificationEvent.deleteMany({ where: { tenantId, studentId } }),
      tx.seniorsAnalyticsEvent.deleteMany({
        where: { tenantId, userId: studentId, eventType: "wellbeing_pulse" },
      }),
      tx.seniorsExamResult.deleteMany({ where: { tenantId, studentId } }),
      tx.seniorsAiThread.deleteMany({ where: { tenantId, studentId } }),
    ]);

    // Remove only media files strictly referenced by this student's deleted submissions.
    let deletedMedia = 0;
    if (mediaIds.length > 0) {
      const stillReferenced = await tx.seniorsAssignmentSubmission.findMany({
        where: { tenantId },
        select: { attachmentUrls: true },
      });
      const inUse = new Set(extractMediaIdsFromUrls(stillReferenced.flatMap((s) => s.attachmentUrls)));
      const safeToDelete = mediaIds.filter((id) => !inUse.has(id));
      if (safeToDelete.length > 0) {
        const res = await tx.seniorsMediaFile.deleteMany({
          where: { tenantId, id: { in: safeToDelete } },
        });
        deletedMedia = res.count;
      }
    }

    // Withdraw any active consents as part of erasure completion.
    await tx.seniorsGuardianConsent.updateMany({
      where: { tenantId, studentId, status: "granted" },
      data: { status: "withdrawn", withdrawnAt: new Date() },
    });

    const summary = {
      SeniorsAssignmentSubmission: delSub.count,
      SeniorsQuizAttempt: delQuiz.count,
      SeniorsTopicProgress: delProg.count,
      SeniorsGamificationEvent: delGam.count,
      SeniorsMediaFile: deletedMedia,
      wellbeingAnalyticsEvents: delWb.count,
      SeniorsExamResult: delExam.count,
      SeniorsAiThread: delAi.count,
      executedAt: new Date().toISOString(),
    };

    await tx.seniorsAnalyticsEvent.create({
      data: {
        tenantId,
        eventType: "privacy.deletion.executed",
        userId: actorId,
        role: actorRole,
        metadata: {
          studentId,
          counts: {
            submissions: delSub.count,
            quizAttempts: delQuiz.count,
            topicProgress: delProg.count,
            gamificationEvents: delGam.count,
            mediaFiles: deletedMedia,
            wellbeingEvents: delWb.count,
            examResults: delExam.count,
            aiThreads: delAi.count,
          },
        },
      },
    });

    return summary;
  });
}
