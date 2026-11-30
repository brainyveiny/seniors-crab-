/**
 * Topic Studio AI co-authoring assistant. Drafts practice questions, model
 * answers and likely exam traps from THIS topic's own notes (draft or
 * published), using the same AI provider config as the doubt solver
 * (SENIORS_AI_PROVIDER / GEMINI_API_KEY / OPENAI_API_KEY / Ollama).
 * Nothing is saved here: the teacher reviews suggestions and inserts them.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  completeSeniorsChat,
  getSeniorsLlmConfig,
} from "@/infrastructure/ai/seniors-llm";
import { buildTopicRagSections } from "@/shared/lib/seniors-rag";
import {
  parseCoauthorSuggestions,
  type CoauthorMode,
  type CoauthorSuggestion,
} from "@/shared/lib/topic-coauthor";

export type CoauthorResult =
  | { status: "ok"; suggestions: CoauthorSuggestion[]; provider: string }
  | { status: "offline"; reason: string }
  | { status: "no-notes"; reason: string };

const MAX_NOTES_CHARS = 12000;

const MODE_INSTRUCTIONS: Record<CoauthorMode, string> = {
  practice:
    "Draft {count} practice questions that progress from easy to exam-level. Each item: title = the question (one or two sentences), body = a short step-by-step worked solution aligned with the notes.",
  "model-answers":
    "Write model answers in the school's marking-scheme style. If questions are provided, answer those; otherwise pick the {count} most likely exam questions from the notes. Each item: title = the question, body = the model answer with the key points a marker looks for (use '- ' bullets for marking points).",
  "exam-traps":
    "List {count} likely exam traps and common student misconceptions for this topic. Each item: title = the trap in a few words, body = what students get wrong, why, and how to avoid it.",
};

export async function draftTopicSuggestions(
  tenantId: string,
  topicId: string,
  mode: CoauthorMode,
  options: { count?: number; questions?: string } = {},
): Promise<CoauthorResult> {
  const config = getSeniorsLlmConfig();
  if (!config) {
    return {
      status: "offline",
      reason:
        "AI is offline: no AI provider is configured. Set SENIORS_AI_PROVIDER and its key in .env.",
    };
  }

  const prisma = getPrismaClient();
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
    include: {
      chapter: { include: { subject: { include: { class: true } } } },
      contents: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!topic) throw new Error("Topic not found");
  const hasDraft = Boolean(topic.draftUpdatedAt);
  const pick = (d: string, p: string) => (hasDraft && d.trim() ? d : p);
  const sections = buildTopicRagSections({
    title: topic.title,
    learningObjective: pick(topic.draftLearningObjective, topic.learningObjective),
    teacherExplanation: pick(topic.draftTeacherExplanation, topic.teacherExplanation),
    keywords: hasDraft && topic.draftKeywords.length ? topic.draftKeywords : topic.keywords,
    markingScheme: pick(topic.draftMarkingScheme, topic.markingScheme),
    answerFormat: pick(topic.draftAnswerFormat, topic.answerFormat),
    revisionChecklist:
      hasDraft && topic.draftRevisionChecklist.length
        ? topic.draftRevisionChecklist
        : topic.revisionChecklist,
    contents: topic.contents.map((c) => ({
      contentType: c.contentType,
      title: c.title,
      body: c.body,
    })),
  });
  const notes = sections
    .map((s) => `## ${s.label}\n${s.text}`)
    .join("\n\n")
    .slice(0, MAX_NOTES_CHARS);
  if (notes.trim().length < 40) {
    return {
      status: "no-notes",
      reason: "Add an overview or some notes first. The assistant only drafts from this topic's own notes.",
    };
  }

  const count = Math.max(1, Math.min(8, Math.round(options.count ?? 5)));
  const settings = await prisma.seniorsSchoolSettings.findUnique({
    where: { tenantId },
    select: { markingScheme: true, answerFormat: true },
  });
  const instruction = MODE_INSTRUCTIONS[mode].replace("{count}", String(count));
  const klass = topic.chapter.subject.class;
  const system = [
    "You are a co-authoring assistant for a school teacher using Seniors Topic Studio.",
    "Use ONLY the school notes provided. Do not add facts that are not supported by the notes.",
    `Audience: ${[klass.name, klass.section].filter(Boolean).join(" ")} students (${klass.board}).`,
    settings?.markingScheme ? `School marking scheme: ${settings.markingScheme.slice(0, 800)}` : "",
    settings?.answerFormat ? `School answer format: ${settings.answerFormat.slice(0, 800)}` : "",
    'Reply with ONLY a JSON array, no prose: [{"title": "...", "body": "..."}]. Plain text inside strings (no HTML, no markdown headings).',
  ]
    .filter(Boolean)
    .join("\n");
  const user = [
    `Topic: ${topic.number} ${topic.title} (${topic.chapter.subject.name}, chapter ${topic.chapter.number}: ${topic.chapter.name})`,
    instruction,
    mode === "model-answers" && options.questions?.trim()
      ? `Questions to answer:\n${options.questions.trim().slice(0, 3000)}`
      : "",
    `School notes:\n${notes}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const reply = await completeSeniorsChat([
      { role: "system", content: system },
      { role: "user", content: user },
    ]);
    const suggestions = parseCoauthorSuggestions(reply, count);
    if (suggestions.length === 0) {
      return { status: "offline", reason: "The AI reply could not be read. Please try again." };
    }
    return { status: "ok", suggestions, provider: config.provider };
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI request failed";
    return { status: "offline", reason: `AI is offline right now (${message.slice(0, 160)}).` };
  }
}
