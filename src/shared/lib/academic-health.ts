/**
 * Pure helpers for the school-admin Academic Health dashboard. Kept free of
 * Prisma so they can be unit-tested (scripts/test-seniors-logic.mjs).
 */

export const READINESS_WEIGHTS = { completion: 0.6, quiz: 0.4 } as const;

/** Percent (0-100) rounded; 0 when the denominator is 0. */
export function pct(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return Math.round((Math.max(0, part) / whole) * 100);
}

/**
 * Exam readiness (0-100) for a class + subject:
 *   60% x share of (student, topic) pairs completed
 * + 40% x average quiz score on that subject's topics.
 * With no quiz attempts, readiness falls back to completion only.
 */
export function examReadinessScore(completionPct: number, quizAvgPct: number | null): number {
  const c = Math.max(0, Math.min(100, completionPct));
  if (quizAvgPct == null) return Math.round(c);
  const q = Math.max(0, Math.min(100, quizAvgPct));
  return Math.round(c * READINESS_WEIGHTS.completion + q * READINESS_WEIGHTS.quiz);
}

export function readinessBand(score: number): "ready" | "building" | "at-risk" {
  if (score >= 70) return "ready";
  if (score >= 40) return "building";
  return "at-risk";
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Doubt turnaround: for each student question, seconds until the next
 * assistant reply in the same thread. Questions with no reply are "unanswered".
 */
export function doubtTurnaround(
  messages: { threadId: string; role: string; createdAt: Date | string }[],
): { answeredSeconds: number[]; unanswered: number; questions: number } {
  const byThread = new Map<string, { role: string; at: number }[]>();
  for (const m of messages) {
    const list = byThread.get(m.threadId) ?? [];
    list.push({ role: m.role, at: new Date(m.createdAt).getTime() });
    byThread.set(m.threadId, list);
  }
  const answeredSeconds: number[] = [];
  let unanswered = 0;
  let questions = 0;
  for (const list of byThread.values()) {
    list.sort((a, b) => a.at - b.at);
    let replyAt: number | undefined;
    const times: number[] = [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const message = list[i]!;
      if (message.role === "assistant") replyAt = message.at;
      if (message.role !== "user") continue;
      questions += 1;
      if (replyAt !== undefined) times.push(Math.max(0, (replyAt - message.at) / 1000));
      else unanswered += 1;
    }
    for (let i = times.length - 1; i >= 0; i -= 1) answeredSeconds.push(times[i]!);
  }
  return { answeredSeconds, unanswered, questions };
}

export function formatDuration(seconds: number | null): string {
  if (seconds == null) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}
