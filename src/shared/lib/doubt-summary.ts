/**
 * Deterministic weekly doubt summary (used when no AI provider is configured,
 * and as the base the AI summary builds on). Pure: no imports, unit-tested in
 * scripts/test-seniors-logic.mjs.
 */
export type DoubtQuestion = {
  studentId: string;
  text: string;
  topicTitle: string;
  subjectName: string;
  createdAt: string;
};

export type DoubtTopicGroup = {
  topicTitle: string;
  subjectName: string;
  questions: number;
  students: number;
  keywords: string[];
  sampleQuestions: string[];
};

export type DoubtConfusion = {
  topicTitle: string;
  confusion: string;
  count: number;
  suggestion: string;
};

export type DeterministicDoubtSummary = {
  totalQuestions: number;
  totalStudents: number;
  topics: DoubtTopicGroup[];
  keywords: { word: string; count: number }[];
  confusions: DoubtConfusion[];
};

const STOPWORDS = new Set(
  (
    "a an the and or but if then else of to in on at by for with from into about as is are was were be been being " +
    "do does did doing have has had having i me my we our you your he she it its they them their this that these those " +
    "what which who whom whose why how when where can could should would will shall may might must not no yes so " +
    "very just also please sir maam ma'am mam explain tell give show help me understand know mean means meaning " +
    "question answer answers chapter topic lesson example examples use used using get got make made one two three " +
    "than more most some any all each every other such only own same too s t don dont doesn doesnt isn isnt am pm " +
    "there here up down out over under again further once both few many much hi hello thanks thank ok okay"
  ).split(/\s+/),
);

/** Cues that a question signals a misconception or confusion. */
const CONFUSION_PATTERNS: { re: RegExp; label: (m: RegExpMatchArray) => string }[] = [
  {
    re: /difference between ([\w\s-]{2,40}?) and ([\w\s-]{2,40}?)(?:[?.!,]|$)/i,
    label: (m) => `Mixing up ${m[1].trim()} and ${m[2].trim()}`,
  },
  { re: /\b(?:confused|confusing|confusion) (?:about|with|between)? ?([\w\s-]{2,40}?)(?:[?.!,]|$)/i, label: (m) => `Confused about ${m[1].trim()}` },
  { re: /\b(?:don'?t|do not|didn'?t|can'?t|cannot) understand ([\w\s-]{2,40}?)(?:[?.!,]|$)/i, label: (m) => `Does not understand ${m[1].trim()}` },
  { re: /\bwhy (?:does|do|is|are|did) ([\w\s-]{2,50}?)(?:[?.!,]|$)/i, label: (m) => `Why ${m[1].trim()}` },
  { re: /\bhow (?:does|do|to|is) ([\w\s-]{2,50}?)(?:[?.!,]|$)/i, label: (m) => `How ${m[1].trim()}` },
];

export function tokenizeDoubt(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function topWords(texts: string[], limit: number) {
  const counts = new Map<string, number>();
  for (const t of texts) {
    for (const w of new Set(tokenizeDoubt(t))) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }));
}

function clip(text: string, max = 160) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function summarizeDoubtsDeterministic(questions: DoubtQuestion[]): DeterministicDoubtSummary {
  const clean = questions.filter((q) => q.text.trim());
  const groups = new Map<string, DoubtQuestion[]>();
  for (const q of clean) {
    const key = `${q.subjectName}\u0000${q.topicTitle || "General"}`;
    const list = groups.get(key) ?? [];
    list.push(q);
    groups.set(key, list);
  }

  const topics: DoubtTopicGroup[] = [...groups.entries()]
    .map(([key, list]) => {
      const [subjectName, topicTitle] = key.split("\u0000");
      return {
        topicTitle,
        subjectName,
        questions: list.length,
        students: new Set(list.map((q) => q.studentId)).size,
        keywords: topWords(
          list.map((q) => q.text),
          5,
        )
          .filter((k) => k.count >= 1)
          .map((k) => k.word),
        sampleQuestions: [...new Set(list.map((q) => clip(q.text)))].slice(0, 3),
      };
    })
    .sort((a, b) => b.questions - a.questions || b.students - a.students || a.topicTitle.localeCompare(b.topicTitle));

  const confusionMap = new Map<string, DoubtConfusion>();
  for (const q of clean) {
    for (const p of CONFUSION_PATTERNS) {
      const m = q.text.match(p.re);
      if (!m) continue;
      const confusion = clip(p.label(m).replace(/\s+/g, " "), 90);
      const topicTitle = q.topicTitle || "General";
      const key = `${topicTitle}|${confusion.toLowerCase()}`;
      const existing = confusionMap.get(key);
      if (existing) existing.count += 1;
      else
        confusionMap.set(key, {
          topicTitle,
          confusion,
          count: 1,
          suggestion: `Revisit this in class with a worked example for ${topicTitle}.`,
        });
      break;
    }
  }
  // Repeated keywords inside a topic are also a confusion signal.
  for (const t of topics) {
    if (t.questions < 2) continue;
    const words = topWords(
      clean.filter((q) => (q.topicTitle || "General") === t.topicTitle).map((q) => q.text),
      1,
    );
    const w = words[0];
    if (w && w.count >= 2) {
      const key = `${t.topicTitle}|kw:${w.word}`;
      if (!confusionMap.has(key)) {
        confusionMap.set(key, {
          topicTitle: t.topicTitle,
          confusion: `Repeated questions about "${w.word}"`,
          count: w.count,
          suggestion: `Add a short note or practice question on "${w.word}" in Topic Studio.`,
        });
      }
    }
  }

  return {
    totalQuestions: clean.length,
    totalStudents: new Set(clean.map((q) => q.studentId)).size,
    topics,
    keywords: topWords(
      clean.map((q) => q.text),
      12,
    ),
    confusions: [...confusionMap.values()]
      .sort((a, b) => b.count - a.count || a.topicTitle.localeCompare(b.topicTitle))
      .slice(0, 8),
  };
}

export type AiDoubtInsights = {
  overview: string;
  confusions: { topicTitle: string; confusion: string; suggestion: string }[];
};

/** Parse the model's JSON reply; returns null when it is unusable. */
export function parseAiDoubtInsights(raw: string): AiDoubtInsights | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[0]) as {
      overview?: unknown;
      confusions?: unknown;
    };
    const overview = typeof data.overview === "string" ? data.overview.trim() : "";
    const confusions = Array.isArray(data.confusions)
      ? data.confusions
          .map((c) => c as Record<string, unknown>)
          .filter((c) => typeof c.confusion === "string" && c.confusion.trim())
          .slice(0, 8)
          .map((c) => ({
            topicTitle: typeof c.topicTitle === "string" ? c.topicTitle.trim() : "",
            confusion: String(c.confusion).trim(),
            suggestion: typeof c.suggestion === "string" ? c.suggestion.trim() : "",
          }))
      : [];
    if (!overview && confusions.length === 0) return null;
    return { overview, confusions };
  } catch {
    return null;
  }
}
