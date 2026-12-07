/**
 * Teacher weekly doubt summary: aggregates the AI doubt questions asked by
 * students in the teacher's assigned classes over the last 7 days. Uses the
 * configured AI provider for an overview + common confusions; falls back to a
 * deterministic keyword/topic grouping when AI is offline or fails.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { completeSeniorsChat, getSeniorsLlmConfig } from "@/infrastructure/ai/seniors-llm";
import {
  parseAiDoubtInsights,
  summarizeDoubtsDeterministic,
  type AiDoubtInsights,
  type DeterministicDoubtSummary,
  type DoubtQuestion,
} from "@/shared/lib/doubt-summary";

export const DOUBT_SUMMARY_DAYS = 7;
const DOUBT_SUMMARY_CACHE_TTL_MS = 5 * 60 * 1000;
const DOUBT_SUMMARY_CACHE_MAX = 200;
const summaryCache = new Map<string, { expiresAt: number; value: TeacherDoubtSummary }>();

export type TeacherDoubtSummary = DeterministicDoubtSummary & {
  classes: { id: string; label: string }[];
  classId: string | null;
  from: string;
  to: string;
  ai: (AiDoubtInsights & { provider: string }) | null;
  aiStatus: "used" | "offline" | "failed" | "skipped";
};

export async function loadTeacherDoubtSummary(
  tenantId: string,
  teacherId: string,
  options: { classId?: string; useAi?: boolean } = {},
): Promise<TeacherDoubtSummary> {
  const requestedClassKey = options.classId?.trim() || "all";
  const useAiKey = options.useAi === false ? "0" : "1";
  const cacheKey = `${tenantId}:${teacherId}:${requestedClassKey}:${useAiKey}`;
  const now = Date.now();
  const hit = summaryCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const prisma = getPrismaClient();
  const assignments = await prisma.seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId },
    include: { class: true },
  });
  const classMap = new Map<string, { id: string; label: string; sort: number }>();
  for (const a of assignments) {
    classMap.set(a.classId, {
      id: a.classId,
      label: [a.class.name, a.class.section].filter(Boolean).join(" "),
      sort: a.class.sortOrder,
    });
  }
  const classes = [...classMap.values()]
    .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label))
    .map(({ id, label }) => ({ id, label }));
  // Only the teacher's own classes; a foreign classId is ignored.
  const classId = options.classId && classMap.has(options.classId) ? options.classId : null;
  const classIds = classId ? [classId] : classes.map((c) => c.id);

  const to = new Date();
  const from = new Date(to.getTime() - DOUBT_SUMMARY_DAYS * 24 * 3600 * 1000);

  const profiles = classIds.length
    ? await prisma.seniorsStudentProfile.findMany({
        where: { tenantId, classId: { in: classIds } },
        select: { studentId: true },
      })
    : [];
  const studentIds = profiles.map((p) => p.studentId);

  const messages = studentIds.length
    ? await prisma.seniorsAiMessage.findMany({
        where: {
          role: "user",
          createdAt: { gte: from },
          thread: { tenantId, studentId: { in: studentIds } },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          content: true,
          createdAt: true,
          thread: {
            select: {
              studentId: true,
              topic: {
                select: {
                  title: true,
                  chapter: { select: { subject: { select: { name: true } } } },
                },
              },
            },
          },
        },
      })
    : [];

  const questions: DoubtQuestion[] = messages.map((m) => ({
    studentId: m.thread.studentId,
    text: m.content,
    topicTitle: m.thread.topic?.title ?? "",
    subjectName: m.thread.topic?.chapter.subject.name ?? "",
    createdAt: m.createdAt.toISOString(),
  }));

  const base = summarizeDoubtsDeterministic(questions);
  let ai: TeacherDoubtSummary["ai"] = null;
  let aiStatus: TeacherDoubtSummary["aiStatus"] = "skipped";

  if (options.useAi !== false && questions.length > 0) {
    const config = getSeniorsLlmConfig();
    if (!config) {
      aiStatus = "offline";
    } else {
      try {
        const lines = questions
          .slice(0, 120)
          .map((q) => `- [${q.subjectName || "General"} / ${q.topicTitle || "General"}] ${q.text.replace(/\s+/g, " ").slice(0, 300)}`)
          .join("\n");
        const raw = await completeSeniorsChat([
          {
            role: "system",
            content:
              "You help a school teacher plan next week's lessons. You receive the doubts students asked an AI tutor this week. " +
              "Reply with JSON only: {\"overview\": string (2-3 sentences, plain English), \"confusions\": [{\"topicTitle\": string, \"confusion\": string, \"suggestion\": string}] (max 6, most common first)}. " +
              "Do not name individual students.",
          },
          { role: "user", content: `Doubts from the last ${DOUBT_SUMMARY_DAYS} days:\n${lines}` },
        ]);
        const parsed = parseAiDoubtInsights(raw);
        if (parsed) {
          ai = { ...parsed, provider: config.provider };
          aiStatus = "used";
        } else {
          aiStatus = "failed";
        }
      } catch {
        aiStatus = "failed";
      }
    }
  }

  const summary: TeacherDoubtSummary = {
    ...base,
    classes,
    classId,
    from: from.toISOString(),
    to: to.toISOString(),
    ai,
    aiStatus,
  };

  if (summaryCache.size >= DOUBT_SUMMARY_CACHE_MAX) {
    const oldestKey = summaryCache.keys().next().value;
    if (oldestKey) summaryCache.delete(oldestKey);
  }
  summaryCache.set(cacheKey, { expiresAt: Date.now() + DOUBT_SUMMARY_CACHE_TTL_MS, value: summary });
  return summary;
}
