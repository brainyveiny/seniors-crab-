import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getActiveAcademicYearId } from "@/infrastructure/seniors/seniors-repository";
import {
  completeSeniorsChat,
  isSeniorsLlmConfigured,
  type LlmChatMessage,
} from "@/infrastructure/ai/seniors-llm";
import { semanticTopicSearch } from "@/infrastructure/seniors/seniors-topic-embeddings";
import { detectWellbeingOrCrisisMessage } from "@/shared/lib/wellbeing-safety";

const MAX_CONTEXT_CHARS = 14000;
const MAX_QUESTION_CHARS = 2000;
const HISTORY_LIMIT = 8;

export type SeniorsAiSource = {
  topicTitle: string;
  label: string;
  /** Topic slug, so the UI can link the citation to the topic page. */
  topicSlug?: string;
};

/** How the school materials for an answer were found. */
export type SeniorsAiRetrieval = "topic" | "semantic" | "keyword" | "none";

export type SeniorsAiChatTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: SeniorsAiSource[];
  createdAt: string;
};

export type SeniorsAiThreadSummary = {
  id: string;
  title: string;
  topicId: string | null;
  topicTitle: string | null;
  updatedAt: string;
};

export type AskSeniorsDoubtInput = {
  tenantId: string;
  studentId: string;
  question: string;
  topicId?: string;
  topicSlug?: string;
  threadId?: string;
};

function stripHtml(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(value: string, max: number) {
  if (value.length <= max) return value;
  return `${value.slice(0, max).trim()}…`;
}

function tokenize(query: string) {
  return query
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length > 2);
}

type LoadedTopicContext = {
  topicId: string;
  topicTitle: string;
  subjectName: string;
  chapterName: string;
  className: string;
  schoolName: string;
  text: string;
  sources: SeniorsAiSource[];
  hasNotes: boolean;
};

async function loadStudentClassId(tenantId: string, studentId: string) {
  const prisma = getPrismaClient();
  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });
  return profile?.classId ?? null;
}

async function loadSchoolName(tenantId: string) {
  const prisma = getPrismaClient();
  const [settings, tenant] = await Promise.all([
    prisma.seniorsSchoolSettings.findUnique({
      where: { tenantId },
      select: { schoolName: true, markingScheme: true, answerFormat: true },
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { platformName: true },
    }),
  ]);
  return {
    schoolName: settings?.schoolName?.trim() || tenant?.platformName || "your school",
    schoolMarkingScheme: settings?.markingScheme?.trim() || "",
    schoolAnswerFormat: settings?.answerFormat?.trim() || "",
  };
}

function buildTopicText(input: {
  slug?: string;
  schoolName: string;
  className: string;
  subjectName: string;
  chapterName: string;
  title: string;
  learningObjective: string;
  teacherExplanation: string;
  keywords: string[];
  markingScheme: string;
  answerFormat: string;
  revisionChecklist: string[];
  schoolMarkingScheme: string;
  schoolAnswerFormat: string;
  contents: { contentType: string; title: string; body: string }[];
}): { text: string; sources: SeniorsAiSource[]; hasNotes: boolean } {
  const sources: SeniorsAiSource[] = [];
  const parts: string[] = [];

  parts.push(`School: ${input.schoolName}`);
  parts.push(`Class: ${input.className}`);
  parts.push(`Subject: ${input.subjectName}`);
  parts.push(`Chapter: ${input.chapterName}`);
  parts.push(`Topic: ${input.title}`);

  if (input.learningObjective.trim()) {
    parts.push(`Learning objective:\n${stripHtml(input.learningObjective)}`);
  }
  if (input.teacherExplanation.trim()) {
    parts.push(`Teacher explanation (how this school teaches it):\n${stripHtml(input.teacherExplanation)}`);
    sources.push({ topicTitle: input.title, label: "Teacher explanation" });
  }
  if (input.keywords.length) {
    parts.push(`Keywords: ${input.keywords.join(", ")}`);
  }

  const marking = input.markingScheme.trim() || input.schoolMarkingScheme;
  const answerFormat = input.answerFormat.trim() || input.schoolAnswerFormat;
  if (marking) {
    parts.push(`Marking scheme:\n${stripHtml(marking)}`);
    sources.push({ topicTitle: input.title, label: "Marking scheme" });
  }
  if (answerFormat) {
    parts.push(`Answer format:\n${stripHtml(answerFormat)}`);
    sources.push({ topicTitle: input.title, label: "Answer format" });
  }
  if (input.revisionChecklist.length) {
    parts.push(`Revision checklist:\n- ${input.revisionChecklist.map((item) => stripHtml(item)).join("\n- ")}`);
    sources.push({ topicTitle: input.title, label: "Revision checklist" });
  }

  let hasNotes = Boolean(input.teacherExplanation.trim());
  for (const content of input.contents) {
    const body = stripHtml(content.body);
    if (!body) continue;
    hasNotes = true;
    const label = content.title.trim() || content.contentType.replace(/_/g, " ");
    parts.push(`Teacher ${content.contentType.replace(/_/g, " ")} -${label}:\n${body}`);
    sources.push({ topicTitle: input.title, label });
  }

  const withSlug = input.slug ? sources.map((s) => ({ ...s, topicSlug: input.slug })) : sources;
  return { text: parts.join("\n\n"), sources: withSlug, hasNotes };
}

async function loadTopicContextForStudent(input: {
  tenantId: string;
  studentId: string;
  topicId?: string;
  topicSlug?: string;
}): Promise<LoadedTopicContext | null> {
  const classId = await loadStudentClassId(input.tenantId, input.studentId);
  if (!classId) return null;
  return loadTopicContextForClass({ ...input, classId });
}

/** Topic materials exactly as a student of `classId` would get them (published content only). */
async function loadTopicContextForClass(input: {
  tenantId: string;
  classId: string;
  topicId?: string;
  topicSlug?: string;
}): Promise<LoadedTopicContext | null> {
  const prisma = getPrismaClient();
  const academicYearId = await getActiveAcademicYearId(input.tenantId);
  if (!academicYearId) return null;
  const classId = input.classId;
  const school = await loadSchoolName(input.tenantId);

  const topic = await prisma.seniorsTopic.findFirst({
    where: {
      tenantId: input.tenantId,
      academicYearId,
      ...(input.topicId ? { id: input.topicId } : {}),
      ...(input.topicSlug ? { slug: input.topicSlug } : {}),
    },
    include: {
      chapter: { include: { subject: { include: { class: true } } } },
      contents: {
        where: { status: "published" },
        orderBy: { sortOrder: "asc" },
        select: { contentType: true, title: true, body: true },
      },
    },
  });
  if (!topic) return null;
  if (topic.chapter.subject.classId !== classId) return null;

  const built = buildTopicText({
    slug: topic.slug,
    schoolName: school.schoolName,
    className: topic.chapter.subject.class.name,
    subjectName: topic.chapter.subject.name,
    chapterName: topic.chapter.name,
    title: topic.title,
    learningObjective: topic.learningObjective,
    teacherExplanation: topic.teacherExplanation,
    keywords: topic.keywords,
    markingScheme: topic.markingScheme,
    answerFormat: topic.answerFormat,
    revisionChecklist: topic.revisionChecklist,
    schoolMarkingScheme: school.schoolMarkingScheme,
    schoolAnswerFormat: school.schoolAnswerFormat,
    contents: topic.contents,
  });

  return {
    topicId: topic.id,
    topicTitle: topic.title,
    subjectName: topic.chapter.subject.name,
    chapterName: topic.chapter.name,
    className: topic.chapter.subject.class.name,
    schoolName: school.schoolName,
    text: built.text,
    sources: built.sources,
    hasNotes: built.hasNotes,
  };
}

async function searchClassTopicContexts(input: {
  tenantId: string;
  studentId: string;
  question: string;
  limit?: number;
}): Promise<{ contexts: LoadedTopicContext[]; retrieval: SeniorsAiRetrieval }> {
  const classId = await loadStudentClassId(input.tenantId, input.studentId);
  if (!classId) return { contexts: [], retrieval: "none" };
  return searchTopicContextsForClass({ ...input, classId });
}

/** Class-wide retrieval (semantic first, keyword fallback) for one class. */
async function searchTopicContextsForClass(input: {
  tenantId: string;
  classId: string;
  question: string;
  limit?: number;
}): Promise<{ contexts: LoadedTopicContext[]; retrieval: SeniorsAiRetrieval }> {
  const prisma = getPrismaClient();
  const academicYearId = await getActiveAcademicYearId(input.tenantId);
  if (!academicYearId) return { contexts: [], retrieval: "none" };
  const classId = input.classId;
  const school = await loadSchoolName(input.tenantId);
  const tokens = tokenize(input.question);

  const topics = await prisma.seniorsTopic.findMany({
    where: {
      tenantId: input.tenantId,
      academicYearId,
      chapter: { subject: { classId } },
    },
    include: {
      chapter: { include: { subject: { include: { class: true } } } },
      contents: {
        where: { status: "published" },
        orderBy: { sortOrder: "asc" },
        select: { contentType: true, title: true, body: true },
      },
    },
  });

  const ranked = topics
    .map((topic) => {
      const built = buildTopicText({
        slug: topic.slug,
        schoolName: school.schoolName,
        className: topic.chapter.subject.class.name,
        subjectName: topic.chapter.subject.name,
        chapterName: topic.chapter.name,
        title: topic.title,
        learningObjective: topic.learningObjective,
        teacherExplanation: topic.teacherExplanation,
        keywords: topic.keywords,
        markingScheme: topic.markingScheme,
        answerFormat: topic.answerFormat,
        revisionChecklist: topic.revisionChecklist,
        schoolMarkingScheme: school.schoolMarkingScheme,
        schoolAnswerFormat: school.schoolAnswerFormat,
        contents: topic.contents,
      });
      if (!built.hasNotes) return null;
      const hay = built.text.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (topic.title.toLowerCase().includes(token)) score += 6;
        if (topic.keywords.some((k) => k.toLowerCase().includes(token))) score += 4;
        if (hay.includes(token)) score += 2;
      }
      return {
        score,
        context: {
          topicId: topic.id,
          topicTitle: topic.title,
          subjectName: topic.chapter.subject.name,
          chapterName: topic.chapter.name,
          className: topic.chapter.subject.class.name,
          schoolName: school.schoolName,
          text: built.text,
          sources: built.sources,
          hasNotes: built.hasNotes,
        } satisfies LoadedTopicContext,
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => b.score - a.score);

  const limit = input.limit ?? 3;
  const keywordHits = ranked.filter((row) => row.score > 0);

  // Semantic retrieval (RAG) first; keyword ranking fills gaps and is the
  // fallback when embeddings are unavailable (no key, not migrated, not indexed).
  const semantic = await semanticTopicSearch({
    tenantId: input.tenantId,
    topicIds: ranked.map((row) => row.context.topicId),
    question: input.question,
    limit,
  });
  if (semantic.status === "ok" && semantic.hits.length > 0) {
    const byId = new Map(ranked.map((row) => [row.context.topicId, row.context]));
    const contexts: LoadedTopicContext[] = [];
    for (const hit of semantic.hits) {
      const base = byId.get(hit.topicId);
      if (!base) continue;
      const passages = hit.matches
        .map((m) => `[${m.label}] ${m.text}`)
        .join("\n\n");
      const matchedLabels = new Set(hit.matches.map((m) => m.label));
      contexts.push({
        ...base,
        text: `Most relevant passages for this doubt:\n${passages}\n\nFull topic materials:\n${base.text}`,
        // Cite the passages that matched first.
        sources: [
          ...base.sources.filter((s) => matchedLabels.has(s.label)),
          ...base.sources.filter((s) => !matchedLabels.has(s.label)),
        ],
      });
    }
    for (const row of keywordHits) {
      if (contexts.length >= limit) break;
      if (!contexts.some((c) => c.topicId === row.context.topicId)) contexts.push(row.context);
    }
    return { contexts: contexts.slice(0, limit), retrieval: "semantic" };
  }
  if (semantic.status === "ok" && keywordHits.length === 0) {
    // Index exists and nothing is close enough: honestly "not in your notes".
    return { contexts: [], retrieval: "semantic" };
  }
  return {
    contexts: keywordHits.slice(0, limit).map((row) => row.context),
    retrieval: keywordHits.length > 0 ? "keyword" : "none",
  };
}

function systemPrompt(schoolName: string, scopedTopic?: string) {
  return [
    `You are Ask a Doubt for ${schoolName} -a school-grounded academic tutor on Seniors.`,
    "CRITICAL: Use ONLY the teacher materials below (Topic Studio explanation, notes, keywords, marking scheme, answer format, revision checklist).",
    "NEVER use the internet, NCERT, YouTube, Wikipedia, general textbooks, or your own outside knowledge. If the materials do not contain the answer, you must say so -do not fill gaps from anywhere else.",
    "Exam scoring: mirror the teacher's wording, definitions, steps, examples, and answer format exactly as written in the materials. If the school method differs from a generic method, always follow the school.",
    "Language: write in English only. Use the same terminology and phrasing as the teacher materials.",
    "Pedagogy: be a tutor, not an answer dump. Teach the school method, then let the student try. For full homework dumps, explain one worked pattern from the notes -do not complete the entire assignment.",
    "Structure every answer with these exact headings on their own line. Do not use --- or *** dividers.",
    "## In brief",
    "## As your school teaches it",
    "## How to write it   (omit if marking scheme / answer format is not in the notes)",
    "## Check",
    "If the question, sub-topic, or question type is NOT covered in the materials, respond under ## In brief with a clear line such as: \"This topic is not covered in your school's published notes.\" Name the closest topic from the materials if helpful, then under ## What to do next direct them to Notes, Revision, or their teacher. Do not guess or invent content.",
    "Tone: calm, precise, exam-serious -like a good school teacher. No emojis, no slang, no filler.",
    "Student-friendly markdown only: short paragraphs, '- ' bullets (not *), '1. ' numbered steps, **bold** for key terms.",
    "Formulas: simple molecules as CO₂, H₂O, O₂, C₆H₁₂O₆. One equation per $$...$$ block using KaTeX, e.g. $$6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2$$. Inline math as $CO_2$. Do not wrap every symbol in \\text{}. Do not dump raw LaTeX outside $...$.",
    "Keep each section short enough to read on a phone.",
    "When the materials cover more than one topic, name the topic each point comes from (for example: \"From Photosynthesis: ...\"). Never cite a topic that is not in the materials.",
    scopedTopic
      ? `The student is on topic: ${scopedTopic}. Answer only from this topic's materials. If their doubt is outside this topic's notes, say that sub-topic is not present in these notes and point them to the right topic or their teacher.`
      : "If no published topic in the materials covers this doubt, say clearly that the topic is not present in the school's notes.",
  ]
    .filter(Boolean)
    .join(" ");
}

function noNotesAnswer(topicTitle?: string) {
  if (topicTitle) {
    return [
      `## In brief`,
      `Your teacher has not published Topic Studio notes for “${topicTitle}” yet.`,
      ``,
      `## What to do next`,
      `Open **Notes** or **Revision** after they publish, or ask them in class.`,
      ``,
      `Ask a Doubt only uses your school's published teaching materials -it will not invent a generic syllabus.`,
    ].join("\n");
  }
  return [
    `## In brief`,
    `This doubt is not covered in your school's published teacher notes yet.`,
    ``,
    `## What to do next`,
    `Open the topic in **Learn** after your teacher publishes notes, or ask them in class.`,
  ].join("\n");
}

function topicNotInNotesAnswer(question: string) {
  const clipped = clip(question, 120);
  return [
    `## In brief`,
    `The topic related to “${clipped}” is not covered in your school's published teacher notes.`,
    ``,
    `## What to do next`,
    `- Check the related subject or chapter in **Learn** -the notes may be published under a different topic name.`,
    `- If the topic is not in your notes, ask your teacher.`,
    `- Ask a Doubt does not search the internet -it answers only from your teacher's published notes.`,
  ].join("\n");
}

type AiThreadRow = {
  id: string;
  title: string;
  topicId: string | null;
  updatedAt: Date;
  topicTitle?: string | null;
};

type AiMessageRow = {
  id: string;
  role: string;
  content: string;
  sources: unknown;
  createdAt: Date;
};

function newAiId() {
  return crypto.randomUUID();
}

function parseSources(value: unknown): SeniorsAiSource[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is SeniorsAiSource =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as SeniorsAiSource).topicTitle === "string" &&
      typeof (item as SeniorsAiSource).label === "string",
  ).map((item) => ({
    topicTitle: item.topicTitle,
    label: item.label,
    ...(typeof item.topicSlug === "string" && item.topicSlug ? { topicSlug: item.topicSlug } : {}),
  }));
}

async function insertAiMessage(input: {
  threadId: string;
  role: "user" | "assistant";
  content: string;
  sources?: SeniorsAiSource[];
}, prisma: Pick<ReturnType<typeof getPrismaClient>, "$executeRawUnsafe">, createdAt: Date) {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "SeniorsAiMessage" (id, "threadId", role, content, sources, "createdAt")
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    newAiId(),
    input.threadId,
    input.role,
    input.content,
    JSON.stringify(input.sources ?? []),
    createdAt,
  );
}

async function touchAiThread(prisma: Pick<ReturnType<typeof getPrismaClient>, "$executeRaw">, threadId: string, topicId?: string | null) {
  if (topicId) {
    await prisma.$executeRaw`
      UPDATE "SeniorsAiThread"
      SET "updatedAt" = NOW(), "topicId" = ${topicId}
      WHERE id = ${threadId}
    `;
    return;
  }
  await prisma.$executeRaw`
    UPDATE "SeniorsAiThread" SET "updatedAt" = NOW() WHERE id = ${threadId}
  `;
}

export async function listSeniorsAiThreads(
  tenantId: string,
  studentId: string,
): Promise<SeniorsAiThreadSummary[]> {
  const prisma = getPrismaClient();
  const threads = await prisma.$queryRaw<AiThreadRow[]>`
    SELECT
      t.id,
      t.title,
      t."topicId",
      t."updatedAt",
      tp.title AS "topicTitle"
    FROM "SeniorsAiThread" t
    LEFT JOIN "SeniorsTopic" tp ON tp.id = t."topicId"
    WHERE t."tenantId" = ${tenantId}
      AND t."studentId" = ${studentId}
    ORDER BY t."updatedAt" DESC
    LIMIT 30
  `;
  return threads.map((thread) => ({
    id: thread.id,
    title: thread.title || "New doubt",
    topicId: thread.topicId,
    topicTitle: thread.topicTitle ?? null,
    updatedAt: new Date(thread.updatedAt).toISOString(),
  }));
}

export async function deleteSeniorsAiThread(
  tenantId: string,
  studentId: string,
  threadId: string,
): Promise<boolean> {
  const prisma = getPrismaClient();
  const result = await prisma.seniorsAiThread.deleteMany({
    where: { id: threadId, tenantId, studentId },
  });
  return result.count > 0;
}

export async function loadSeniorsAiThread(
  tenantId: string,
  studentId: string,
  input: { threadId?: string; topicId?: string },
): Promise<{ threadId: string; title: string; topicId: string | null; messages: SeniorsAiChatTurn[] } | null> {
  if (!input.threadId && !input.topicId) return null;
  const prisma = getPrismaClient();
  const threads = input.threadId
    ? await prisma.$queryRaw<AiThreadRow[]>`
        SELECT id, title, "topicId", "updatedAt"
        FROM "SeniorsAiThread"
        WHERE id = ${input.threadId}
          AND "tenantId" = ${tenantId}
          AND "studentId" = ${studentId}
        LIMIT 1
      `
    : await prisma.$queryRaw<AiThreadRow[]>`
        SELECT id, title, "topicId", "updatedAt"
        FROM "SeniorsAiThread"
        WHERE "tenantId" = ${tenantId}
          AND "studentId" = ${studentId}
          AND "topicId" = ${input.topicId!}
        ORDER BY "updatedAt" DESC
        LIMIT 1
      `;
  const thread = threads[0];
  if (!thread) return null;
  const messages = await prisma.$queryRaw<AiMessageRow[]>`
    SELECT id, role, content, sources, "createdAt"
    FROM "SeniorsAiMessage"
    WHERE "threadId" = ${thread.id}
    ORDER BY "createdAt" ASC
  `;
  return {
    threadId: thread.id,
    title: thread.title,
    topicId: thread.topicId,
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content,
      sources: parseSources(message.sources),
      createdAt: new Date(message.createdAt).toISOString(),
    })),
  };
}

/** Thrown when the doubt solver has no LLM provider configured (honest offline state). */
export class SeniorsDoubtSolverOfflineError extends Error {
  readonly statusCode = 503;
  readonly offline = true;
  constructor() {
    super(
      "The school doubt solver is offline - it is not connected to an AI service yet. Your question was not answered. Please ask your teacher, or try again once your school enables it.",
    );
    this.name = "SeniorsDoubtSolverOfflineError";
  }
}

export async function askSeniorsDoubt(input: AskSeniorsDoubtInput) {
  const askedAt = Date.now();
  const question = input.question.trim().slice(0, MAX_QUESTION_CHARS);
  if (question.length < 3) {
    throw new Error("Ask a clearer doubt -at least a few words.");
  }

  const prisma = getPrismaClient();
  const safetyMatch = detectWellbeingOrCrisisMessage(question);
  if (safetyMatch) {
    if (safetyMatch.kind === "crisis") {
      await prisma.seniorsAnalyticsEvent
        .create({
          data: {
            tenantId: input.tenantId,
            eventType: "wellbeing_crisis_support_shown",
            userId: input.studentId,
            role: "student",
            metadata: { triggered: true, source: "ai_doubts" },
          },
        })
        .catch(() => {});
    }
    return {
      threadId: input.threadId ?? "",
      answer: safetyMatch.reply,
      sources: [],
      usedTeacherNotes: false,
      configured: isSeniorsLlmConfigured(),
      retrieval: "none" as const,
      crisisSupport: safetyMatch.kind === "crisis",
      redirectToWellbeing: true,
    };
  }

  let scoped: LoadedTopicContext | null = null;
  if (input.topicId || input.topicSlug) {
    scoped = await loadTopicContextForStudent({
      tenantId: input.tenantId,
      studentId: input.studentId,
      topicId: input.topicId,
      topicSlug: input.topicSlug,
    });
    if (!scoped) {
      throw new Error("Topic not found for your class.");
    }
  }

  const search = scoped ? null : await searchClassTopicContexts(input);
  const searched = search?.contexts ?? [];
  const retrieval: SeniorsAiRetrieval = scoped ? "topic" : (search?.retrieval ?? "none");
  const contexts = scoped ? [scoped] : searched;
  const hasNotes = contexts.some((ctx) => ctx.hasNotes);
  const topicFoundInNotes = Boolean(scoped || searched.length > 0);

  // AI-01 / BUG-03: never fake an AI answer. When the school's notes cover the
  // question but no LLM provider is configured, fail honestly (503) without
  // storing a canned "assistant" reply. The UI shows an offline status instead.
  if (hasNotes && topicFoundInNotes && !isSeniorsLlmConfigured()) {
    throw new SeniorsDoubtSolverOfflineError();
  }


  const existing = await loadSeniorsAiThread(input.tenantId, input.studentId, {
    threadId: input.threadId,
    topicId: input.threadId ? undefined : scoped?.topicId,
  });

  const threadId = existing?.threadId ?? newAiId();
  const history = existing?.messages ?? [];
  const saveTurn = async (answer: string, sources: SeniorsAiSource[]) => {
    await prisma.$transaction(async (tx) => {
      if (!existing) {
        await tx.$executeRaw`
          INSERT INTO "SeniorsAiThread" (id, "tenantId", "studentId", "topicId", title, "createdAt", "updatedAt")
          VALUES (
            ${threadId},
            ${input.tenantId},
            ${input.studentId},
            ${scoped?.topicId ?? null},
            ${clip(question, 72)},
            NOW(),
            NOW()
          )
        `;
      }
      // Update and lock the thread before writing the pair. No provider call is inside this transaction.
      await touchAiThread(tx, threadId, scoped?.topicId ?? existing?.topicId ?? null);
      const last = await tx.seniorsAiMessage.findFirst({
        where: { threadId }, orderBy: { createdAt: "desc" }, select: { createdAt: true },
      });
      const createdAt = Math.max(askedAt, (last?.createdAt.getTime() ?? 0) + 1);
      await insertAiMessage({ threadId, role: "user", content: question }, tx, new Date(createdAt));
      await insertAiMessage({ threadId, role: "assistant", content: answer, sources }, tx, new Date(Math.max(Date.now(), createdAt + 1)));
    });
  };

  const fallback = !topicFoundInNotes
    ? topicNotInNotesAnswer(question)
    : noNotesAnswer(scoped?.topicTitle);
  if (!hasNotes || !topicFoundInNotes) {
    // Deterministic, clearly-worded guidance (not presented as an AI answer).
    const answer = fallback;
    const sources = contexts.flatMap((ctx) => ctx.sources).slice(0, 6);
    await saveTurn(answer, sources);
    return {
      threadId,
      answer,
      sources,
      usedTeacherNotes: hasNotes && topicFoundInNotes,
      configured: isSeniorsLlmConfigured(),
      retrieval,
    };
  }

  const contextBlock = clip(
    contexts.map((ctx) => ctx.text).join("\n\n-----\n\n"),
    MAX_CONTEXT_CHARS,
  );
  const historyMessages: LlmChatMessage[] = history.slice(-HISTORY_LIMIT).map((message) => ({
    role: message.role === "assistant" ? "assistant" : "user",
    content: message.content,
  }));

  const messages: LlmChatMessage[] = [
    { role: "system", content: `${systemPrompt(contexts[0]?.schoolName || "the school", scoped?.topicTitle)}\n\nSCHOOL MATERIALS:\n${contextBlock}` },
    ...historyMessages,
    { role: "user", content: question },
  ];

  const answer = await completeSeniorsChat(messages);
  const sources = dedupeSources(contexts.flatMap((ctx) => ctx.sources)).slice(0, 8);

  await saveTurn(answer, sources);

  return {
    threadId,
    answer,
    sources,
    usedTeacherNotes: true,
    configured: true,
    retrieval,
  };
}

function dedupeSources(sources: SeniorsAiSource[]) {
  const seen = new Set<string>();
  const out: SeniorsAiSource[] = [];
  for (const source of sources) {
    const key = `${source.topicTitle}::${source.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(source);
  }
  return out;
}

export type PreviewSeniorsDoubtInput = {
  tenantId: string;
  classId: string;
  question: string;
  topicId?: string;
  /** Earlier turns of this preview conversation (kept only in the browser). */
  history?: { role: "user" | "assistant"; content: string }[];
};

export type PreviewSeniorsDoubtResult = {
  preview: true;
  answer: string;
  sources: SeniorsAiSource[];
  retrieval: SeniorsAiRetrieval;
  /** "ai" = model answer; "fallback" = the fixed not-in-notes guidance students see. */
  answerKind: "ai" | "fallback";
  usedTeacherNotes: boolean;
  configured: boolean;
  topicTitle: string | null;
};

/**
 * Staff preview of the student doubt solver (permission matrix: Query AI Doubt
 * Solver -> PREVIEW for school admins and teachers). Runs the same retrieval,
 * prompt and honest-offline rule as askSeniorsDoubt for a chosen class/topic,
 * but writes nothing: no thread and no messages, so a preview never appears in
 * student doubt history, parent logs or the teacher doubt summary.
 */
export async function previewSeniorsDoubt(
  input: PreviewSeniorsDoubtInput,
): Promise<PreviewSeniorsDoubtResult> {
  const question = input.question.trim().slice(0, MAX_QUESTION_CHARS);
  if (question.length < 3) {
    throw new Error("Ask a clearer doubt -at least a few words.");
  }

  let scoped: LoadedTopicContext | null = null;
  if (input.topicId) {
    scoped = await loadTopicContextForClass({
      tenantId: input.tenantId,
      classId: input.classId,
      topicId: input.topicId,
    });
    if (!scoped) throw new Error("Topic not found for this class.");
  }

  const search = scoped
    ? null
    : await searchTopicContextsForClass({ tenantId: input.tenantId, classId: input.classId, question });
  const searched = search?.contexts ?? [];
  const retrieval: SeniorsAiRetrieval = scoped ? "topic" : (search?.retrieval ?? "none");
  const contexts = scoped ? [scoped] : searched;
  const hasNotes = contexts.some((ctx) => ctx.hasNotes);
  const topicFoundInNotes = Boolean(scoped || searched.length > 0);

  if (hasNotes && topicFoundInNotes && !isSeniorsLlmConfigured()) {
    throw new SeniorsDoubtSolverOfflineError();
  }

  if (!hasNotes || !topicFoundInNotes) {
    return {
      preview: true,
      answer: !topicFoundInNotes ? topicNotInNotesAnswer(question) : noNotesAnswer(scoped?.topicTitle),
      sources: contexts.flatMap((ctx) => ctx.sources).slice(0, 6),
      retrieval,
      answerKind: "fallback",
      usedTeacherNotes: false,
      configured: isSeniorsLlmConfigured(),
      topicTitle: scoped?.topicTitle ?? null,
    };
  }

  const contextBlock = clip(
    contexts.map((ctx) => ctx.text).join("\n\n-----\n\n"),
    MAX_CONTEXT_CHARS,
  );
  const historyMessages: LlmChatMessage[] = (input.history ?? [])
    .filter((m) => m && m.role !== "assistant" && typeof m.content === "string" && m.content.trim())
    .slice(-HISTORY_LIMIT)
    .map((m) => ({
      role: "user",
      content: m.content.slice(0, MAX_CONTEXT_CHARS),
    }));
  const messages: LlmChatMessage[] = [
    {
      role: "system",
      content: `${systemPrompt(contexts[0]?.schoolName || "the school", scoped?.topicTitle)}\n\nSCHOOL MATERIALS:\n${contextBlock}`,
    },
    ...historyMessages,
    { role: "user", content: question },
  ];
  const answer = await completeSeniorsChat(messages);
  return {
    preview: true,
    answer,
    sources: dedupeSources(contexts.flatMap((ctx) => ctx.sources)).slice(0, 8),
    retrieval,
    answerKind: "ai",
    usedTeacherNotes: true,
    configured: true,
    topicTitle: scoped?.topicTitle ?? null,
  };
}
