import { validateClassRecordingBody } from "@/domain/seniors/class-recording-reference";
import { createHash, randomBytes } from "node:crypto";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { retrySerializable } from "@/infrastructure/database/retry-serializable";

function generateTemporaryPassword(): string {
  return randomBytes(18).toString("base64url");
}
import { hashPassword } from "@/infrastructure/auth/password";
import { getActiveAcademicYearId } from "@/infrastructure/seniors/seniors-repository";
import { sanitizeHrefUrl, sanitizeImageSrcUrl } from "@/shared/lib/html-sanitize";
import type { AssignmentCorrectionPage, AssignmentCorrectionMark, SeniorsQuizQuestion } from "@/domain/seniors/types";
import {
  diagramsPayload,
  normalizeTopicDiagrams,
  type TopicDiagramItem,
} from "@/domain/seniors/topic-diagrams";
import type { Prisma } from "@prisma/client";

function assertSafeAttachmentUrls(urls: string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of urls ?? []) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const safe = sanitizeHrefUrl(trimmed);
    if (!safe) throw new Error("Invalid attachment URL");
    out.push(safe);
  }
  return out;
}

function assertSafeOptionalFileUrl(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return "";
  const safe = sanitizeHrefUrl(trimmed);
  if (!safe) throw new Error("Invalid file URL");
  return safe;
}

function sanitizeDiagramsInput(
  diagrams: TopicDiagramItem[] | undefined,
  diagramUrl: string | undefined,
) {
  if (diagrams !== undefined) {
    return diagramsPayload(
      diagrams
        .map((d) => ({ ...d, url: sanitizeImageSrcUrl(d.url) }))
        .filter((d) => Boolean(d.url)),
    );
  }
  if (diagramUrl !== undefined) {
    const trimmed = diagramUrl.trim();
    if (!trimmed) return diagramsPayload([]);
    const safe = sanitizeImageSrcUrl(trimmed);
    if (!safe) throw new Error("Invalid diagram URL");
    return diagramsPayload([{ url: safe, caption: "" }]);
  }
  return null;
}

function newUserId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export async function createTopicContent(
  tenantId: string,
  input: {
    topicId: string;
    contentType: string;
    title: string;
    body?: string;
    fileUrl?: string;
    uploadedById?: string;
    uploadedByName?: string;
    status?: "draft" | "published";
    bodyFormat?: string;
    markingScheme?: string;
    answerFormat?: string;
    keywords?: string[];
    learningObjective?: string;
    revisionChecklist?: string[];
    teacherExplanation?: string;
    diagramUrl?: string;
    diagrams?: TopicDiagramItem[];
    contentStatus?: string;
  },
  prisma: Prisma.TransactionClient = getPrismaClient(),
) {
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: input.topicId, tenantId },
  });
  if (!topic) throw new Error("Topic not found");

  const safeFileUrl = assertSafeOptionalFileUrl(input.fileUrl);
  if (input.contentType === "studio_video" && !validateClassRecordingBody(input.body ?? "", safeFileUrl)) throw new Error("Invalid recording reference");

  const content = await prisma.seniorsTopicContent.create({
    data: {
      tenantId,
      topicId: topic.id,
      academicYearId: topic.academicYearId,
      contentType: input.contentType,
      title: input.title.trim(),
      body: input.body?.trim() ?? "",
      fileUrl: safeFileUrl,
      uploadedById: input.uploadedById,
      uploadedByName: input.uploadedByName ?? "",
      status: input.status ?? "draft",
      bodyFormat: input.bodyFormat?.trim() || "html",
      publishedAt: input.status === "published" ? new Date() : null,
    },
  });

  const diagramUpdate = sanitizeDiagramsInput(input.diagrams, input.diagramUrl);

  await prisma.seniorsTopic.update({
    where: { id: topic.id },
    data: {
      ...(input.learningObjective !== undefined
        ? { draftLearningObjective: input.learningObjective }
        : {}),
      ...(input.markingScheme !== undefined ? { draftMarkingScheme: input.markingScheme } : {}),
      ...(input.answerFormat !== undefined ? { draftAnswerFormat: input.answerFormat } : {}),
      ...(input.keywords !== undefined ? { draftKeywords: input.keywords } : {}),
      ...(input.revisionChecklist !== undefined
        ? { draftRevisionChecklist: input.revisionChecklist }
        : {}),
      ...(input.teacherExplanation !== undefined
        ? { draftTeacherExplanation: input.teacherExplanation }
        : {}),
      ...(diagramUpdate
        ? {
            draftDiagramUrl: diagramUpdate.diagramUrl,
            draftDiagrams: diagramUpdate.diagrams as Prisma.InputJsonValue,
          }
        : {}),
      ...(input.contentStatus !== undefined ? { draftContentStatus: input.contentStatus } : {}),
      draftUpdatedAt: new Date(),
    },
  });

  return content;
}

export async function updateTopicDraft(
  tenantId: string,
  input: {
    topicId: string;
    learningObjective?: string;
    teacherExplanation?: string;
    keywords?: string[];
    diagramUrl?: string;
    diagrams?: TopicDiagramItem[];
    revisionChecklist?: string[];
    markingScheme?: string;
    answerFormat?: string;
    contentStatus?: string;
  },
  prisma: Prisma.TransactionClient = getPrismaClient(),
) {
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: input.topicId, tenantId },
  });
  if (!topic) throw new Error("Topic not found");

  const resolvedDiagrams = sanitizeDiagramsInput(input.diagrams, input.diagramUrl);

  return prisma.seniorsTopic.update({
    where: { id: topic.id },
    data: {
      ...(input.learningObjective !== undefined
        ? { draftLearningObjective: input.learningObjective.trim() }
        : {}),
      ...(input.teacherExplanation !== undefined
        ? { draftTeacherExplanation: input.teacherExplanation.trim() }
        : {}),
      ...(input.keywords !== undefined ? { draftKeywords: input.keywords } : {}),
      ...(resolvedDiagrams
        ? {
            draftDiagramUrl: resolvedDiagrams.diagramUrl,
            draftDiagrams: resolvedDiagrams.diagrams as Prisma.InputJsonValue,
          }
        : {}),
      ...(input.revisionChecklist !== undefined
        ? { draftRevisionChecklist: input.revisionChecklist }
        : {}),
      ...(input.markingScheme !== undefined ? { draftMarkingScheme: input.markingScheme } : {}),
      ...(input.answerFormat !== undefined ? { draftAnswerFormat: input.answerFormat } : {}),
      ...(input.contentStatus !== undefined ? { draftContentStatus: input.contentStatus } : {}),
      draftUpdatedAt: new Date(),
    },
  });
}

export async function updateTopicContent(
  tenantId: string,
  input: {
    contentId: string;
    title?: string;
    body?: string;
    contentType?: string;
    fileUrl?: string;
    sortOrder?: number;
  },
) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsTopicContent.findFirst({
    where: { id: input.contentId, tenantId },
  });
  if (!existing) throw new Error("Content not found");

  const safeFileUrl =
    input.fileUrl !== undefined ? assertSafeOptionalFileUrl(input.fileUrl) : undefined;
  if ((input.contentType ?? existing.contentType) === "studio_video" && !validateClassRecordingBody(input.body ?? existing.body, safeFileUrl ?? existing.fileUrl)) throw new Error("Invalid recording reference");

  return prisma.seniorsTopicContent.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.contentType !== undefined ? { contentType: input.contentType } : {}),
      ...(safeFileUrl !== undefined ? { fileUrl: safeFileUrl } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      status: "draft",
      publishedAt: null,
    },
  });
}

export async function deleteTopicContent(tenantId: string, contentId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsTopicContent.findFirst({
    where: { id: contentId, tenantId },
  });
  if (!existing) throw new Error("Content not found");
  await prisma.seniorsTopicContent.delete({ where: { id: existing.id } });
}

export async function reorderTopicContent(
  tenantId: string,
  topicId: string,
  contentIds: string[],
) {
  const prisma = getPrismaClient();
  const items = await prisma.seniorsTopicContent.findMany({
    where: { tenantId, topicId, id: { in: contentIds } },
    select: { id: true },
  });
  if (items.length !== contentIds.length) throw new Error("Some content items were not found");

  await prisma.$transaction(
    contentIds.map((id, index) =>
      prisma.seniorsTopicContent.update({
        where: { id },
        data: { sortOrder: index + 1, status: "draft", publishedAt: null },
      }),
    ),
  );
}

export async function createAssignment(
  tenantId: string,
  input: {
    title: string;
    description?: string;
    subjectName?: string;
    chapterName?: string;
    dueAt: string | Date;
    questionCount?: number;
    maxMarks?: number;
    topicIds?: string[];
    targetClassId?: string | null;
    attachmentUrls?: string[];
    createdById?: string;
    createdByName?: string;
  },
  prisma: Prisma.TransactionClient = getPrismaClient(),
) {
  const academicYearId = await getActiveAcademicYearId(tenantId);
  if (!academicYearId) throw new Error("No active academic year");

  if (input.targetClassId) {
    const klass = await prisma.seniorsClass.findFirst({
      where: { id: input.targetClassId, tenantId },
    });
    if (!klass) throw new Error("Target class not found");
  }

  const uniqueTopicIds = [...new Set((input.topicIds ?? []).map((t) => t.trim()).filter(Boolean))];
  if (uniqueTopicIds.length > 0) {
    const ownedTopics = await prisma.seniorsTopic.findMany({
      where: { tenantId, id: { in: uniqueTopicIds } },
      select: { id: true },
    });
    if (ownedTopics.length !== uniqueTopicIds.length) {
      throw new Error("Some linked topics do not belong to this school");
    }
  }

  const attachmentUrls = assertSafeAttachmentUrls(input.attachmentUrls);
  if (input.maxMarks !== undefined && (!Number.isInteger(input.maxMarks) || input.maxMarks < 1 || input.maxMarks > 10000)) {
    throw new InvalidAssignmentGradeError("Maximum marks must be a whole number between 1 and 10000.");
  }

  const assignment = await prisma.seniorsAssignment.create({
    data: {
      tenantId,
      academicYearId,
      title: input.title.trim(),
      description: input.description?.trim() ?? "",
      subjectName: input.subjectName?.trim() ?? "",
      chapterName: input.chapterName?.trim() ?? "",
      targetClassId: input.targetClassId || null,
      dueAt: new Date(input.dueAt),
      questionCount: input.questionCount ?? 0,
      maxMarks: input.maxMarks ?? null,
      attachmentUrls,
      createdById: input.createdById,
      createdByName: input.createdByName ?? "",
      topicLinks: uniqueTopicIds.length
        ? {
            create: uniqueTopicIds.map((topicId) => ({ topicId })),
          }
        : undefined,
    },
  });
  return assignment;
}

export type SchoolExamInput = {
  title: string;
  subjectName?: string;
  examAt: string | Date;
  targetClassId?: string | null;
  durationMinutes?: number | null;
  totalMarks?: number | null;
  passingMarks?: number | null;
  instructions?: string | null;
  status?: string | null;
  topicIds?: string[];
};

export function validateSchoolExamInput(
  input: Partial<SchoolExamInput>,
  existing?: { totalMarks?: number | null; passingMarks?: number | null } | null,
) {
  if (input.durationMinutes !== undefined && input.durationMinutes !== null) {
    if (!Number.isInteger(input.durationMinutes) || input.durationMinutes <= 0) {
      throw new Error("Duration must be a positive integer");
    }
  }

  if (input.totalMarks !== undefined && input.totalMarks !== null) {
    if (input.totalMarks <= 0) {
      throw new Error("Total marks must be greater than zero");
    }
  }

  if (input.passingMarks !== undefined && input.passingMarks !== null) {
    if (input.passingMarks < 0) {
      throw new Error("Passing marks cannot be negative");
    }
  }

  const effectiveTotal =
    input.totalMarks !== undefined ? input.totalMarks : (existing?.totalMarks ?? null);
  const effectivePassing =
    input.passingMarks !== undefined ? input.passingMarks : (existing?.passingMarks ?? null);

  if (effectiveTotal !== null && effectivePassing !== null) {
    if (effectivePassing > effectiveTotal) {
      throw new Error("Passing marks cannot exceed total marks");
    }
  }
}

function normalizeExamStatus(status?: string | null): string {
  if (!status) return "scheduled";
  const normalized = status.trim().toLowerCase();
  if (normalized === "scheduled" || normalized === "postponed" || normalized === "cancelled") {
    return normalized;
  }
  return "scheduled";
}

async function validateExamTopics(tenantId: string, topicIds: string[]): Promise<string[]> {
  const uniqueTopicIds = [...new Set(topicIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueTopicIds.length === 0) return [];
  const validTopics = await getPrismaClient().seniorsTopic.findMany({
    where: { id: { in: uniqueTopicIds }, tenantId },
    select: { id: true },
  });
  if (validTopics.length !== uniqueTopicIds.length) {
    throw new Error("One or more topics do not belong to this school");
  }
  return uniqueTopicIds;
}

async function resolveExamClass(
  tenantId: string,
  targetClassId?: string | null,
) {
  if (!targetClassId) return null;
  const klass = await getPrismaClient().seniorsClass.findFirst({
    where: { id: targetClassId, tenantId },
    select: { id: true, name: true, section: true },
  });
  if (!klass) throw new Error("Target class not found");
  return klass;
}

export async function createSchoolExam(
  tenantId: string,
  input: SchoolExamInput,
) {
  const title = input.title?.trim();
  if (!title) throw new Error("Exam title is required");
  const examAt = new Date(input.examAt);
  if (Number.isNaN(examAt.getTime())) throw new Error("Valid exam date is required");

  validateSchoolExamInput(input);

  const klass = await resolveExamClass(tenantId, input.targetClassId);
  const validatedTopicIds = input.topicIds?.length
    ? await validateExamTopics(tenantId, input.topicIds)
    : [];

  const prisma = getPrismaClient();
  const data = {
    tenantId,
    title,
    subjectName: input.subjectName?.trim() ?? "",
    examAt,
    targetClassId: klass?.id ?? null,
    className: klass ? `${klass.name}${klass.section ? ` ${klass.section}` : ""}` : "",
    durationMinutes: input.durationMinutes !== undefined ? input.durationMinutes : null,
    totalMarks: input.totalMarks !== undefined ? input.totalMarks : null,
    passingMarks: input.passingMarks !== undefined ? input.passingMarks : null,
    instructions: input.instructions !== undefined ? input.instructions : null,
    status: normalizeExamStatus(input.status),
    topicLinks: validatedTopicIds.length
      ? {
          create: validatedTopicIds.map((topicId) => ({
            tenantId,
            topicId,
          })),
        }
      : undefined,
  };

  const hasNewMetadata =
    (input.durationMinutes !== undefined && input.durationMinutes !== null) ||
    (input.totalMarks !== undefined && input.totalMarks !== null) ||
    (input.passingMarks !== undefined && input.passingMarks !== null) ||
    (input.instructions !== undefined && input.instructions !== null && input.instructions.trim() !== "") ||
    (input.status !== undefined && input.status !== null && input.status !== "scheduled") ||
    (input.topicIds !== undefined && input.topicIds.length > 0);

  try {
    return await prisma.seniorsExam.create({
      data,
      include: {
        topicLinks: true,
      },
    });
  } catch (err: unknown) {
    if (hasNewMetadata) {
      throw new Error(
        "Database migration pending: New exam fields (duration, marks, instructions, or syllabus topics) cannot be saved until the database migration is applied.",
      );
    }
    console.warn("[seniors-mutations] createSchoolExam fallback to legacy fields:", (err as Error)?.message);
    return await prisma.seniorsExam.create({
      data: {
        tenantId,
        title,
        subjectName: input.subjectName?.trim() ?? "",
        examAt,
        targetClassId: klass?.id ?? null,
        className: klass ? `${klass.name}${klass.section ? ` ${klass.section}` : ""}` : "",
      },
    });
  }
}

export async function updateSchoolExam(
  tenantId: string,
  examId: string,
  input: Partial<SchoolExamInput>,
) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsExam.findFirst({
    where: { id: examId, tenantId },
    select: {
      id: true,
      totalMarks: true,
      passingMarks: true,
    },
  }).catch(() => {
    return prisma.seniorsExam.findFirst({
      where: { id: examId, tenantId },
      select: { id: true },
    });
  });
  if (!existing) throw new Error("Exam not found");

  validateSchoolExamInput(input, existing as { totalMarks?: number | null; passingMarks?: number | null });

  const data: Record<string, unknown> = {};

  if (input.title !== undefined) {
    const title = input.title.trim();
    if (!title) throw new Error("Exam title is required");
    data.title = title;
  }

  if (input.examAt !== undefined) {
    const examAt = new Date(input.examAt);
    if (Number.isNaN(examAt.getTime())) throw new Error("Valid exam date is required");
    data.examAt = examAt;
  }

  if (input.subjectName !== undefined) {
    data.subjectName = input.subjectName.trim();
  }

  if (input.targetClassId !== undefined) {
    const klass = await resolveExamClass(tenantId, input.targetClassId);
    data.targetClassId = klass?.id ?? null;
    data.className = klass ? `${klass.name}${klass.section ? ` ${klass.section}` : ""}` : "";
  }

  if (input.durationMinutes !== undefined) {
    data.durationMinutes = input.durationMinutes;
  }

  if (input.totalMarks !== undefined) {
    data.totalMarks = input.totalMarks;
  }

  if (input.passingMarks !== undefined) {
    data.passingMarks = input.passingMarks;
  }

  if (input.instructions !== undefined) {
    data.instructions = input.instructions;
  }

  if (input.status !== undefined) {
    data.status = normalizeExamStatus(input.status);
  }

  const hasNewMetadataInUpdate =
    (input.durationMinutes !== undefined && input.durationMinutes !== null) ||
    (input.totalMarks !== undefined && input.totalMarks !== null) ||
    (input.passingMarks !== undefined && input.passingMarks !== null) ||
    (input.instructions !== undefined && input.instructions !== null && input.instructions.trim() !== "") ||
    (input.status !== undefined && input.status !== null && input.status !== "scheduled") ||
    (input.topicIds !== undefined && input.topicIds.length > 0);

  if (input.topicIds !== undefined) {
    const validatedTopicIds = await validateExamTopics(tenantId, input.topicIds);
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.seniorsExamTopicLink.deleteMany({
          where: { examId: existing.id, tenantId },
        });
        if (validatedTopicIds.length > 0) {
          await tx.seniorsExamTopicLink.createMany({
            data: validatedTopicIds.map((topicId) => ({
              tenantId,
              examId: existing.id,
              topicId,
            })),
          });
        }
        return tx.seniorsExam.update({
          where: { id: existing.id },
          data,
          include: { topicLinks: true },
        });
      });
    } catch (err: unknown) {
      if (hasNewMetadataInUpdate) {
        throw new Error(
          "Database migration pending: New exam fields or syllabus topics cannot be saved until the database migration is applied.",
        );
      }
      console.warn("[seniors-mutations] updateSchoolExam transaction fallback:", (err as Error)?.message);
      return (prisma.seniorsExam.update as any)({
        where: { id: existing.id },
        data: {
          ...(data.title ? { title: data.title as string } : {}),
          ...(data.examAt ? { examAt: data.examAt as Date } : {}),
          ...(data.subjectName !== undefined ? { subjectName: data.subjectName as string } : {}),
          ...(data.targetClassId !== undefined ? { targetClassId: data.targetClassId as string | null, className: (data.className as string) || "" } : {}),
        },
      });
    }
  }

  try {
    return await prisma.seniorsExam.update({
      where: { id: existing.id },
      data,
      include: { topicLinks: true },
    });
  } catch (err: unknown) {
    if (hasNewMetadataInUpdate) {
      throw new Error(
        "Database migration pending: New exam fields cannot be saved until the database migration is applied.",
      );
    }
    return (prisma.seniorsExam.update as any)({
      where: { id: existing.id },
      data: {
        ...(data.title ? { title: data.title as string } : {}),
        ...(data.examAt ? { examAt: data.examAt as Date } : {}),
        ...(data.subjectName !== undefined ? { subjectName: data.subjectName as string } : {}),
        ...(data.targetClassId !== undefined ? { targetClassId: data.targetClassId as string | null, className: (data.className as string) || "" } : {}),
      },
    });
  }
}

export async function setSchoolExamTopics(
  tenantId: string,
  examId: string,
  topicIds: string[],
) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsExam.findFirst({
    where: { id: examId, tenantId },
    select: { id: true },
  });
  if (!existing) throw new Error("Exam not found");

  const validatedTopicIds = await validateExamTopics(tenantId, topicIds);
  return prisma.$transaction(async (tx) => {
    await tx.seniorsExamTopicLink.deleteMany({
      where: { examId: existing.id, tenantId },
    });
    if (validatedTopicIds.length > 0) {
      await tx.seniorsExamTopicLink.createMany({
        data: validatedTopicIds.map((topicId) => ({
          tenantId,
          examId: existing.id,
          topicId,
        })),
      });
    }
    return tx.seniorsExamTopicLink.findMany({
      where: { examId: existing.id, tenantId },
      include: { topic: true },
    });
  });
}

export async function deleteSchoolExam(tenantId: string, examId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsExam.findFirst({
    where: { id: examId, tenantId },
    select: { id: true },
  });
  if (!existing) throw new Error("Exam not found");
  await prisma.seniorsExam.delete({ where: { id: existing.id } });
}

export async function deleteSchoolExams(tenantId: string, examIds: string[]) {
  const unique = [...new Set(examIds.map((id) => id.trim()).filter(Boolean))];
  const deleted: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const id of unique) {
    try {
      await deleteSchoolExam(tenantId, id);
      deleted.push(id);
    } catch (error) {
      skipped.push({
        id,
        reason: error instanceof Error ? error.message : "Failed",
      });
    }
  }
  return { deleted, skipped };
}

export async function updateSchoolExamsClass(
  tenantId: string,
  examIds: string[],
  targetClassId: string | null,
) {
  const prisma = getPrismaClient();
  const unique = [...new Set(examIds.map((id) => id.trim()).filter(Boolean))];
  const klass = await resolveExamClass(tenantId, targetClassId);
  const classLabel = klass
    ? `${klass.name}${klass.section ? ` ${klass.section}` : ""}`
    : "Whole school";
  const updated: string[] = [];
  const skipped: { id: string; reason: string }[] = [];

  for (const id of unique) {
    const existing = await prisma.seniorsExam.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!existing) {
      skipped.push({ id, reason: "Exam not found" });
      continue;
    }
    await prisma.seniorsExam.update({
      where: { id },
      data: {
        targetClassId: klass?.id ?? null,
        className: klass ? classLabel : "",
      },
    });
    updated.push(id);
  }

  return { updated, skipped, classLabel, targetClassId: klass?.id ?? null };
}

export async function createQuiz(
  tenantId: string,
  input: {
    topicId: string;
    title: string;
    questions: SeniorsQuizQuestion[];
    mode?: "draft" | "published";
  },
) {
  const prisma = getPrismaClient();
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: input.topicId, tenantId },
  });
  if (!topic) throw new Error("Topic not found");

  const questions = input.questions.map((q, i) => ({
    id: q.id || `q${i + 1}`,
    prompt: q.prompt.trim(),
    options: q.options.map((o) => o.trim()).filter(Boolean),
    correctIndex: q.correctIndex,
    explanation: q.explanation?.trim() ?? "",
    diagramUrl: q.diagramUrl?.trim() ?? "",
  }));
  const mode = input.mode ?? "draft";

  return prisma.seniorsQuiz.create({
    data: {
      tenantId,
      topicId: topic.id,
      title: mode === "published" ? input.title.trim() : input.title.trim() || topic.title,
      questions: mode === "published" ? questions : [],
      draftTitle: input.title.trim(),
      draftQuestions: questions,
      status: mode,
      draftUpdatedAt: new Date(),
      publishedAt: mode === "published" ? new Date() : null,
    },
  });
}

export async function updateQuizDraft(
  tenantId: string,
  input: {
    quizId: string;
    title: string;
    questions: SeniorsQuizQuestion[];
    mode?: "draft" | "published";
  },
) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsQuiz.findFirst({
    where: { id: input.quizId, tenantId },
  });
  if (!existing) throw new Error("Quiz not found");

  const questions = input.questions.map((q, i) => ({
    id: q.id || `q${i + 1}`,
    prompt: q.prompt.trim(),
    options: q.options.map((o) => o.trim()).filter(Boolean),
    correctIndex: q.correctIndex,
    explanation: q.explanation?.trim() ?? "",
    diagramUrl: q.diagramUrl?.trim() ?? "",
  }));
  const mode = input.mode ?? "draft";

  return prisma.seniorsQuiz.update({
    where: { id: existing.id },
    data: {
      ...(mode === "published"
        ? {
            title: input.title.trim(),
            questions,
            publishedAt: new Date(),
            status: "published",
            draftUpdatedAt: null,
          }
        : {
            status: "draft",
            draftUpdatedAt: new Date(),
          }),
      draftTitle: input.title.trim(),
      draftQuestions: questions,
    },
  });
}

/** @deprecated Prefer createQuiz / updateQuizDraft -kept for older callers. */
export async function upsertQuiz(
  tenantId: string,
  input: {
    topicId: string;
    quizId?: string;
    title: string;
    questions: SeniorsQuizQuestion[];
    mode?: "draft" | "published";
  },
) {
  if (input.quizId) {
    return updateQuizDraft(tenantId, {
      quizId: input.quizId,
      title: input.title,
      questions: input.questions,
      mode: input.mode,
    });
  }
  return createQuiz(tenantId, input);
}

export async function deleteQuiz(tenantId: string, quizId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsQuiz.findFirst({
    where: { id: quizId, tenantId },
    select: { id: true },
  });
  if (!existing) throw new Error("Quiz not found");
  await prisma.seniorsQuiz.delete({ where: { id: existing.id } });
}

export async function publishTopicDraft(tenantId: string, topicId: string) {
  const prisma = getPrismaClient();
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
    include: {
      contents: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!topic) throw new Error("Topic not found");

  const quizRows = await prisma.seniorsQuiz.findMany({
    where: { tenantId, topicId: topic.id },
  });

  const nextStatus = topic.draftContentStatus.trim() || topic.contentStatus || "in_progress";
  await prisma.$transaction(async (tx) => {
    await tx.seniorsTopic.update({
      where: { id: topic.id },
      data: {
        learningObjective: topic.draftLearningObjective.trim() || topic.learningObjective,
        teacherExplanation: topic.draftTeacherExplanation.trim() || topic.teacherExplanation,
        keywords: topic.draftKeywords.length > 0 ? topic.draftKeywords : topic.keywords,
        diagramUrl: topic.draftDiagramUrl.trim() || topic.diagramUrl,
        diagrams: (() => {
          const draft = normalizeTopicDiagrams(topic.draftDiagrams, topic.draftDiagramUrl);
          if (draft.length > 0) return draft as Prisma.InputJsonValue;
          return normalizeTopicDiagrams(topic.diagrams, topic.diagramUrl) as Prisma.InputJsonValue;
        })(),
        contentStatus: nextStatus,
        markingScheme: topic.draftMarkingScheme.trim() || topic.markingScheme,
        answerFormat: topic.draftAnswerFormat.trim() || topic.answerFormat,
        revisionChecklist:
          topic.draftRevisionChecklist.length > 0
            ? topic.draftRevisionChecklist
            : topic.revisionChecklist,
        draftUpdatedAt: null,
        publishedAt: new Date(),
      },
    });

    const draftContents = topic.contents.filter((c) => c.status === "draft");
    for (const content of draftContents) {
      await tx.seniorsTopicContent.update({
        where: { id: content.id },
        data: { status: "published", publishedAt: new Date() },
      });
    }

    for (const quiz of quizRows) {
      const draftQuestions = Array.isArray(quiz.draftQuestions) ? quiz.draftQuestions : [];
      if (quiz.status !== "draft" && draftQuestions.length === 0) continue;
      await tx.seniorsQuiz.update({
        where: { id: quiz.id },
        data: {
          title: quiz.draftTitle.trim() || quiz.title,
          questions: (draftQuestions.length > 0
            ? draftQuestions
            : quiz.questions ?? []) as Prisma.InputJsonValue,
          status: "published",
          draftUpdatedAt: null,
          publishedAt: new Date(),
        },
      });
    }
  });
}

type AnnouncementAudienceInput = {
  source?: "school" | "teacher";
  audienceType?: "all" | "roles" | "people";
  audienceRoles?: string[];
  targetClassIds?: string[];
  targetUserIds?: string[];
};

function normalizeAnnouncementAudience(input: AnnouncementAudienceInput) {
  const source = input.source ?? "teacher";
  const audienceType =
    input.audienceType ?? (source === "teacher" ? "roles" : "all");
  const audienceRoles =
    input.audienceRoles && input.audienceRoles.length > 0
      ? [...new Set(input.audienceRoles)]
      : audienceType === "roles" && source === "teacher"
        ? ["student"]
        : ["student", "teacher", "parent"];
  return {
    audienceType,
    audienceRoles,
    targetClassIds: [...new Set((input.targetClassIds ?? []).filter(Boolean))],
    targetUserIds: [...new Set((input.targetUserIds ?? []).filter(Boolean))],
  };
}

export async function createAnnouncement(
  tenantId: string,
  input: {
    title: string;
    body: string;
    createdByName?: string;
    icon?: string;
    source?: "school" | "teacher";
    audienceType?: "all" | "roles" | "people";
    audienceRoles?: string[];
    targetClassIds?: string[];
    targetUserIds?: string[];
  },
) {
  const prisma = getPrismaClient();
  const source = input.source ?? "teacher";
  const audience = normalizeAnnouncementAudience({ ...input, source });
  const baseData = {
    tenantId,
    title: input.title.trim(),
    body: input.body.trim(),
    icon: input.icon ?? "megaphone",
    source,
    createdByName: input.createdByName ?? "",
  };

  try {
    return await prisma.seniorsAnnouncement.create({
      data: { ...baseData, ...audience },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("Unknown argument `audienceType`")) throw error;

    const created = await prisma.seniorsAnnouncement.create({ data: baseData });
    await prisma.$executeRawUnsafe(
      `UPDATE "SeniorsAnnouncement"
       SET "audienceType" = $1,
           "audienceRoles" = $2::jsonb,
           "targetClassIds" = $3::jsonb,
           "targetUserIds" = $4::jsonb
       WHERE id = $5`,
      audience.audienceType,
      JSON.stringify(audience.audienceRoles),
      JSON.stringify(audience.targetClassIds),
      JSON.stringify(audience.targetUserIds),
      created.id,
    );
    return { ...created, ...audience };
  }
}

export async function updateAnnouncement(
  tenantId: string,
  announcementId: string,
  input: {
    title?: string;
    body?: string;
    audienceType?: "all" | "roles" | "people";
    audienceRoles?: string[];
    targetClassIds?: string[];
    targetUserIds?: string[];
  },
) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsAnnouncement.findFirst({
    where: { id: announcementId, tenantId, source: "school" },
  });
  if (!existing) throw new Error("Announcement not found");
  const audience = normalizeAnnouncementAudience({
    source: "school",
    audienceType: input.audienceType ?? (existing.audienceType as "all" | "roles" | "people"),
    audienceRoles: input.audienceRoles,
    targetClassIds: input.targetClassIds,
    targetUserIds: input.targetUserIds,
  });
  return prisma.seniorsAnnouncement.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.body !== undefined ? { body: input.body.trim() } : {}),
      ...audience,
    },
  });
}

export async function deleteAnnouncement(tenantId: string, announcementId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.seniorsAnnouncement.findFirst({
    where: { id: announcementId, tenantId, source: "school" },
    select: { id: true },
  });
  if (!existing) throw new Error("Announcement not found");
  await prisma.seniorsAnnouncement.delete({ where: { id: existing.id } });
}

export async function deleteAnnouncements(tenantId: string, announcementIds: string[]) {
  const unique = [...new Set(announcementIds.map((id) => id.trim()).filter(Boolean))];
  const deleted: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const id of unique) {
    try {
      await deleteAnnouncement(tenantId, id);
      deleted.push(id);
    } catch (error) {
      skipped.push({
        id,
        reason: error instanceof Error ? error.message : "Failed",
      });
    }
  }
  return { deleted, skipped };
}

export async function updateAnnouncementsAudience(
  tenantId: string,
  announcementIds: string[],
  input: AnnouncementAudienceInput,
) {
  const prisma = getPrismaClient();
  const unique = [...new Set(announcementIds.map((id) => id.trim()).filter(Boolean))];
  const audience = normalizeAnnouncementAudience({ ...input, source: "school" });
  const updated: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const id of unique) {
    const existing = await prisma.seniorsAnnouncement.findFirst({
      where: { id, tenantId, source: "school" },
      select: { id: true },
    });
    if (!existing) {
      skipped.push({ id, reason: "Announcement not found" });
      continue;
    }
    try {
      await prisma.seniorsAnnouncement.update({
        where: { id: existing.id },
        data: audience,
      });
      updated.push(id);
    } catch (error) {
      skipped.push({
        id,
        reason: error instanceof Error ? error.message : "Failed",
      });
    }
  }
  return { updated, skipped, ...audience };
}

function isValidAttachmentUrl(url: string): boolean {
  if (typeof url !== "string" || !url.trim() || url.length > 4096) return false;
  const value = url.trim();
  if (value.startsWith("/")) return value.startsWith("/api/tenants/") && Boolean(sanitizeHrefUrl(value));
  if (/^data:/i.test(value)) return Boolean(sanitizeImageSrcUrl(value));
  const cleaned = sanitizeHrefUrl(value);
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    return !parsed.username && !parsed.password && (parsed.protocol === "https:" || parsed.protocol === "http:");
  } catch { return false; }
}

export async function validateStudentAssignmentAccess(
  tenantId: string,
  assignmentId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();
  const assignment = await prisma.seniorsAssignment.findFirst({
    where: { id: assignmentId, tenantId },
  });
  if (!assignment) {
    throw new Error("Assignment not found");
  }
  if (assignment.targetClassId) {
    const profile = await prisma.seniorsStudentProfile.findFirst({
      where: { tenantId, studentId },
      select: { classId: true },
    });
    if (profile?.classId !== assignment.targetClassId) {
      throw new Error("You do not have permission to access this assignment.");
    }
  }
  return assignment;
}

export async function saveAssignmentDraft(
  tenantId: string,
  assignmentId: string,
  studentId: string,
  input: {
    answerText?: string;
    attachmentUrls?: string[];
    clientVersion?: number;
    expectedUpdatedAt?: Date | string | null;
  },
) {
  const prisma = getPrismaClient();
  await validateStudentAssignmentAccess(tenantId, assignmentId, studentId);

  // Protect submitted and graded work
  const existingSub = await prisma.seniorsAssignmentSubmission.findUnique({
    where: {
      assignmentId_studentId: { assignmentId, studentId },
    },
  });
  if (existingSub && (existingSub.status === "submitted" || existingSub.status === "graded")) {
    const err = new Error("Assignment has already been submitted and cannot be modified.");
    (err as { code?: string }).code = "ALREADY_SUBMITTED";
    throw err;
  }

  // Sanitize and validate attachment URLs
  const cleanFiles = (input.attachmentUrls ?? [])
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter((u) => u.length > 0 && isValidAttachmentUrl(u));
  const cleanText = (input.answerText ?? "").trim();

  let draft;

  // Case 1: Initial draft creation (no existing record)
  if (!existingSub) {
    try {
      draft = await prisma.seniorsAssignmentSubmission.create({
        data: {
          tenantId,
          assignmentId,
          studentId,
          status: "pending",
          answerText: cleanText,
          attachmentUrls: cleanFiles,
          score: null,
          feedback: "",
        },
      });
    } catch (createErr: unknown) {
      // If concurrent create happened (P2002 unique constraint on assignmentId_studentId)
      const isUniqueViolation =
        (createErr as { code?: string })?.code === "P2002" ||
        String(createErr).includes("Unique constraint failed");
      if (isUniqueViolation) {
        const concurrent = await prisma.seniorsAssignmentSubmission.findUnique({
          where: { assignmentId_studentId: { assignmentId, studentId } },
        });
        if (concurrent) {
          if (concurrent.status === "submitted" || concurrent.status === "graded") {
            const subErr = new Error("Assignment has already been submitted and cannot be modified.");
            (subErr as { code?: string }).code = "ALREADY_SUBMITTED";
            throw subErr;
          }
          const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
          (conflictErr as { code?: string; serverDraft?: unknown }).code = "DRAFT_CONFLICT";
          (conflictErr as { code?: string; serverDraft?: unknown }).serverDraft = {
            id: concurrent.id,
            tenantId: concurrent.tenantId,
            assignmentId: concurrent.assignmentId,
            studentId: concurrent.studentId,
            answerText: concurrent.answerText,
            attachmentUrls: concurrent.attachmentUrls,
            updatedAt: concurrent.updatedAt.toISOString(),
          };
          throw conflictErr;
        }
      }
      throw createErr;
    }
  } else {
    // Case 2: Optimistic concurrency check via atomic conditional update
    // Always enforced; unconditional bypasses are strictly prohibited.
    if (!input.expectedUpdatedAt) {
      const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
      (conflictErr as { code?: string; serverDraft?: unknown }).code = "DRAFT_CONFLICT";
      (conflictErr as { code?: string; serverDraft?: unknown }).serverDraft = {
        id: existingSub.id,
        tenantId: existingSub.tenantId,
        assignmentId: existingSub.assignmentId,
        studentId: existingSub.studentId,
        answerText: existingSub.answerText,
        attachmentUrls: existingSub.attachmentUrls,
        updatedAt: existingSub.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    const expectedDate = new Date(input.expectedUpdatedAt);
    if (isNaN(expectedDate.getTime())) {
      const conflictErr = new Error("Draft conflict: invalid timestamp token.");
      (conflictErr as { code?: string; serverDraft?: unknown }).code = "DRAFT_CONFLICT";
      (conflictErr as { code?: string; serverDraft?: unknown }).serverDraft = {
        id: existingSub.id,
        tenantId: existingSub.tenantId,
        assignmentId: existingSub.assignmentId,
        studentId: existingSub.studentId,
        answerText: existingSub.answerText,
        attachmentUrls: existingSub.attachmentUrls,
        updatedAt: existingSub.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    // Atomic conditional update based on status === "pending" AND exact updatedAt
    const updateResult = await prisma.seniorsAssignmentSubmission.updateMany({
      where: {
        assignmentId,
        studentId,
        status: "pending",
        updatedAt: expectedDate,
      },
      data: {
        answerText: cleanText,
        attachmentUrls: cleanFiles,
      },
    });

    if (updateResult.count === 0) {
      // Atomic condition not met: row was updated by another request or status changed
      const current = await prisma.seniorsAssignmentSubmission.findUnique({
        where: { assignmentId_studentId: { assignmentId, studentId } },
      });
      if (!current || current.status === "submitted" || current.status === "graded") {
        const subErr = new Error("Assignment has already been submitted and cannot be modified.");
        (subErr as { code?: string }).code = "ALREADY_SUBMITTED";
        throw subErr;
      }
      const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
      (conflictErr as { code?: string; serverDraft?: unknown }).code = "DRAFT_CONFLICT";
      (conflictErr as { code?: string; serverDraft?: unknown }).serverDraft = {
        id: current.id,
        tenantId: current.tenantId,
        assignmentId: current.assignmentId,
        studentId: current.studentId,
        answerText: current.answerText,
        attachmentUrls: current.attachmentUrls,
        updatedAt: current.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    draft = await prisma.seniorsAssignmentSubmission.findUnique({
      where: { assignmentId_studentId: { assignmentId, studentId } },
    });
  }

  if (!draft) {
    throw new Error("Failed to save draft");
  }

  return {
    id: draft.id,
    tenantId: draft.tenantId,
    assignmentId: draft.assignmentId,
    studentId: draft.studentId,
    answerText: draft.answerText,
    attachmentUrls: draft.attachmentUrls,
    version: 1,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt.toISOString ? draft.updatedAt.toISOString() : draft.updatedAt,
  };
}

export async function getAssignmentDraft(
  tenantId: string,
  assignmentId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();
  await validateStudentAssignmentAccess(tenantId, assignmentId, studentId);

  const existingSub = await prisma.seniorsAssignmentSubmission.findUnique({
    where: {
      assignmentId_studentId: { assignmentId, studentId },
    },
  });
  if (!existingSub) return null;
  if (existingSub.status === "submitted" || existingSub.status === "graded") {
    const err = new Error("Assignment already submitted or graded. Drafts are not available.");
    (err as { code?: string }).code = "ALREADY_SUBMITTED";
    throw err;
  }

  return {
    id: existingSub.id,
    tenantId: existingSub.tenantId,
    assignmentId: existingSub.assignmentId,
    studentId: existingSub.studentId,
    answerText: existingSub.answerText,
    attachmentUrls: existingSub.attachmentUrls,
    version: 1,
    createdAt: existingSub.createdAt,
    updatedAt: existingSub.updatedAt.toISOString ? existingSub.updatedAt.toISOString() : existingSub.updatedAt,
  };
}

export async function deleteAssignmentDraft(
  tenantId: string,
  assignmentId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();
  await validateStudentAssignmentAccess(tenantId, assignmentId, studentId);
  // A concurrent submit must never be removed by a delayed draft deletion.
  await prisma.seniorsAssignmentSubmission.deleteMany({
    where: { tenantId, assignmentId, studentId, status: "pending" },
  });
  return null;
}

export class InvalidAssignmentSubmissionError extends Error {}

export async function submitAssignment(
  tenantId: string,
  assignmentId: string,
  studentId: string,
  answerText: string,
  attachmentUrls: string[] = [],
  expectedUpdatedAt?: Date | string | null,
) {
  const prisma = getPrismaClient();
  await validateStudentAssignmentAccess(tenantId, assignmentId, studentId);

  const files = attachmentUrls.map((url) => url.trim());
  const cleanText = answerText.trim();
  if (files.some((url) => !isValidAttachmentUrl(url))) {
    throw new InvalidAssignmentSubmissionError("Remove or re-upload the invalid attachment before submitting.");
  }
  if (!cleanText && files.length === 0) {
    throw new InvalidAssignmentSubmissionError("Add your work text or upload at least one file.");
  }

  return prisma.$transaction(async (tx) => {
    // 1. Fetch current submission within transaction
    const existing = await tx.seniorsAssignmentSubmission.findUnique({
      where: {
        assignmentId_studentId: { assignmentId, studentId },
      },
    });

    // 2. Prevent resubmitting already submitted or graded work
    if (existing && (existing.status === "submitted" || existing.status === "graded")) {
      const err = new Error("Assignment has already been submitted and cannot be resubmitted.");
      (err as { code?: string }).code = "ALREADY_SUBMITTED";
      throw err;
    }

    // 3. Concurrency check if an existing draft exists on server
    if (existing) {
      {
        const expectedVersion = expectedUpdatedAt ? new Date(expectedUpdatedAt).getTime() : NaN;
        if (existing.updatedAt.getTime() !== expectedVersion) {
          const conflictErr = new Error("Draft conflict: a newer version was saved from another session before submission.");
          (conflictErr as { code?: string; serverDraft?: unknown }).code = "DRAFT_CONFLICT";
          (conflictErr as { code?: string; serverDraft?: unknown }).serverDraft = {
            id: existing.id,
            tenantId: existing.tenantId,
            assignmentId: existing.assignmentId,
            studentId: existing.studentId,
            answerText: existing.answerText,
            attachmentUrls: existing.attachmentUrls,
            updatedAt: existing.updatedAt.toISOString(),
          };
          throw conflictErr;
        }
      }

      // Update atomically with strict Compare-And-Swap (CAS) condition verifying:
      // - assignmentId
      // - studentId
      // - status: "pending"
      // - submittedAt: null
      // - updatedAt: existing.updatedAt (exact version read before the update)
      const updateResult = await tx.seniorsAssignmentSubmission.updateMany({
        where: {
          assignmentId,
          studentId,
          status: "pending",
          submittedAt: null,
          updatedAt: existing.updatedAt,
        },
        data: {
          status: "submitted",
          answerText: cleanText,
          attachmentUrls: files,
          submittedAt: new Date(),
          score: null,
          feedback: "",
          gradedAt: null,
          gradedByName: "",
        },
      });

      if (updateResult.count === 0) {
        // CAS condition failed: either a concurrent autosave changed updatedAt or the status changed
        const current = await tx.seniorsAssignmentSubmission.findUnique({
          where: { assignmentId_studentId: { assignmentId, studentId } },
        });

        if (!current || current.status === "submitted" || current.status === "graded") {
          const err = new Error("Assignment has already been submitted and cannot be resubmitted.");
          (err as { code?: string }).code = "ALREADY_SUBMITTED";
          throw err;
        }

        // Concurrent autosave occurred between read and update -> reject with DRAFT_CONFLICT
        const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
        (conflictErr as { code?: string; serverDraft?: unknown }).code = "DRAFT_CONFLICT";
        (conflictErr as { code?: string; serverDraft?: unknown }).serverDraft = {
          id: current.id,
          tenantId: current.tenantId,
          assignmentId: current.assignmentId,
          studentId: current.studentId,
          answerText: current.answerText,
          attachmentUrls: current.attachmentUrls,
          updatedAt: current.updatedAt.toISOString(),
        };
        throw conflictErr;
      }

      return tx.seniorsAssignmentSubmission.findUniqueOrThrow({
        where: { assignmentId_studentId: { assignmentId, studentId } },
      });
    }

    // Avoid aborting the transaction on a simultaneous insert. Read the
    // committed winner before reporting that the other write won.
    const inserted = await tx.seniorsAssignmentSubmission.createMany({
      data: {
        tenantId,
        assignmentId,
        studentId,
        status: "submitted",
        answerText: cleanText,
        attachmentUrls: files,
        submittedAt: new Date(),
      },
      skipDuplicates: true,
    });
    const concurrent = await tx.seniorsAssignmentSubmission.findUniqueOrThrow({
      where: { assignmentId_studentId: { assignmentId, studentId } },
    });
    if (inserted.count === 1) return concurrent;
    if (concurrent.status === "submitted" || concurrent.status === "graded") {
      const err = new Error("Assignment has already been submitted and cannot be resubmitted.");
      (err as { code?: string }).code = "ALREADY_SUBMITTED";
      throw err;
    }
    const err = new Error("Draft conflict: a newer version has already been saved on the server.");
    Object.assign(err, {
      code: "DRAFT_CONFLICT",
      serverDraft: {
        id: concurrent.id,
        tenantId: concurrent.tenantId,
        assignmentId: concurrent.assignmentId,
        studentId: concurrent.studentId,
        answerText: concurrent.answerText,
        attachmentUrls: concurrent.attachmentUrls,
        updatedAt: concurrent.updatedAt.toISOString(),
      },
    });
    throw err;
  });
}

export class InvalidAssignmentGradeError extends Error {}
export class AssignmentGradeConflictError extends Error {}

async function validateAssignmentCorrections(
  value: unknown, submission: { studentId: string; attachmentUrls: string[] },
  tenantId: string, tenantSlug: string, tx: Prisma.TransactionClient,
): Promise<AssignmentCorrectionPage[]> {
  const invalid = () => new InvalidAssignmentGradeError("Invalid image corrections. Check the original submission pages and mark limits.");
  if (!Array.isArray(value) || value.length > 12) throw invalid();
  const used = new Set<number>();
  const result: AssignmentCorrectionPage[] = [];
  let totalMarks = 0, totalPoints = 0;
  for (const rawPage of value) {
    if (!rawPage || !Number.isInteger(rawPage.attachmentIndex) || rawPage.attachmentIndex < 0 ||
        rawPage.attachmentIndex >= submission.attachmentUrls.length || used.has(rawPage.attachmentIndex) ||
        !Array.isArray(rawPage.marks) || rawPage.marks.length === 0 || rawPage.marks.length > 150) throw invalid();
    const attachmentIndex = rawPage.attachmentIndex as number;
    used.add(attachmentIndex);
    const prefix = `/api/tenants/${encodeURIComponent(tenantSlug)}/seniors/media/`;
    const url = submission.attachmentUrls[attachmentIndex];
    if (!url.startsWith(prefix)) throw invalid();
    const token = url.slice(prefix.length);
    // Never accept an arbitrary URL, public media, PDF, or another pupil's upload.
    const dbImage = /^([A-Za-z0-9_-]+)\.(png|jpe?g|webp)$/i.exec(token);
    const r2Image = /^r2\.([A-Za-z0-9_-]+)\.(png|jpe?g|webp)$/i.exec(token);
    if (dbImage) {
      const asset = await tx.seniorsMediaFile.findFirst({ where: { id: dbImage[1], tenantId,
        fileName: { startsWith: `private-student:${submission.studentId.replace(/[^a-zA-Z0-9_-]/g, "")}:` },
        mimeType: { in: ["image/png", "image/jpeg", "image/webp"] } }, select: { id: true } });
      if (!asset) throw invalid();
    } else if (r2Image) {
      const ownerAndName = Buffer.from(r2Image[1], "base64url").toString("utf8");
      const match = /^([a-zA-Z0-9_-]+)\/([0-9a-f-]{8,64})\.(png|jpe?g|webp)$/i.exec(ownerAndName);
      if (!match || match[1] !== submission.studentId.replace(/[^a-zA-Z0-9_-]/g, "") ||
          match[3].toLowerCase() !== r2Image[2].toLowerCase()) throw invalid();
    } else throw invalid();

    const marks: AssignmentCorrectionMark[] = [];
    for (const item of rawPage.marks) {
      if (!item || !["pen", "tick", "cross", "comment"].includes(item.kind) ||
          !Array.isArray(item.points) || item.points.length < (item.kind === "pen" ? 2 : 1) ||
          item.points.length > (item.kind === "pen" ? 500 : 1)) throw invalid();
      if (++totalMarks > 150 || (totalPoints += item.points.length) > 6000) throw invalid();
      const points = item.points.map((pt: unknown) => {
        if (!Array.isArray(pt) || pt.length !== 2 || !pt.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000)) throw invalid();
        return [pt[0], pt[1]] as [number, number];
      });
      if (item.kind === "comment" && (typeof item.text !== "string" || !item.text.trim() || item.text.length > 160)) throw invalid();
      marks.push({ kind: item.kind, points, ...(item.kind === "comment" ? { text: item.text.trim() } : {}) });
    }
    result.push({ attachmentIndex, marks });
  }
  return result;
}

export async function gradeSubmission(
  tenantId: string,
  submissionId: string,
  input: { score: number; feedback?: string; gradedByName?: string; gradedById?: string; expectedUpdatedAt?: string; corrections?: unknown; tenantSlug?: string },
  client?: Prisma.TransactionClient,
) {
  const write = async (tx: Prisma.TransactionClient) => {
    const existing = await tx.seniorsAssignmentSubmission.findFirst({
      where: { id: submissionId, tenantId, status: { in: ["submitted", "graded"] }, assignment: { tenantId } },
      select: { id: true, status: true, updatedAt: true, score: true, assignmentId: true, studentId: true, attachmentUrls: true,
        assignment: { select: { maxMarks: true } } },
    });
    if (!existing) throw new Error("Submission not found");
    if (!Number.isFinite(input.score) || input.score < 0 || input.score > (existing.assignment.maxMarks ?? 10000)) {
      throw new InvalidAssignmentGradeError(existing.assignment.maxMarks == null
        ? "Score must be between 0 and 10000. This legacy assignment has no recorded maximum."
        : "Score exceeds the assignment's maximum marks or is negative.");
    }
    // Older clients can grade once; revisions require the exact fetched version.
    if ((existing.status === "graded" || input.expectedUpdatedAt !== undefined) &&
        (!input.expectedUpdatedAt || Date.parse(input.expectedUpdatedAt) !== existing.updatedAt.getTime())) {
      throw new AssignmentGradeConflictError("This grade has changed. Refresh before grading again.");
    }
    const corrections = input.corrections === undefined ? undefined : await validateAssignmentCorrections(input.corrections, existing, tenantId, input.tenantSlug ?? "", tx);
    const updated = await tx.seniorsAssignmentSubmission.updateMany({
      where: { id: submissionId, tenantId, status: existing.status, updatedAt: existing.updatedAt },
      data: {
        status: "graded",
        score: input.score,
        ...(corrections !== undefined ? { corrections: corrections as unknown as Prisma.InputJsonValue } : {}),
        feedback: input.feedback?.trim() ?? "",
        gradedAt: new Date(),
        updatedAt: new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1)),
        gradedByName: input.gradedByName ?? "",
      },
    });
    if (updated.count === 0) throw new AssignmentGradeConflictError("This grade has changed. Refresh before grading again.");
    // Audit the mark change in the existing event store; never duplicate answer text.
    if (input.gradedById) await tx.seniorsAnalyticsEvent.create({
      data: { tenantId, eventType: "assignment_grade_revision", userId: input.gradedById, role: "teacher",
        metadata: { assignmentId: existing.assignmentId, submissionId, previousScore: existing.score, score: input.score, correctedPageCount: corrections?.length ?? null } },
    });
    return tx.seniorsAssignmentSubmission.findFirstOrThrow({
      where: { id: submissionId, tenantId },
    });
  };
  return client ? write(client) : getPrismaClient().$transaction(write);
}

export async function upsertTopicProgress(
  tenantId: string,
  topicId: string,
  studentId: string,
  input: { progressPercent?: number; isCompleted?: boolean },
  prisma: Prisma.TransactionClient = getPrismaClient(),
) {
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
  });
  if (!topic) throw new Error("Topic not found");

  const existing = await prisma.seniorsTopicProgress.findUnique({
    where: { topicId_studentId: { topicId, studentId } },
  });

  const nextPercent = Math.max(
    0,
    Math.min(100, input.progressPercent ?? existing?.progressPercent ?? 0),
  );
  const progressPercent =
    input.isCompleted === true
      ? 100
      : Math.max(existing?.progressPercent ?? 0, nextPercent);
  // Always treat 100% as completed so home/progress/learn stay in sync
  // (even if an earlier quiz attempt set isCompleted=false).
  const isCompleted =
    input.isCompleted === true ||
    existing?.isCompleted === true ||
    progressPercent >= 100;

  return prisma.seniorsTopicProgress.upsert({
    where: { topicId_studentId: { topicId, studentId } },
    create: {
      tenantId,
      topicId,
      studentId,
      progressPercent,
      isCompleted,
      lastVisitedAt: new Date(),
    },
    update: {
      progressPercent,
      isCompleted,
      lastVisitedAt: new Date(),
    },
  });
}

export async function submitQuizAttempt(
  tenantId: string,
  quizId: string,
  studentId: string,
  answers: Record<string, number>,
  expectedQuizVersion?: string,
  submissionKey?: string,
) {
  const prisma = getPrismaClient();
  // Reuse the existing unique primary key; scope it to the authenticated account and quiz.
  // A fresh key means an intentional retake. Older clients retain their existing behavior.
  const attemptId = submissionKey
    ? "qa_" + createHash("sha256").update(JSON.stringify([tenantId, studentId, quizId, submissionKey])).digest("hex")
    : undefined;
  const run = () => retrySerializable(() => prisma.$transaction(async (tx) => {
    const [quiz, studentProfile] = await Promise.all([
      tx.seniorsQuiz.findFirst({
        where: { id: quizId, tenantId, status: "published" },
        include: {
          topic: {
            select: {
              chapter: {
                select: {
                  subject: {
                    select: { classId: true },
                  },
                },
              },
            },
          },
        },
      }),
      tx.seniorsStudentProfile.findFirst({
        where: { tenantId, studentId },
        select: { classId: true },
      }),
    ]);
    if (!quiz) throw new Error("Quiz not found");
    const quizClassId = quiz.topic?.chapter?.subject?.classId;
    if (!studentProfile?.classId || !quizClassId || studentProfile.classId !== quizClassId) {
      throw new Error("Quiz is not assigned to your class");
    }

    if (attemptId) {
      const existing = await tx.seniorsQuizAttempt.findFirst({
        where: { id: attemptId, tenantId, quizId, studentId },
      });
      if (existing) {
        const previous = existing.answers as Record<string, unknown>;
        if ((expectedQuizVersion !== undefined && Date.parse(expectedQuizVersion) !== existing.quizVersion?.getTime()) ||
            Object.keys(previous).length !== Object.keys(answers).length ||
            Object.entries(answers).some(([id, answer]) => !Object.hasOwn(previous, id) || previous[id] !== answer)) {
          throw new Error("Quiz submission already recorded with different answers");
        }
        return { ...existing, replayed: true };
      }
    }

    const quizVersion = quiz.publishedAt ?? quiz.updatedAt;
    // Published quizzes have a known revision; only legacy rows without a publication timestamp accept older clients.
    if ((quiz.publishedAt && expectedQuizVersion === undefined) ||
        (expectedQuizVersion !== undefined && Date.parse(expectedQuizVersion) !== quizVersion.getTime())) {
      throw new Error("Quiz has changed; refresh before submitting");
    }
    const questions = (quiz.questions as unknown as SeniorsQuizQuestion[]) ?? [];
    // A malformed or stale client answer must not silently become a mark.
    if (!Array.isArray(questions) || !questions.length ||
        questions.some((q) => !q || typeof q.id !== "string" || !q.id || !Array.isArray(q.options) || !Number.isInteger(q.correctIndex) ||
          q.correctIndex < 0 || q.correctIndex >= q.options.length)) {
      throw new Error("Quiz needs teacher review");
    }
    const byId = new Map(questions.map((q) => [q.id, q]));
    if (byId.size !== questions.length) throw new Error("Quiz needs teacher review");
    if (Object.entries(answers).some(([id, value]) =>
      !byId.has(id) || !Number.isInteger(value) || value < -1 || value >= byId.get(id)!.options.length)) {
      throw new Error("Quiz answers are invalid or out of date");
    }
    let score = 0;
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) score += 1;
    }
    const maxScore = questions.length || 1;
    const pct = Math.round((score / maxScore) * 100);

    const attempt = await tx.seniorsQuizAttempt.create({
      data: {
        ...(attemptId ? { id: attemptId } : {}),
        tenantId,
        quizId,
        studentId,
        answers,
        score,
        maxScore,
        quizVersion,
        submittedAt: new Date(),
      },
    });

    if (quiz.topicId) {
      await upsertTopicProgress(tenantId, quiz.topicId, studentId, {
        progressPercent: pct >= 60 ? 100 : Math.max(pct, 75),
        isCompleted: pct >= 60,
      }, tx);
    }

    return { ...attempt, replayed: false };
  }, { isolationLevel: "Serializable" }));
  try {
    return await run();
  } catch (error) {
    // Two requests with the same key may race on the primary key; only retry the
    // known rolled-back unique conflict and re-check authorization and payload.
    if (!attemptId || (error as { code?: string } | null)?.code !== "P2002") throw error;
    return run();
  }
}

export async function createSchoolUser(
  tenantId: string,
  input: {
    fullName: string;
    email: string;
    password?: string;
    userType: "student" | "parent" | "teacher" | "school-admin";
    phone?: string;
    classId?: string;
    rollNumber?: string;
    childStudentId?: string;
    childStudentIds?: string[];
    teacherAssignment?: { classId: string; subjectId: string };
    teacherAssignments?: { classId: string; subjectId: string }[];
  },
) {
  const prisma = getPrismaClient();
  const email = input.email.trim().toLowerCase();
  const passwordHash = input.password?.trim() ? await hashPassword(input.password) : null;

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.platformUser.findFirst({
        where: { tenantId, email },
      });
      if (existing) throw new Error("Email already exists");

      if (input.userType === "student" && input.classId) {
        const cls = await tx.seniorsClass.findFirst({
          where: { id: input.classId, tenantId },
          select: { id: true },
        });
        if (!cls) throw new Error("Class not found in this school");
      }

      const user = await tx.platformUser.create({
        data: {
          id: newUserId(input.userType.slice(0, 3)),
          tenantId,
          fullName: input.fullName.trim(),
          email,
          passwordHash,
          phone: input.phone?.trim() ?? "",
          userType: input.userType,
          source: "admin",
          joinedAt: new Date(),
        },
      });

      if (input.userType === "student" && input.classId) {
        await tx.seniorsStudentProfile.create({
          data: {
            tenantId,
            classId: input.classId,
            studentId: user.id,
            rollNumber: input.rollNumber?.trim() ?? "",
          },
        });
      }

      if (input.userType === "parent") {
        const childIds = [
          ...new Set(
            [...(input.childStudentIds ?? []), input.childStudentId ?? ""]
              .map((id) => id.trim())
              .filter(Boolean),
          ),
        ];
        if (childIds.length > 0) {
          const valid = await tx.platformUser.findMany({
            where: { tenantId, userType: "student", id: { in: childIds } },
            select: { id: true },
          });
          if (valid.length > 0) {
            await tx.seniorsParentChild.createMany({
              data: valid.map((student) => ({
                tenantId,
                parentId: user.id,
                studentId: student.id,
              })),
            });
          }
        }
      }

      if (input.userType === "teacher" && input.teacherAssignment) {
        const { classId, subjectId } = input.teacherAssignment;
        const subject = await tx.seniorsSubject.findFirst({
          where: { id: subjectId, classId, tenantId, class: { tenantId } },
          select: { id: true },
        });
        if (!subject) throw new Error("Subject does not belong to the selected class");
        await tx.seniorsTeacherAssignment.create({
          data: { tenantId, teacherId: user.id, classId, subjectId },
        });
      }

      if (input.userType === "teacher" && input.teacherAssignments?.length) {
        await writeTeacherAssignments(tx, tenantId, user.id, input.teacherAssignments);
      }
      return user;
    });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "P2002") throw new Error("Email already exists");
    throw error;
  }
}

export class InvalidStudentClassError extends Error {
  constructor() {
    super("Select a class that belongs to this school.");
  }
}

export async function updateSchoolUser(
  tenantId: string,
  userId: string,
  input: {
    fullName?: string;
    email?: string;
    password?: string;
    phone?: string;
    classId?: string;
    rollNumber?: string;
    teacherAssignments?: { classId: string; subjectId: string }[];
    childStudentIds?: string[];
  },
) {
  const prisma = getPrismaClient();
  const passwordHash = input.password?.trim() ? await hashPassword(input.password) : undefined;

  return prisma.$transaction(async (tx) => {
    const user = await tx.platformUser.findFirst({
      where: {
        id: userId,
        tenantId,
        userType: { in: ["teacher", "student", "parent"] },
      },
      include: { seniorsStudentProfile: true },
    });
    if (!user) throw new Error("User not found");

    const classId = user.userType === "student" ? input.classId?.trim() : undefined;
    if (classId) {
      const schoolClass = await tx.seniorsClass.findFirst({
        where: { id: classId, tenantId },
        select: { id: true },
      });
      if (!schoolClass) throw new InvalidStudentClassError();
    }

    if (input.email !== undefined) {
      const email = input.email.trim().toLowerCase();
      const existing = await tx.platformUser.findFirst({
        where: { tenantId, email, NOT: { id: userId } },
      });
      if (existing) throw new Error("Email already exists");
    }

    const updated = await tx.platformUser.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
      },
    });

    if (
      user.userType === "student" &&
      (classId || input.rollNumber !== undefined)
    ) {
      if (user.seniorsStudentProfile) {
        await tx.seniorsStudentProfile.update({
          where: { studentId: userId },
          data: {
            ...(classId ? { classId } : {}),
            ...(input.rollNumber !== undefined
              ? { rollNumber: input.rollNumber.trim() }
              : {}),
          },
        });
      } else if (classId) {
        await tx.seniorsStudentProfile.create({
          data: {
            tenantId,
            studentId: userId,
            classId,
            rollNumber: input.rollNumber?.trim() ?? "",
          },
        });
      }
    }

    if (passwordHash || (input.email !== undefined && input.email.trim().toLowerCase() !== user.email.toLowerCase())) {
      const { bumpUserSessionVersion } = await import(
        "@/infrastructure/auth/seniors-session-versions"
      );
      await bumpUserSessionVersion(userId, tx);
    }
    if (user.userType === "teacher" && input.teacherAssignments !== undefined) {
      await writeTeacherAssignments(tx, tenantId, userId, input.teacherAssignments);
    }
    if (user.userType === "parent" && input.childStudentIds !== undefined) {
      await replaceParentChildren(tx, tenantId, userId, input.childStudentIds);
    }
    return updated;
  });
}

export async function moveStudentsToClass(
  tenantId: string,
  studentIds: string[],
  classId: string,
) {
  const prisma = getPrismaClient();
  const unique = [...new Set(studentIds.map((id) => id.trim()).filter(Boolean))];
  const klass = await prisma.seniorsClass.findFirst({
    where: { id: classId, tenantId },
  });
  if (!klass) throw new Error("Class not found");

  const moved: string[] = [];
  const skipped: { id: string; reason: string }[] = [];

  for (const studentId of unique) {
    const user = await prisma.platformUser.findFirst({
      where: { id: studentId, tenantId, userType: "student" },
      include: { seniorsStudentProfile: true },
    });
    if (!user) {
      skipped.push({ id: studentId, reason: "Student not found" });
      continue;
    }
    if (user.seniorsStudentProfile) {
      await prisma.seniorsStudentProfile.update({
        where: { studentId },
        data: { classId },
      });
    } else {
      await prisma.seniorsStudentProfile.create({
        data: {
          tenantId,
          studentId,
          classId,
          rollNumber: "",
        },
      });
    }
    moved.push(studentId);
  }

  return {
    moved,
    skipped,
    class: { id: klass.id, name: klass.name, section: klass.section },
  };
}

export async function deleteSchoolUser(tenantId: string, userId: string) {
  const prisma = getPrismaClient();
  const user = await prisma.platformUser.findFirst({
    where: {
      id: userId,
      tenantId,
      userType: { in: ["teacher", "student", "parent"] },
    },
  });
  if (!user) throw new Error("User not found");

  await prisma.$transaction(async (tx) => {
    await tx.platformUser.delete({ where: { id: userId, tenantId, userType: { in: ["teacher", "student", "parent"] } } });
    const { bumpUserSessionVersion } = await import(
      "@/infrastructure/auth/seniors-session-versions"
    );
    await bumpUserSessionVersion(userId, tx);
  });
  return { id: userId };
}

export async function deleteSchoolUsers(
  tenantId: string,
  userIds: string[],
  userType?: "teacher" | "student" | "parent",
) {
  const unique = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))];
  const deleted: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  const prisma = getPrismaClient();
  const { bumpUserSessionVersion } = await import("@/infrastructure/auth/seniors-session-versions");
  for (const id of unique) {
    try {
      const removed = await prisma.$transaction(async (tx) => {
        const user = await tx.platformUser.findFirst({
        where: {
          id,
          tenantId,
          ...(userType ? { userType } : { userType: { in: ["teacher", "student", "parent"] } }),
        },
      });
        if (!user) return false;
        await bumpUserSessionVersion(id, tx);
        await tx.platformUser.delete({ where: { id, tenantId } });
        return true;
      });
      if (removed) deleted.push(id);
      else skipped.push({ id, reason: "User not found" });
    } catch (error) {
      skipped.push({
        id,
        reason: error instanceof Error ? error.message : "Failed",
      });
    }
  }
  return { deleted, skipped };
}

export async function addAssignmentToTeachers(
  tenantId: string,
  teacherIds: string[],
  assignment: { classId: string; subjectId: string },
) {
  const prisma = getPrismaClient();
  const unique = [...new Set(teacherIds.map((id) => id.trim()).filter(Boolean))];
  const subject = await prisma.seniorsSubject.findFirst({
    where: {
      id: assignment.subjectId,
      tenantId,
      classId: assignment.classId,
    },
    include: {
      class: { select: { id: true, name: true, section: true } },
    },
  });
  if (!subject) throw new Error("Subject does not belong to the selected class");

  const added: {
    teacherId: string;
    classId: string;
    className: string;
    section: string;
    subjectId: string;
    subjectName: string;
  }[] = [];
  const skipped: { id: string; reason: string }[] = [];

  for (const teacherId of unique) {
    const teacher = await prisma.platformUser.findFirst({
      where: { id: teacherId, tenantId, userType: "teacher" },
    });
    if (!teacher) {
      skipped.push({ id: teacherId, reason: "Teacher not found" });
      continue;
    }
    const existing = await prisma.seniorsTeacherAssignment.findFirst({
      where: {
        tenantId,
        teacherId,
        classId: assignment.classId,
        subjectId: assignment.subjectId,
      },
    });
    if (existing) {
      skipped.push({ id: teacherId, reason: "Already assigned" });
      continue;
    }
    await prisma.seniorsTeacherAssignment.create({
      data: {
        tenantId,
        teacherId,
        classId: assignment.classId,
        subjectId: assignment.subjectId,
      },
    });
    added.push({
      teacherId,
      classId: subject.class.id,
      className: subject.class.name,
      section: subject.class.section,
      subjectId: subject.id,
      subjectName: subject.name,
    });
  }

  return { added, skipped };
}

export async function setParentChildren(
  tenantId: string,
  parentId: string,
  studentIds: string[],
) {
  return getPrismaClient().$transaction((tx) => replaceParentChildren(tx, tenantId, parentId, studentIds),
    { isolationLevel: "Serializable" });
}

async function replaceParentChildren(tx: Prisma.TransactionClient, tenantId: string, parentId: string, studentIds: string[]) {
    const parent = await tx.platformUser.findFirst({
      where: { id: parentId, tenantId, userType: "parent" },
    });
    if (!parent) throw new Error("Parent not found");

    const unique = [...new Set(studentIds.map((id) => id.trim()).filter(Boolean))];
    const validStudents = unique.length
      ? await tx.platformUser.findMany({
          where: { tenantId, userType: "student", id: { in: unique } },
          select: { id: true },
        })
      : [];
    if (validStudents.length !== unique.length) throw new Error("Select students from this school.");
    const nextIds = new Set(validStudents.map((s) => s.id));

    const existing = await tx.seniorsParentChild.findMany({
      where: { tenantId, parentId },
    });
    const existingIds = new Set(existing.map((link) => link.studentId));
    const toAdd = [...nextIds].filter((id) => !existingIds.has(id));
    const toRemove = existing.filter((link) => !nextIds.has(link.studentId));

    if (toAdd.length > 0) {
      await tx.seniorsParentChild.createMany({
        data: toAdd.map((studentId) => ({ tenantId, parentId, studentId })),
      });
    }
    if (toRemove.length > 0) {
      await tx.seniorsParentChild.deleteMany({
        where: { id: { in: toRemove.map((link) => link.id) } },
      });
    }

    return { linked: [...nextIds] };
}

export async function unlinkParentChild(
  tenantId: string,
  parentId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();
  const link = await prisma.seniorsParentChild.findFirst({
    where: { tenantId, parentId, studentId },
  });
  if (!link) throw new Error("Parent link not found");

  await prisma.seniorsParentChild.delete({ where: { id: link.id } });
  return { ok: true };
}

export async function upsertSchoolSettings(
  tenantId: string,
  input: {
    schoolName?: string;
    logoUrl?: string;
    primaryColor?: string;
    markingScheme?: string;
    answerFormat?: string;
  },
) {
  const prisma = getPrismaClient();
  const createBase = {
    tenantId,
    schoolName: input.schoolName ?? "",
    primaryColor: input.primaryColor ?? "#2563EB",
    markingScheme: input.markingScheme ?? "",
    answerFormat: input.answerFormat ?? "",
  };
  const updateBase = {
    ...(input.schoolName !== undefined ? { schoolName: input.schoolName } : {}),
    ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
    ...(input.markingScheme !== undefined ? { markingScheme: input.markingScheme } : {}),
    ...(input.answerFormat !== undefined ? { answerFormat: input.answerFormat } : {}),
  };

  try {
    return await prisma.seniorsSchoolSettings.upsert({
      where: { tenantId },
      create: { ...createBase, logoUrl: input.logoUrl ?? "" },
      update: {
        ...updateBase,
        ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("Unknown argument `logoUrl`")) throw error;

    const row = await prisma.seniorsSchoolSettings.upsert({
      where: { tenantId },
      create: createBase,
      update: updateBase,
    });
    if (input.logoUrl !== undefined) {
      await prisma.$executeRawUnsafe(
        `UPDATE "SeniorsSchoolSettings" SET "logoUrl" = $1 WHERE "tenantId" = $2`,
        input.logoUrl,
        tenantId,
      );
    }
    return { ...row, logoUrl: input.logoUrl ?? "" };
  }
}

export async function ensureTopicSlug(tenantId: string, title: string) {
  const base = slugify(title) || "topic";
  const prisma = getPrismaClient();
  const yearId = await getActiveAcademicYearId(tenantId);
  if (!yearId) return base;
  let slug = base;
  let i = 1;
  while (
    await prisma.seniorsTopic.findFirst({
      where: { tenantId, academicYearId: yearId, slug },
    })
  ) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

export async function createCurriculumTopic(
  tenantId: string,
  input: {
    subjectId: string;
    chapterId?: string;
    chapterName?: string;
    chapterNumber?: number;
    title: string;
    number?: string;
  },
) {
  const prisma = getPrismaClient();
  const academicYearId = await getActiveAcademicYearId(tenantId);
  if (!academicYearId) throw new Error("No active academic year");

  const subject = await prisma.seniorsSubject.findFirst({
    where: { id: input.subjectId, tenantId },
  });
  if (!subject) throw new Error("Subject not found");

  let chapterId = input.chapterId;
  if (chapterId) {
    const chapter = await prisma.seniorsChapter.findFirst({
      where: { id: chapterId, tenantId, subjectId: subject.id },
    });
    if (!chapter) throw new Error("Chapter not found for this subject");
  } else {
    const chapterName = input.chapterName?.trim();
    if (!chapterName) throw new Error("Chapter name is required");
    const existing = await prisma.seniorsChapter.findFirst({
      where: {
        tenantId,
        subjectId: subject.id,
        name: { equals: chapterName, mode: "insensitive" },
      },
    });
    if (existing) {
      chapterId = existing.id;
    } else {
      const created = await prisma.seniorsChapter.create({
        data: {
          tenantId,
          subjectId: subject.id,
          name: chapterName,
          number: input.chapterNumber ?? 1,
          sortOrder: input.chapterNumber ?? 1,
        },
      });
      chapterId = created.id;
    }
  }

  const title = input.title.trim();
  if (!title) throw new Error("Topic title is required");
  const slug = await ensureTopicSlug(tenantId, title);
  const topicCount = await prisma.seniorsTopic.count({
    where: { tenantId, chapterId },
  });

  const topic = await prisma.seniorsTopic.create({
    data: {
      tenantId,
      chapterId,
      academicYearId,
      slug,
      title,
      number: input.number?.trim() || `${topicCount + 1}`,
      contentStatus: "missing",
      sortOrder: topicCount + 1,
    },
    include: {
      chapter: { include: { subject: true } },
    },
  });

  return topic;
}

export async function createSchoolClass(
  tenantId: string,
  input: {
    name: string;
    section?: string;
    board?: string;
    sortOrder?: number;
  },
) {
  const prisma = getPrismaClient();
  const name = input.name.trim() || "Class";
  const section = (input.section ?? "").trim().toUpperCase();
  const existing = await prisma.seniorsClass.findFirst({
    where: {
      tenantId,
      name: { equals: name, mode: "insensitive" },
      section: { equals: section, mode: "insensitive" },
    },
  });
  if (existing) throw new Error("Class with this name and section already exists");

  return prisma.seniorsClass.create({
    data: {
      tenantId,
      name,
      section,
      board: input.board?.trim() || "CBSE",
      sortOrder: input.sortOrder ?? 0,
    },
  });
}

export async function updateSchoolClass(
  tenantId: string,
  classId: string,
  input: {
    name?: string;
    section?: string;
    board?: string;
    sortOrder?: number;
  },
) {
  const prisma = getPrismaClient();
  const klass = await prisma.seniorsClass.findFirst({
    where: { id: classId, tenantId },
  });
  if (!klass) throw new Error("Class not found");

  const name = input.name !== undefined ? input.name.trim() : klass.name;
  const section =
    input.section !== undefined ? input.section.trim().toUpperCase() : klass.section;

  const clash = await prisma.seniorsClass.findFirst({
    where: {
      tenantId,
      name: { equals: name, mode: "insensitive" },
      section: { equals: section, mode: "insensitive" },
      NOT: { id: classId },
    },
  });
  if (clash) throw new Error("Class with this name and section already exists");

  return prisma.seniorsClass.update({
    where: { id: classId },
    data: {
      name,
      section,
      ...(input.board !== undefined ? { board: input.board.trim() || "CBSE" } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
}

export async function deleteSchoolClass(tenantId: string, classId: string) {
  const prisma = getPrismaClient();
  const klass = await prisma.seniorsClass.findFirst({
    where: { id: classId, tenantId },
    include: {
      _count: { select: { students: true, subjects: true } },
    },
  });
  if (!klass) throw new Error("Class not found");
  if (klass._count.students > 0) {
    throw new Error("Move or remove students before deleting this class");
  }
  if (klass._count.subjects > 0) {
    throw new Error("Remove subjects from this class before deleting");
  }

  await prisma.seniorsClass.delete({ where: { id: classId } });
  return { id: classId };
}

export async function deleteSchoolClasses(tenantId: string, classIds: string[]) {
  const unique = [...new Set(classIds.map((id) => id.trim()).filter(Boolean))];
  const deleted: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const id of unique) {
    try {
      await deleteSchoolClass(tenantId, id);
      deleted.push(id);
    } catch (error) {
      skipped.push({
        id,
        reason: error instanceof Error ? error.message : "Failed",
      });
    }
  }
  return { deleted, skipped };
}

export async function updateSchoolClassesBoard(
  tenantId: string,
  classIds: string[],
  board: string,
) {
  const prisma = getPrismaClient();
  const unique = [...new Set(classIds.map((id) => id.trim()).filter(Boolean))];
  const nextBoard = board.trim() || "CBSE";
  await prisma.seniorsClass.updateMany({
    where: { tenantId, id: { in: unique } },
    data: { board: nextBoard },
  });
  return { updated: unique, board: nextBoard };
}

export async function createSchoolSubject(
  tenantId: string,
  input: { classId: string; name: string; sortOrder?: number },
) {
  const prisma = getPrismaClient();
  const name = input.name.trim();
  if (!name) throw new Error("Subject name is required");

  const klass = await prisma.seniorsClass.findFirst({
    where: { id: input.classId, tenantId },
  });
  if (!klass) throw new Error("Class not found");

  const existing = await prisma.seniorsSubject.findFirst({
    where: {
      tenantId,
      classId: input.classId,
      name: { equals: name, mode: "insensitive" },
    },
  });
  if (existing) throw new Error("Subject already exists in this class");

  return prisma.seniorsSubject.create({
    data: {
      tenantId,
      classId: input.classId,
      name,
      sortOrder: input.sortOrder ?? 0,
    },
  });
}

export async function updateSchoolSubject(
  tenantId: string,
  subjectId: string,
  input: { name?: string; sortOrder?: number },
) {
  const prisma = getPrismaClient();
  const subject = await prisma.seniorsSubject.findFirst({
    where: { id: subjectId, tenantId },
  });
  if (!subject) throw new Error("Subject not found");

  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new Error("Subject name is required");
    const clash = await prisma.seniorsSubject.findFirst({
      where: {
        tenantId,
        classId: subject.classId,
        name: { equals: name, mode: "insensitive" },
        NOT: { id: subjectId },
      },
    });
    if (clash) throw new Error("Subject already exists in this class");
  }

  return prisma.seniorsSubject.update({
    where: { id: subjectId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
}

export async function deleteSchoolSubject(tenantId: string, subjectId: string) {
  const prisma = getPrismaClient();
  const subject = await prisma.seniorsSubject.findFirst({
    where: { id: subjectId, tenantId },
    include: {
      _count: { select: { chapters: true, teacherAssignments: true } },
    },
  });
  if (!subject) throw new Error("Subject not found");
  if (subject._count.chapters > 0) {
    throw new Error("Remove chapters/topics from this subject before deleting");
  }

  await prisma.seniorsSubject.delete({ where: { id: subjectId } });
  return { id: subjectId };
}

export async function setTeacherAssignments(
  tenantId: string,
  teacherId: string,
  assignments: { classId: string; subjectId: string }[],
) {
  return getPrismaClient().$transaction((tx) => writeTeacherAssignments(tx, tenantId, teacherId, assignments),
    { isolationLevel: "Serializable" });
}

async function writeTeacherAssignments(
  prisma: Prisma.TransactionClient, tenantId: string, teacherId: string,
  assignments: { classId: string; subjectId: string }[],
) {
  const teacher = await prisma.platformUser.findFirst({
    where: { id: teacherId, tenantId, userType: "teacher" },
  });
  if (!teacher) throw new Error("Teacher not found");

  const unique = new Map<string, { classId: string; subjectId: string }>();
  for (const row of assignments) {
    if (!row.classId || !row.subjectId) continue;
    unique.set(`${row.classId}:${row.subjectId}`, {
      classId: row.classId,
      subjectId: row.subjectId,
    });
  }
  const rows = [...unique.values()];

  for (const row of rows) {
    const subject = await prisma.seniorsSubject.findFirst({
      where: { id: row.subjectId, tenantId, classId: row.classId },
    });
    if (!subject) {
      throw new Error("Subject does not belong to the selected class");
    }
  }

  await prisma.seniorsTeacherAssignment.deleteMany({ where: { tenantId, teacherId } });
  if (rows.length) {
    await prisma.seniorsTeacherAssignment.createMany({
      data: rows.map((row) => ({ tenantId, teacherId, classId: row.classId, subjectId: row.subjectId })),
    });
  }

  return prisma.seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId },
    include: {
      class: { select: { id: true, name: true, section: true } },
      subject: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function promoteClassStudents(
  tenantId: string,
  fromClassId: string,
  toClassId: string,
) {
  const prisma = getPrismaClient();
  if (fromClassId === toClassId) throw new Error("Source and target class must differ");

  const [fromClass, toClass] = await Promise.all([
    prisma.seniorsClass.findFirst({ where: { id: fromClassId, tenantId } }),
    prisma.seniorsClass.findFirst({ where: { id: toClassId, tenantId } }),
  ]);
  if (!fromClass || !toClass) throw new Error("Class not found");

  const result = await prisma.seniorsStudentProfile.updateMany({
    where: { tenantId, classId: fromClassId },
    data: { classId: toClassId },
  });
  return { moved: result.count, fromClassId, toClassId };
}

export async function bulkCreateStudents(
  tenantId: string,
  rows: {
    fullName: string;
    email: string;
    password?: string;
    phone?: string;
    classId: string;
    rollNumber?: string;
  }[],
) {
  const results: { email: string; ok: boolean; id?: string; error?: string }[] = [];
  for (const row of rows) {
    try {
      const user = await createSchoolUser(tenantId, {
        fullName: row.fullName,
        email: row.email,
        password: row.password?.trim() || generateTemporaryPassword(),
        userType: "student",
        phone: row.phone,
        classId: row.classId,
        rollNumber: row.rollNumber,
      });
      results.push({ email: row.email, ok: true, id: user.id });
    } catch (err) {
      results.push({
        email: row.email,
        ok: false,
        error: err instanceof Error ? err.message : "Failed",
      });
    }
  }
  return results;
}

export async function bulkCreateTeachers(
  tenantId: string,
  rows: {
    fullName: string;
    email: string;
    password?: string;
    phone?: string;
  }[],
  assignment?: { classId: string; subjectId: string },
) {
  const results: { email: string; ok: boolean; id?: string; error?: string }[] = [];
  for (const row of rows) {
    try {
      const user = await createSchoolUser(tenantId, {
        fullName: row.fullName,
        email: row.email,
        password: row.password?.trim() || generateTemporaryPassword(),
        userType: "teacher",
        phone: row.phone,
        teacherAssignment: assignment,
      });
      results.push({ email: row.email, ok: true, id: user.id });
    } catch (err) {
      results.push({
        email: row.email,
        ok: false,
        error: err instanceof Error ? err.message : "Failed",
      });
    }
  }
  return results;
}

export async function bulkCreateParents(
  tenantId: string,
  rows: {
    fullName: string;
    email: string;
    password?: string;
    phone?: string;
    children?: string[];
  }[],
) {
  const prisma = getPrismaClient();
  const students = await prisma.platformUser.findMany({
    where: { tenantId, userType: "student" },
    select: { id: true, email: true, fullName: true },
  });

  function matchStudent(token: string) {
    const exact = token.trim();
    if (!exact) return null;
    const byId = students.find((student) => student.id === exact);
    if (byId) return byId;
    const normalized = exact.toLowerCase();
    const byEmail = students.filter((student) => student.email.trim().toLowerCase() === normalized);
    if (byEmail.length > 1) {
      throw new Error("Ambiguous student email. Use the student's unique ID.");
    }
    if (byEmail.length === 1) return byEmail[0];

    const byName = students.filter((student) => student.fullName.trim().toLowerCase() === normalized);
    if (byName.length > 1) {
      throw new Error("Ambiguous student name. Use the student's unique ID or email.");
    }
    return byName[0] ?? null;
  }

  const results: {
    email: string;
    ok: boolean;
    id?: string;
    reused?: boolean;
    linked?: number;
    linkedStudentIds?: string[];
    unmatched?: string[];
    error?: string;
  }[] = [];

  for (const row of rows) {
    let email = "";
    try {
      if (!row || typeof row.email !== "string" || !row.email.trim() ||
          typeof row.fullName !== "string" ||
          (row.password !== undefined && typeof row.password !== "string") ||
          (row.phone !== undefined && typeof row.phone !== "string") ||
          (row.children !== undefined && (!Array.isArray(row.children) || row.children.some((child) => typeof child !== "string")))) {
        throw new Error("Invalid parent details");
      }
      email = row.email.trim().toLowerCase();
      const childTokens = [...new Set((row.children ?? []).map((c) => c.trim()).filter(Boolean))];
      const matchedIds: string[] = [];
      const unmatched: string[] = [];
      for (const token of childTokens) {
        const student = matchStudent(token);
        if (student) matchedIds.push(student.id);
        else unmatched.push(token);
      }
      const uniqueChildIds = [...new Set(matchedIds)];

      const existing = await prisma.platformUser.findFirst({
        where: { tenantId, email },
      });

      if (existing && existing.userType !== "parent") {
        throw new Error("Email already exists");
      }

      let parentId = existing?.id;
      if (!existing) {
        const user = await createSchoolUser(tenantId, {
          fullName: row.fullName,
          email,
          password: row.password?.trim() || generateTemporaryPassword(),
          userType: "parent",
          phone: row.phone,
          childStudentIds: uniqueChildIds,
        });
        parentId = user.id;
      } else {
        const current = await prisma.seniorsParentChild.findMany({
          where: { tenantId, parentId: existing.id },
          select: { studentId: true },
        });
        await setParentChildren(tenantId, existing.id, [
          ...new Set([...current.map((l) => l.studentId), ...uniqueChildIds]),
        ]);
        if (row.fullName.trim() || row.phone?.trim()) {
          await updateSchoolUser(tenantId, existing.id, {
            ...(row.fullName.trim() ? { fullName: row.fullName } : {}),
            ...(row.phone?.trim() ? { phone: row.phone } : {}),
          });
        }
      }

      results.push({
        email,
        ok: true,
        id: parentId,
        reused: Boolean(existing),
        linked: uniqueChildIds.length,
        linkedStudentIds: uniqueChildIds,
        unmatched: unmatched.length > 0 ? unmatched : undefined,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      const visibleErrors = [
        "Invalid parent details", "Email already exists", "Parent not found",
        "Select students from this school.",
        "Ambiguous student email. Use the student's unique ID.",
        "Ambiguous student name. Use the student's unique ID or email.",
      ];
      results.push({
        email,
        ok: false,
        error: visibleErrors.includes(message) ? message : "Could not import parent. Please try again.",
      });
    }
  }
  return results;
}
