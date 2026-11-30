/**
 * Pure helpers for the AI doubt solver's semantic retrieval (RAG):
 * turning a topic's published notes into labelled chunks, cosine similarity,
 * and ranking chunks into topics. No imports, so Node scripts can load it
 * directly (Node 22.6+/24 strips the TypeScript types).
 */

export type RagSection = { label: string; text: string };
export type RagChunk = { index: number; label: string; text: string };

export type RagTopicInput = {
  title: string;
  learningObjective?: string | null;
  teacherExplanation?: string | null;
  keywords?: string[] | null;
  markingScheme?: string | null;
  answerFormat?: string | null;
  revisionChecklist?: string[] | null;
  contents?: { contentType: string; title: string; body: string }[] | null;
};

export function ragStripHtml(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

/** Published, student-visible material of one topic as labelled sections. */
export function buildTopicRagSections(topic: RagTopicInput): RagSection[] {
  const sections: RagSection[] = [];
  const push = (label: string, raw: string | null | undefined) => {
    const text = ragStripHtml(raw ?? "");
    if (text) sections.push({ label, text });
  };
  push("Learning objective", topic.learningObjective);
  push("Teacher explanation", topic.teacherExplanation);
  const keywords = (topic.keywords ?? []).map((k) => k.trim()).filter(Boolean);
  if (keywords.length) sections.push({ label: "Keywords", text: keywords.join(", ") });
  push("Marking scheme", topic.markingScheme);
  push("Answer format", topic.answerFormat);
  const checklist = (topic.revisionChecklist ?? []).map((i) => i.trim()).filter(Boolean);
  if (checklist.length) sections.push({ label: "Revision checklist", text: `- ${checklist.join("\n- ")}` });
  for (const content of topic.contents ?? []) {
    const label = content.title.trim() || content.contentType.replace(/_/g, " ");
    push(label, content.body);
  }
  return sections;
}

function splitLong(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const sentences = text.split(/(?<=[.!?।])\s+|\n+/).filter((s) => s.trim());
  const out: string[] = [];
  let buf = "";
  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (buf) out.push(buf.trim());
      buf = "";
      for (let i = 0; i < sentence.length; i += maxChars) out.push(sentence.slice(i, i + maxChars));
      continue;
    }
    if ((buf + " " + sentence).length > maxChars && buf) {
      out.push(buf.trim());
      buf = sentence;
    } else {
      buf = buf ? `${buf} ${sentence}` : sentence;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/**
 * Split sections into chunks of at most `maxChars`, prefixing each chunk with
 * its topic + section label so the embedding carries that context.
 */
export function chunkTopicSections(
  topicTitle: string,
  sections: RagSection[],
  options: { maxChars?: number; maxChunks?: number } = {},
): RagChunk[] {
  const maxChars = options.maxChars ?? 1200;
  const maxChunks = options.maxChunks ?? 60;
  const chunks: RagChunk[] = [];
  for (const section of sections) {
    for (const piece of splitLong(section.text, maxChars)) {
      if (chunks.length >= maxChunks) return chunks;
      chunks.push({
        index: chunks.length,
        label: section.label,
        text: `${topicTitle} — ${section.label}:\n${piece}`,
      });
    }
  }
  return chunks;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]) {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export type RagRow = { topicId: string; sourceLabel: string; text: string; embedding: number[] };
export type RagTopicHit = {
  topicId: string;
  score: number;
  matches: { label: string; text: string; score: number }[];
};

/** Score every chunk, then group by topic (topic score = best chunk). */
export function rankTopicsByChunks(
  queryEmbedding: number[],
  rows: RagRow[],
  options: { matchesPerTopic?: number } = {},
): RagTopicHit[] {
  const perTopic = options.matchesPerTopic ?? 3;
  const byTopic = new Map<string, RagTopicHit>();
  for (const row of rows) {
    const score = cosineSimilarity(queryEmbedding, row.embedding);
    const hit = byTopic.get(row.topicId) ?? { topicId: row.topicId, score: -1, matches: [] };
    hit.matches.push({ label: row.sourceLabel, text: row.text, score });
    if (score > hit.score) hit.score = score;
    byTopic.set(row.topicId, hit);
  }
  return [...byTopic.values()]
    .map((hit) => ({
      ...hit,
      matches: hit.matches.sort((a, b) => b.score - a.score).slice(0, perTopic),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Keep topics that clear an absolute similarity floor and are close to the
 * best match, so unrelated doubts still get an honest "not in your notes".
 */
export function selectRelevantTopics(
  ranked: RagTopicHit[],
  options: { minSimilarity: number; relativeCutoff?: number; limit?: number },
): RagTopicHit[] {
  const top = ranked[0]?.score ?? 0;
  if (top < options.minSimilarity) return [];
  const floor = Math.max(options.minSimilarity, top * (options.relativeCutoff ?? 0.85));
  return ranked.filter((hit) => hit.score >= floor).slice(0, options.limit ?? 3);
}

/** Model-specific default floors; override with SENIORS_RAG_MIN_SIMILARITY. */
export function defaultMinSimilarity(provider: string) {
  if (provider === "gemini") return 0.55;
  if (provider === "ollama") return 0.45;
  return 0.3;
}

/** Stable short hash (FNV-1a 32-bit) used to skip re-embedding unchanged topics. */
export function ragHash(value: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
