/**
 * Keyword pills on the student topic page must only show meaningful subject terms
 * (audit BUG-07). Grammatical stopwords such as "of", "the" and "and" — whether typed
 * by a teacher or produced by an extractor — are dropped before rendering.
 */
const STOPWORDS = new Set(
  [
    "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "could",
    "did", "do", "does", "each", "for", "from", "had", "has", "have", "he", "her",
    "his", "how", "i", "if", "in", "into", "is", "it", "its", "may", "more", "most",
    "no", "not", "of", "on", "or", "other", "our", "she", "should", "so", "some",
    "such", "than", "that", "the", "their", "them", "then", "there", "these", "they",
    "this", "those", "to", "too", "up", "use", "used", "very", "was", "we", "were",
    "what", "when", "where", "which", "while", "who", "why", "will", "with", "would",
    "you", "your", "also", "about", "after", "all", "any", "because", "before",
    "between", "both", "during", "only", "over", "same", "through", "under", "until",
    "upon", "via", "etc",
  ],
);

export function isStopword(word: string): boolean {
  return STOPWORDS.has(word.trim().toLowerCase());
}

/** Trim, drop stopwords / punctuation-only / 1-char tokens, and de-duplicate (case-insensitive). */
export function cleanTopicKeywords(keywords: readonly string[] | null | undefined): string[] {
  if (!keywords) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of keywords) {
    const kw = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!kw) continue;
    const plain = kw.replace(/[^\p{L}\p{N}\s-]/gu, "").trim();
    if (plain.length < 2) continue;
    const words = plain.toLowerCase().split(/\s+/);
    // Drop phrases made only of stopwords ("of the", "and").
    if (words.every((w) => STOPWORDS.has(w))) continue;
    const key = plain.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(kw);
  }
  return out;
}
