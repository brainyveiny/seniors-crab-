/**
 * Pure helpers for the Topic Studio AI co-authoring assistant (no imports so
 * Node test scripts can load this file directly).
 */

export const COAUTHOR_MODES = ["practice", "model-answers", "exam-traps"] as const;
export type CoauthorMode = (typeof COAUTHOR_MODES)[number];

export type CoauthorSuggestion = { title: string; body: string };

/** Content type each mode inserts as (matches the student workspace tabs). */
export const COAUTHOR_CONTENT_TYPE: Record<CoauthorMode, string> = {
  practice: "practice_question",
  "model-answers": "model_answer",
  "exam-traps": "misconception",
};

export function isCoauthorMode(value: unknown): value is CoauthorMode {
  return typeof value === "string" && (COAUTHOR_MODES as readonly string[]).includes(value);
}

/**
 * Parse the model's reply. We ask for a JSON array of {title, body}; models
 * sometimes wrap it in prose or ```json fences, so find the first array.
 */
export function parseCoauthorSuggestions(text: string, max = 8): CoauthorSuggestion[] {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: CoauthorSuggestion[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const title = String(rec.title ?? rec.question ?? "").trim();
    const body = String(rec.body ?? rec.answer ?? rec.explanation ?? "").trim();
    if (!title && !body) continue;
    out.push({ title: (title || body.slice(0, 80)).slice(0, 200), body: body.slice(0, 4000) });
    if (out.length >= max) break;
  }
  return out;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain text (with blank-line paragraphs and "- " bullets) to safe HTML. */
export function coauthorTextToHtml(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim());
      if (lines.every((l) => /^[-*•]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${escapeHtml(l.replace(/^[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
      }
      return `<p>${lines.map(escapeHtml).join("<br />")}</p>`;
    })
    .join("");
}
