/**
 * Topic Studio version history. A version is a full JSON snapshot of the
 * topic's current working state (draft values when a draft exists, otherwise
 * published), its content blocks and its quizzes.
 *
 * Snapshots are taken on publish, on demand ("Save version"), and
 * automatically before a restore, so a restore can always be undone.
 *
 * Restore rolls the topic back for students immediately: overview fields are
 * written as published values, content blocks are replaced, and quizzes in the
 * snapshot are updated in place (never deleted, so quiz attempts are kept).
 */
import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { normalizeTopicDiagrams, type TopicDiagramItem } from "@/domain/seniors/topic-diagrams";
import {
  orFallbackIfMissing,
  withOptionalTable,
} from "@/infrastructure/seniors/seniors-optional-table";

const TABLE = ["SeniorsTopicVersion"];
const FEATURE = "Version history";
const KEEP_VERSIONS = 30;

export type TopicSnapshot = {
  schema: 1;
  topic: {
    learningObjective: string;
    teacherExplanation: string;
    keywords: string[];
    diagramUrl: string;
    diagrams: TopicDiagramItem[];
    contentStatus: string;
    markingScheme: string;
    answerFormat: string;
    revisionChecklist: string[];
  };
  contents: {
    contentType: string;
    title: string;
    body: string;
    fileUrl: string;
    bodyFormat: string;
    sortOrder: number;
    uploadedByName: string;
  }[];
  quizzes: { id: string; title: string; questions: unknown[] }[];
};

export type TopicVersionSummary = {
  id: string;
  version: number;
  label: string;
  createdByName: string;
  createdAt: string;
  contentCount: number;
  quizCount: number;
};

async function buildSnapshot(tenantId: string, topicId: string, prisma: Prisma.TransactionClient): Promise<TopicSnapshot> {
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
    include: { contents: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } },
  });
  if (!topic) throw new Error("Topic not found");
  const quizzes = await prisma.seniorsQuiz.findMany({
    where: { tenantId, topicId },
    orderBy: { createdAt: "asc" },
  });
  const hasDraft = Boolean(topic.draftUpdatedAt);
  const pick = (draft: string, published: string) => (hasDraft && draft.trim() ? draft : published);
  const pickList = (draft: string[], published: string[]) =>
    hasDraft && draft.length > 0 ? draft : published;
  const diagrams = hasDraft
    ? normalizeTopicDiagrams(topic.draftDiagrams, topic.draftDiagramUrl)
    : [];
  const finalDiagrams =
    diagrams.length > 0 ? diagrams : normalizeTopicDiagrams(topic.diagrams, topic.diagramUrl);
  return {
    schema: 1,
    topic: {
      learningObjective: pick(topic.draftLearningObjective, topic.learningObjective),
      teacherExplanation: pick(topic.draftTeacherExplanation, topic.teacherExplanation),
      keywords: pickList(topic.draftKeywords, topic.keywords),
      diagramUrl: finalDiagrams[0]?.url ?? "",
      diagrams: finalDiagrams,
      contentStatus: pick(topic.draftContentStatus, topic.contentStatus) || "missing",
      markingScheme: pick(topic.draftMarkingScheme, topic.markingScheme),
      answerFormat: pick(topic.draftAnswerFormat, topic.answerFormat),
      revisionChecklist: pickList(topic.draftRevisionChecklist, topic.revisionChecklist),
    },
    contents: topic.contents.map((c, i) => ({
      contentType: c.contentType,
      title: c.title,
      body: c.body,
      fileUrl: c.fileUrl,
      bodyFormat: c.bodyFormat,
      sortOrder: c.sortOrder || i + 1,
      uploadedByName: c.uploadedByName,
    })),
    quizzes: quizzes.map((q) => {
      const draftQuestions = Array.isArray(q.draftQuestions) ? q.draftQuestions : [];
      const useDraft = q.status === "draft" && draftQuestions.length > 0;
      return {
        id: q.id,
        title: q.status === "draft" && q.draftTitle.trim() ? q.draftTitle : q.title,
        questions: (useDraft ? draftQuestions : Array.isArray(q.questions) ? q.questions : []) as unknown[],
      };
    }),
  };
}

function summarize(row: {
  id: string;
  version: number;
  label: string;
  createdByName: string;
  createdAt: Date;
  snapshot: unknown;
}): TopicVersionSummary {
  const snap = (row.snapshot ?? {}) as Partial<TopicSnapshot>;
  return {
    id: row.id,
    version: row.version,
    label: row.label,
    createdByName: row.createdByName,
    createdAt: row.createdAt.toISOString(),
    contentCount: Array.isArray(snap.contents) ? snap.contents.length : 0,
    quizCount: Array.isArray(snap.quizzes) ? snap.quizzes.length : 0,
  };
}

export async function listTopicVersions(
  tenantId: string,
  topicId: string,
): Promise<TopicVersionSummary[]> {
  return withOptionalTable(FEATURE, TABLE, async () => {
    const rows = await getPrismaClient().seniorsTopicVersion.findMany({
      where: { tenantId, topicId },
      orderBy: { version: "desc" },
      take: KEEP_VERSIONS,
    });
    return rows.map(summarize);
  });
}

export async function createTopicVersion(
  tenantId: string,
  topicId: string,
  by: { id?: string; name: string },
  label: string,
): Promise<TopicVersionSummary> {
  return withOptionalTable(FEATURE, TABLE, () => getPrismaClient().$transaction(
    (tx) => writeTopicVersion(tx, tenantId, topicId, by, label),
    { isolationLevel: "Serializable" },
  ));
}

async function writeTopicVersion(
  prisma: Prisma.TransactionClient, tenantId: string, topicId: string, by: { id?: string; name: string }, label: string,
) {
    const snapshot = await buildSnapshot(tenantId, topicId, prisma);
    const last = await prisma.seniorsTopicVersion.findFirst({
      where: { tenantId, topicId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const row = await prisma.seniorsTopicVersion.create({
      data: {
        tenantId,
        topicId,
        version: (last?.version ?? 0) + 1,
        label: label.slice(0, 120),
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        createdById: by.id ?? null,
        createdByName: by.name,
      },
    });
    // Keep the history bounded.
    const stale = await prisma.seniorsTopicVersion.findMany({
      where: { tenantId, topicId },
      orderBy: { version: "desc" },
      skip: KEEP_VERSIONS,
      select: { id: true },
    });
    if (stale.length > 0) {
      await prisma.seniorsTopicVersion.deleteMany({ where: { tenantId, topicId, id: { in: stale.map((s) => s.id) } } });
    }
    return summarize(row);
}

/** Best-effort snapshot (e.g. after publish). Never throws. */
export async function snapshotTopicQuietly(
  tenantId: string,
  topicId: string,
  by: { id?: string; name: string },
  label: string,
) {
  await orFallbackIfMissing(TABLE, null, () => createTopicVersion(tenantId, topicId, by, label)).catch(
    (error) => console.warn("[seniors/topic-versions] snapshot failed:", error),
  );
}

export async function restoreTopicVersion(
  tenantId: string,
  topicId: string,
  versionId: string,
  by: { id?: string; name: string },
) {
  return withOptionalTable(FEATURE, TABLE, () => getPrismaClient().$transaction(async (tx) => {
    const row = await tx.seniorsTopicVersion.findFirst({ where: { id: versionId, tenantId, topicId } });
    if (!row) throw new Error("Version not found");
    const snap = row.snapshot as unknown as TopicSnapshot;
    if (!snap || snap.schema !== 1 || !snap.topic) throw new Error("This version cannot be restored");

    const topic = await tx.seniorsTopic.findFirst({
      where: { id: topicId, tenantId }, select: { id: true, academicYearId: true },
    });
    if (!topic) throw new Error("Topic not found");
    // The undo snapshot and restore must succeed or roll back together.
    await writeTopicVersion(tx, tenantId, topicId, by, "Auto-saved before restoring v" + row.version);
    const diagrams = normalizeTopicDiagrams(snap.topic.diagrams, snap.topic.diagramUrl);
    const now = new Date();

    await tx.seniorsTopic.update({
      where: { id: topic.id },
      data: {
        learningObjective: snap.topic.learningObjective ?? "",
        teacherExplanation: snap.topic.teacherExplanation ?? "",
        keywords: snap.topic.keywords ?? [],
        diagramUrl: diagrams[0]?.url ?? "",
        diagrams: diagrams as unknown as Prisma.InputJsonValue,
        contentStatus: snap.topic.contentStatus || "missing",
        markingScheme: snap.topic.markingScheme ?? "",
        answerFormat: snap.topic.answerFormat ?? "",
        revisionChecklist: snap.topic.revisionChecklist ?? [],
        draftLearningObjective: "",
        draftTeacherExplanation: "",
        draftKeywords: [],
        draftDiagramUrl: "",
        draftDiagrams: [] as unknown as Prisma.InputJsonValue,
        draftContentStatus: "",
        draftMarkingScheme: "",
        draftAnswerFormat: "",
        draftRevisionChecklist: [],
        draftUpdatedAt: null,
        publishedAt: now,
      },
    });
    await tx.seniorsTopicContent.deleteMany({ where: { tenantId, topicId: topic.id } });
    for (const [i, c] of (snap.contents ?? []).entries()) {
      await tx.seniorsTopicContent.create({
        data: {
          tenantId,
          topicId: topic.id,
          academicYearId: topic.academicYearId,
          contentType: c.contentType,
          title: c.title,
          body: c.body ?? "",
          fileUrl: c.fileUrl ?? "",
          bodyFormat: c.bodyFormat || "html",
          sortOrder: c.sortOrder || i + 1,
          uploadedById: by.id ?? null,
          uploadedByName: c.uploadedByName || by.name,
          status: "published",
          publishedAt: now,
        },
      });
    }
    for (const q of snap.quizzes ?? []) {
      const questions = (Array.isArray(q.questions) ? q.questions : []) as Prisma.InputJsonValue;
      const existing = await tx.seniorsQuiz.findFirst({
        where: { id: q.id, tenantId, topicId: topic.id },
        select: { id: true },
      });
      if (existing) {
        await tx.seniorsQuiz.update({
          where: { id: existing.id },
          data: {
            title: q.title,
            questions,
            draftTitle: "",
            draftQuestions: [] as unknown as Prisma.InputJsonValue,
            status: "published",
            draftUpdatedAt: null,
            publishedAt: now,
          },
        });
      } else {
        await tx.seniorsQuiz.create({
          data: {
            tenantId,
            topicId: topic.id,
            title: q.title,
            questions,
            status: "published",
            publishedAt: now,
          },
        });
      }
    }
    return { restoredVersion: row.version };
  }, { isolationLevel: "Serializable" }));
}
