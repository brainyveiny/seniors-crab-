/**
 * School-wide master content library with an approval pipeline.
 * Teachers and school admins author master topics (not tied to one class);
 * the school admin approves them; classes then use (clone) approved content
 * into their own class topic as a draft the teacher reviews and publishes.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { createTopicContent, updateTopicDraft } from "@/infrastructure/seniors/seniors-mutations";
import {
  isMasterStatus,
  masterActionError,
  normalizeMasterBlocks,
  splitMasterList,
  type MasterAction,
  type MasterActorRole,
  type MasterBlock,
  type MasterStatus,
} from "@/shared/lib/master-library";

export class MasterLibraryError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export type MasterActor = { id: string; name: string; role: MasterActorRole };

export type MasterTopicDto = {
  id: string;
  subjectName: string;
  gradeLabel: string;
  chapterName: string;
  title: string;
  learningObjective: string;
  teacherExplanation: string;
  keywords: string[];
  markingScheme: string;
  answerFormat: string;
  revisionChecklist: string[];
  blocks: MasterBlock[];
  status: MasterStatus;
  authorId: string;
  authorName: string;
  authorRole: string;
  reviewNote: string;
  reviewedByName: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  updatedAt: string;
  usageCount: number;
};

type Row = NonNullable<Awaited<ReturnType<typeof findRow>>>;

async function findRow(tenantId: string, id: string) {
  return getPrismaClient().seniorsMasterTopic.findFirst({
    where: { id, tenantId },
    include: { _count: { select: { usages: true } } },
  });
}

function toDto(row: Row): MasterTopicDto {
  return {
    id: row.id,
    subjectName: row.subjectName,
    gradeLabel: row.gradeLabel,
    chapterName: row.chapterName,
    title: row.title,
    learningObjective: row.learningObjective,
    teacherExplanation: row.teacherExplanation,
    keywords: row.keywords,
    markingScheme: row.markingScheme,
    answerFormat: row.answerFormat,
    revisionChecklist: row.revisionChecklist,
    blocks: normalizeMasterBlocks(row.blocks),
    status: isMasterStatus(row.status) ? row.status : "draft",
    authorId: row.authorId,
    authorName: row.authorName,
    authorRole: row.authorRole,
    reviewNote: row.reviewNote,
    reviewedByName: row.reviewedByName,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    usageCount: row._count.usages,
  };
}

async function requireItem(tenantId: string, id: string, action: MasterAction, actor: MasterActor) {
  const row = await findRow(tenantId, id);
  if (!row) throw new MasterLibraryError("Master topic not found", 404);
  const denied = masterActionError(
    action,
    { status: isMasterStatus(row.status) ? row.status : "draft", authorId: row.authorId },
    { id: actor.id, role: actor.role },
  );
  if (denied) throw new MasterLibraryError(denied, 403);
  return row;
}

/** Teachers: approved items + their own. School admin: everything. */
export async function listMasterTopics(
  tenantId: string,
  actor: MasterActor,
  filter: { status?: string; subjectName?: string } = {},
) {
  const prisma = getPrismaClient();
  const rows = await prisma.seniorsMasterTopic.findMany({
    where: {
      tenantId,
      ...(isMasterStatus(filter.status) ? { status: filter.status } : {}),
      ...(filter.subjectName ? { subjectName: { equals: filter.subjectName, mode: "insensitive" as const } } : {}),
      ...(actor.role === "school-admin"
        ? {}
        : { OR: [{ status: "approved" }, { authorId: actor.id }] }),
    },
    orderBy: [{ updatedAt: "desc" }],
    take: 300,
    include: { _count: { select: { usages: true } } },
  });
  return rows.map(toDto);
}

export type MasterTopicInput = {
  subjectName?: string;
  gradeLabel?: string;
  chapterName?: string;
  title?: string;
  learningObjective?: string;
  teacherExplanation?: string;
  keywords?: unknown;
  markingScheme?: string;
  answerFormat?: string;
  revisionChecklist?: unknown;
  blocks?: unknown;
};

function cleanInput(input: MasterTopicInput, partial: boolean) {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
  const data = {
    subjectName: str(input.subjectName, 120),
    gradeLabel: str(input.gradeLabel, 60),
    chapterName: str(input.chapterName, 200),
    title: str(input.title, 200),
    learningObjective: str(input.learningObjective, 20_000),
    teacherExplanation:
      typeof input.teacherExplanation === "string" ? input.teacherExplanation.slice(0, 200_000) : undefined,
    keywords: input.keywords !== undefined ? splitMasterList(input.keywords, 30) : undefined,
    markingScheme: str(input.markingScheme, 50_000),
    answerFormat: str(input.answerFormat, 50_000),
    revisionChecklist:
      input.revisionChecklist !== undefined ? splitMasterList(input.revisionChecklist, 40) : undefined,
    blocks: input.blocks !== undefined ? normalizeMasterBlocks(input.blocks) : undefined,
  };
  if (!partial || data.title !== undefined) {
    if (!data.title || data.title.length < 2) throw new MasterLibraryError("Title is required.");
  }
  if (!partial || data.subjectName !== undefined) {
    if (!data.subjectName) throw new MasterLibraryError("Subject is required.");
  }
  return data;
}

export async function createMasterTopic(tenantId: string, actor: MasterActor, input: MasterTopicInput) {
  const data = cleanInput(input, false);
  const row = await getPrismaClient().seniorsMasterTopic.create({
    data: {
      tenantId,
      subjectName: data.subjectName!,
      gradeLabel: data.gradeLabel ?? "",
      chapterName: data.chapterName ?? "",
      title: data.title!,
      learningObjective: data.learningObjective ?? "",
      teacherExplanation: data.teacherExplanation ?? "",
      keywords: data.keywords ?? [],
      markingScheme: data.markingScheme ?? "",
      answerFormat: data.answerFormat ?? "",
      revisionChecklist: data.revisionChecklist ?? [],
      blocks: data.blocks ?? [],
      status: "draft",
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
    },
    include: { _count: { select: { usages: true } } },
  });
  return toDto(row);
}

export async function updateMasterTopic(
  tenantId: string,
  actor: MasterActor,
  id: string,
  input: MasterTopicInput,
) {
  const row = await requireItem(tenantId, id, "edit", actor);
  const data = cleanInput(input, true);
  // A teacher editing a rejected item turns it back into a draft.
  const status = row.status === "rejected" && actor.role !== "school-admin" ? "draft" : row.status;
  const updated = await getPrismaClient().seniorsMasterTopic.update({
    where: { id: row.id },
    data: {
      ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
      status,
    },
    include: { _count: { select: { usages: true } } },
  });
  return toDto(updated);
}

export async function transitionMasterTopic(
  tenantId: string,
  actor: MasterActor,
  id: string,
  action: "submit" | "approve" | "reject",
  note = "",
) {
  const row = await requireItem(tenantId, id, action, actor);
  const now = new Date();
  if (action === "reject" && !note.trim()) {
    throw new MasterLibraryError("Add a short note so the author knows what to change.");
  }
  const data =
    action === "submit"
      ? { status: "submitted", submittedAt: now, reviewNote: "" }
      : {
          status: action === "approve" ? "approved" : "rejected",
          reviewedAt: now,
          reviewedById: actor.id,
          reviewedByName: actor.name,
          reviewNote: note.trim().slice(0, 2000),
          ...(row.submittedAt ? {} : { submittedAt: now }),
        };
  const updated = await getPrismaClient().seniorsMasterTopic.update({
    where: { id: row.id },
    data,
    include: { _count: { select: { usages: true } } },
  });
  return toDto(updated);
}

export async function deleteMasterTopic(tenantId: string, actor: MasterActor, id: string) {
  const row = await requireItem(tenantId, id, "delete", actor);
  await getPrismaClient().seniorsMasterTopic.delete({ where: { id: row.id } });
  return { ok: true };
}

function blockFromContentType(contentType: string): MasterBlock["contentType"] {
  const b = normalizeMasterBlocks([{ contentType, title: "x" }])[0];
  return b?.contentType ?? "notes";
}

/** Create a master draft from a class topic's current content (draft if any, else published). */
export async function createMasterFromTopic(tenantId: string, actor: MasterActor, topicId: string) {
  const prisma = getPrismaClient();
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
    include: {
      chapter: { include: { subject: { include: { class: true } } } },
      contents: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!topic) throw new MasterLibraryError("Topic not found", 404);
  const hasDraft = Boolean(topic.draftUpdatedAt);
  const pick = <T,>(d: T, p: T) => (hasDraft ? d : p);
  const row = await prisma.seniorsMasterTopic.create({
    data: {
      tenantId,
      subjectName: topic.chapter.subject.name,
      gradeLabel: topic.chapter.subject.class.name,
      chapterName: topic.chapter.name,
      title: topic.title,
      learningObjective: pick(topic.draftLearningObjective, topic.learningObjective),
      teacherExplanation: pick(topic.draftTeacherExplanation, topic.teacherExplanation),
      keywords: pick(topic.draftKeywords, topic.keywords),
      markingScheme: pick(topic.draftMarkingScheme, topic.markingScheme),
      answerFormat: pick(topic.draftAnswerFormat, topic.answerFormat),
      revisionChecklist: pick(topic.draftRevisionChecklist, topic.revisionChecklist),
      blocks: normalizeMasterBlocks(
        topic.contents
          .filter((c) => c.body.trim())
          .map((c) => ({ contentType: blockFromContentType(c.contentType), title: c.title, body: c.body })),
      ),
      status: "draft",
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
      sourceTopicId: topic.id,
    },
    include: { _count: { select: { usages: true } } },
  });
  return toDto(row);
}

/**
 * Use approved master content in a class topic: copies it into the topic's
 * draft (the teacher reviews and publishes as usual) and adds the master's
 * blocks as draft content. Permission to edit the topic is checked by the caller.
 */
export async function applyMasterToTopic(
  tenantId: string,
  actor: MasterActor,
  masterId: string,
  topicId: string,
) {
  const master = await requireItem(tenantId, masterId, "apply", actor);
  return getPrismaClient().$transaction(async (tx) => {
    const topic = await tx.seniorsTopic.findFirst({ where: { id: topicId, tenantId }, select: { id: true } });
    if (!topic) throw new MasterLibraryError("Topic not found", 404);

    await updateTopicDraft(tenantId, {
      topicId,
      learningObjective: master.learningObjective,
      teacherExplanation: master.teacherExplanation,
      keywords: master.keywords,
      markingScheme: master.markingScheme,
      answerFormat: master.answerFormat,
      revisionChecklist: master.revisionChecklist,
    }, tx);
    const blocks = normalizeMasterBlocks(master.blocks);
    for (const block of blocks) {
      await createTopicContent(tenantId, {
        topicId,
        contentType: block.contentType,
        title: block.title || master.title,
        body: block.body,
        status: "draft",
        uploadedById: actor.id,
        uploadedByName: actor.name,
      }, tx);
    }
    await tx.seniorsMasterTopicUsage.upsert({
      where: { topicId },
      create: {
        tenantId,
        masterTopicId: master.id,
        topicId,
        appliedById: actor.id,
        appliedByName: actor.name,
      },
      update: { masterTopicId: master.id, appliedById: actor.id, appliedByName: actor.name, appliedAt: new Date() },
    });
    return { ok: true, blocksAdded: blocks.length };
  });
}

/** Badge info for Topic Studio: is this class topic based on master content? */
export async function loadTopicMasterUsage(tenantId: string, topicId: string) {
  const usage = await getPrismaClient().seniorsMasterTopicUsage.findFirst({
    where: { tenantId, topicId },
    include: { masterTopic: { select: { id: true, title: true, status: true, updatedAt: true } } },
  });
  if (!usage) return null;
  return {
    masterTopicId: usage.masterTopic.id,
    title: usage.masterTopic.title,
    status: usage.masterTopic.status,
    appliedAt: usage.appliedAt.toISOString(),
    appliedByName: usage.appliedByName,
    masterUpdatedAt: usage.masterTopic.updatedAt.toISOString(),
  };
}
