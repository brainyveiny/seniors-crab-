/**
 * Seniors Brief shared helpers (client + server + scripts; no imports).
 */

export const BRIEF_CATEGORIES = [
  "headlines",
  "city",
  "district",
  "state",
  "national",
  "international",
  "current-affairs",
  "social",
  "weather",
  "science",
  "tech",
  "things-to-know",
  "history",
  "global-affairs",
] as const;
export type BriefCategory = (typeof BRIEF_CATEGORIES)[number];

export const BRIEF_CATEGORY_LABELS: Record<BriefCategory, string> = {
  headlines: "Top Headlines",
  city: "City",
  district: "District",
  state: "State",
  national: "National",
  international: "International",
  "current-affairs": "Current Affairs",
  social: "Society & Culture",
  weather: "Weather",
  science: "Science",
  tech: "Tech",
  "things-to-know": "Things to Know",
  history: "This Day in History",
  "global-affairs": "Global Affairs",
};

export function isBriefCategory(value: unknown): value is BriefCategory {
  return typeof value === "string" && (BRIEF_CATEGORIES as readonly string[]).includes(value);
}

export type BriefStatus = "draft" | "published";

export const BRIEF_LIMITS = { title: 140, summary: 320, body: 20000 } as const;

/** ~200 words per minute, at least 1 minute. */
export function briefReadMinutes(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function briefSlug(title: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "article";
}

export type BriefBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

/**
 * Plain-text article body → blocks. Blank lines split paragraphs, "## " makes a
 * heading and lines starting with "- " make a bullet list. No HTML is rendered.
 */
export function parseBriefBody(body: string): BriefBlock[] {
  const blocks: BriefBlock[] = [];
  for (const raw of body.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const chunk = raw.trim();
    if (!chunk) continue;
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
      blocks.push({ type: "heading", text: lines[0].replace(/^#{1,3}\s+/, "") });
      continue;
    }
    if (lines.every((l) => /^[-*•]\s+/.test(l))) {
      blocks.push({ type: "list", items: lines.map((l) => l.replace(/^[-*•]\s+/, "")) });
      continue;
    }
    if (/^#{1,3}\s+/.test(lines[0])) {
      blocks.push({ type: "heading", text: lines[0].replace(/^#{1,3}\s+/, "") });
      blocks.push({ type: "paragraph", text: lines.slice(1).join(" ") });
      continue;
    }
    blocks.push({ type: "paragraph", text: lines.join(" ") });
  }
  return blocks;
}
