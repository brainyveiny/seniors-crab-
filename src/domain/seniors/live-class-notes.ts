export interface CaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
  timing?: "estimated";
}

export interface NoteItem {
  id: string;
  timeSec: number;
  speaker: string;
  text: string;
  kind: "takeaway" | "question" | "action" | "moment" | ReviewCategory;
  timing?: "estimated";
}

export type ReviewCategory = "exam" | "assignment" | "topic" | "past-paper";

export const REVIEW_CATEGORY_LABELS: Record<ReviewCategory, string> = {
  exam: "Exam focus mentioned",
  assignment: "Assignment mentioned",
  topic: "Topic mentioned",
  "past-paper": "Past-paper claim (unverified)",
};

export interface SmartNotesSummary {
  reviewGroups: Record<ReviewCategory, NoteItem[]>;
  keyTakeaways: NoteItem[];
  questionsAsked: NoteItem[];
  actionItems: NoteItem[];
  moments: NoteItem[];
  totalWords: number;
  totalCues: number;
}

export interface LiveClassNoteMeta {
  subject: string;
  teacher?: string;
  room?: string;
  periodLabel?: string;
  videoUrl?: string;
}

export interface SavedLiveClassRecord {
  subject: string;
  periodId?: string;
  teacher?: string;
  room?: string;
  periodLabel?: string;
  videoUrl?: string;
  source: "demo" | "transcript" | "mic";
  cues: CaptionCue[];
  savedAt: string;
}

export function buildLiveClassStorageKey(tenant: string): string {
  const safeTenant = String(tenant || "default").trim().toLowerCase() || "default";
  return `seniors:live-class-notes:v1:${safeTenant}`;
}

export function normalizeSubjectKey(subjectName: string): string {
  return String(subjectName || "").trim().toLowerCase();
}

const DEFAULT_CUE_DURATION_SEC = 6;

const ACTION_PATTERN =
  /\b(homework|assignment|submit|deadline|due\b|exam|test|quiz|important|remember|note down|write down|draw|diagram|worksheet|practice|chapter|formula|revise|prepare|bring|check the portal|don't forget|must know)\b/i;

const QUESTION_LEAD_PATTERN =
  /^(what|why|how|when|where|who|which|can anyone|could anyone|does anyone|do you|did you|is there|are there|have you|tell me)\b/i;

const TAKEAWAY_PATTERN =
  /\b(is called|are called|is known as|means|refers to|defined as|process|equation|formula|converts|produces|requires|absorbs|releases|because|therefore|results in|consists of|happens in|takes place|stages|first stage|second stage|key idea|in summary|theme|imagery|symbolism|discriminant|roots|factor|causes|impact|leads to|equals)\b/i;

const TRANSITION_PATTERN =
  /^(first|second|third|next|now let's|now we|moving on|another|finally|to summarize|in summary|let's recap|before we wrap|remember|part\s+\d)/i;

const GREETING_ONLY_PATTERN =
  /^(good morning|good afternoon|hello|hi everyone|welcome back|welcome everyone|thank you|see you|have a great|okay everyone|alright everyone)[!.,\s]*$/i;

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function parseTimestampToSeconds(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    return nums[0] * 60 + nums[1];
  }
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

function cleanCaptionText(raw: string, fallbackSpeaker: string): { speaker: string; text: string } {
  let text = raw.replace(/\r/g, "").trim();
  let speaker = fallbackSpeaker;

  // Handle WebVTT voice tags: <v Priya Menon>text</v>
  const voiceMatch = text.match(/^<v(?:\.[^>\s]+)*\s+([^>]+)>([\s\S]*?)(?:<\/v>)?$/i);
  if (voiceMatch) {
    speaker = voiceMatch[1].trim() || fallbackSpeaker;
    text = voiceMatch[2].trim();
  }

  // Strip basic HTML/VTT formatting tags
  text = text.replace(/<\/?(?:c|b|i|u|ruby|rt|lang)[^>]*>/gi, "").replace(/\s+/g, " ").trim();

  // Handle "Speaker: dialogue" prefix (skip URLs or short acronyms)
  const speakerPrefix = text.match(/^([A-Z][A-Za-z0-9 .'-]{1,28}):\s+(.+)$/);
  if (speakerPrefix && !/^https?$/i.test(speakerPrefix[1]) && !/\b(note|exam|test|quiz|assignment|homework|topic|past|previous|important|question|remember|revision|chapter)\b/i.test(speakerPrefix[1])) {
    speaker = speakerPrefix[1].trim();
    text = speakerPrefix[2].trim();
  }

  return { speaker, text };
}

function normalizeCueDurations(cues: CaptionCue[]): CaptionCue[] {
  const sorted = [...cues].sort((a, b) => a.startSec - b.startSec);
  return sorted.map((cue, idx) => {
    const nextStart = sorted[idx + 1]?.startSec;
    let endSec = cue.endSec;
    if (!Number.isFinite(endSec) || endSec <= cue.startSec) {
      endSec = nextStart && nextStart > cue.startSec ? nextStart : cue.startSec + DEFAULT_CUE_DURATION_SEC;
    }
    return {
      ...cue,
      id: cue.id || `cue-${idx + 1}`,
      endSec,
    };
  });
}

/**
 * Parses WebVTT (.vtt), SRT (.srt), YouTube "Show transcript" plain copy-paste,
 * inline timestamped lines (`0:12 text` or `[01:05] text`), or plain prose lines.
 */
export function parseTranscript(raw: string, defaultSpeaker = "Teacher"): CaptionCue[] {
  const input = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!input) return [];

  const lines = input.split("\n");
  const cues: CaptionCue[] = [];

  // 1) WebVTT / SRT arrow-timed blocks
  const hasArrowTiming = lines.some((l) => l.includes("-->"));
  if (hasArrowTiming) {
    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();
      if (!line || /^WEBVTT\b/i.test(line) || /^NOTE\b/i.test(line) || /^STYLE\b/i.test(line)) {
        i += 1;
        continue;
      }
      if (/^\d+$/.test(line) && i + 1 < lines.length && lines[i + 1].includes("-->")) {
        i += 1;
        continue;
      }
      if (line.includes("-->")) {
        const [startPart, endPartRaw] = line.split("-->");
        const endPart = (endPartRaw ?? "").trim().split(/\s+/)[0] ?? "";
        const startSec = parseTimestampToSeconds(startPart);
        const endSec = parseTimestampToSeconds(endPart);
        const textLines: string[] = [];
        i += 1;
        while (i < lines.length && lines[i].trim() !== "") {
          textLines.push(lines[i].trim());
          i += 1;
        }
        const joined = textLines.join(" ").trim();
        if (startSec !== null && joined) {
          const { speaker, text } = cleanCaptionText(joined, defaultSpeaker);
          if (text) {
            cues.push({
              id: `cue-${cues.length + 1}`,
              startSec,
              endSec: endSec !== null && endSec > startSec ? endSec : startSec + DEFAULT_CUE_DURATION_SEC,
              speaker,
              text,
            });
          }
        }
        continue;
      }
      i += 1;
    }
    if (cues.length > 0) return normalizeCueDurations(cues);
  }

  // 2) Two-line YouTube copy-paste ("0:12\ntext") or inline ("0:12 text" / "[01:05] text")
  const timestampOnlyRe = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?$/;
  const inlineTimestampRe = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–—]?\s+(.+)$/;
  let foundTimestamped = false;
  let pendingStart: number | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const onlyMatch = line.match(timestampOnlyRe);
    if (onlyMatch) {
      pendingStart = parseTimestampToSeconds(onlyMatch[1]);
      foundTimestamped = true;
      continue;
    }
    const inlineMatch = line.match(inlineTimestampRe);
    if (inlineMatch) {
      const startSec = parseTimestampToSeconds(inlineMatch[1]);
      if (startSec !== null) {
        foundTimestamped = true;
        pendingStart = null;
        const { speaker, text } = cleanCaptionText(inlineMatch[2], defaultSpeaker);
        if (text) {
          cues.push({
            id: `cue-${cues.length + 1}`,
            startSec,
            endSec: startSec + DEFAULT_CUE_DURATION_SEC,
            speaker,
            text,
          });
        }
        continue;
      }
    }
    if (pendingStart !== null) {
      const { speaker, text } = cleanCaptionText(line, defaultSpeaker);
      if (text) {
        cues.push({
          id: `cue-${cues.length + 1}`,
          startSec: pendingStart,
          endSec: pendingStart + DEFAULT_CUE_DURATION_SEC,
          speaker,
          text,
        });
      }
      pendingStart = null;
    }
  }

  if (foundTimestamped && cues.length > 0) {
    return normalizeCueDurations(cues);
  }

  // 3) Plain text fallback: auto-time lines/sentences ~6 seconds each
  const chunks = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .flatMap((line) => {
      if (line.length <= 160) return [line];
      return line.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [line];
    });

  return chunks.map((chunk, idx) => {
    const { speaker, text } = cleanCaptionText(chunk, defaultSpeaker);
    const words = text.split(/\s+/).filter(Boolean).length;
    const duration = Math.max(4, Math.min(10, Math.round(words * 0.45) + 2));
    const startSec = idx * DEFAULT_CUE_DURATION_SEC;
    return {
      id: `cue-${idx + 1}`,
      startSec,
      endSec: startSec + duration,
      timing: "estimated" as const,
      speaker,
      text,
    };
  });
}

function dedupePush(list: NoteItem[], item: NoteItem, seen: Set<string>) {
  const key = `${item.kind}:${item.text.toLowerCase().trim()}`;
  if (seen.has(key)) return;
  seen.add(key);
  list.push(item);
}

/** Extract exact caption evidence, not predictions or verified past-paper matches. */
function reviewCategories(text: string): ReviewCategory[] {
  if (/\b(?:not|never|no longer)\s+(?:important|for the exam|assigned|repeated|required)\b/i.test(text)) return [];
  const groups: ReviewCategory[] = [];
  if (/\b(?:exam|test|quiz)\b/i.test(text) && /\b(?:important|focus|revise|revision|remember|must know|prepare|practice|likely|expect)\b/i.test(text)) groups.push("exam");
  if (/\b(?:assignment|homework|worksheet|submit|deadline)\b/i.test(text) && /\b(?:for|complete|draw|write|answer|submit|finish|due|deadline|required|prepare)\b/i.test(text)) groups.push("assignment");
  if (/\b(?:today(?:'s| we are| we will| we learn)|topic(?:s)?\b|chapter|next topic|we are learning)\b/i.test(text) && !/\b(?:exam|assignment|homework)\b/i.test(text)) groups.push("topic");
  if (/\b(?:past[- ]year|previous[- ]year|last year|past paper|previous paper|earlier exam)\b/i.test(text) && /\b(?:question|asked|appeared|repeated|came|exam|paper)\b/i.test(text)) groups.push("past-paper");
  return groups;
}

/**
 * Deterministically extracts Read-AI-style live notes from cues emitted up to `uptoSec`.
 */
export function extractSmartNotes(cues: CaptionCue[], uptoSec = Number.POSITIVE_INFINITY): SmartNotesSummary {
  const visible = cues.filter((c) => c.startSec <= uptoSec);
  const reviewGroups: Record<ReviewCategory, NoteItem[]> = { exam: [], assignment: [], topic: [], "past-paper": [] };
  const keyTakeaways: NoteItem[] = [];
  const questionsAsked: NoteItem[] = [];
  const actionItems: NoteItem[] = [];
  const moments: NoteItem[] = [];
  const seen = new Set<string>();

  let totalWords = 0;
  let lastMomentSec = -999;

  for (let i = 0; i < visible.length; i += 1) {
    const cue = visible[i];
    const text = cue.text.trim();
    if (!text) continue;

    const words = text.split(/\s+/).filter(Boolean);
    totalWords += words.length;

    for (const kind of reviewCategories(text)) {
      dedupePush(reviewGroups[kind], { id: `${kind}-${cue.id}`, kind, text, timeSec: cue.startSec, timing: cue.timing, speaker: cue.speaker }, seen);
    }

    const isGreeting = GREETING_ONLY_PATTERN.test(text);
    const isQuestion = text.endsWith("?") || QUESTION_LEAD_PATTERN.test(text);
    const isAction = ACTION_PATTERN.test(text);
    const isTakeaway = !isGreeting && (TAKEAWAY_PATTERN.test(text) || (!isQuestion && words.length >= 10));

    if (isQuestion) {
      dedupePush(
        questionsAsked,
        { id: `q-${cue.id}`, timeSec: cue.startSec, timing: cue.timing, speaker: cue.speaker, text, kind: "question" },
        seen,
      );
    }

    if (isAction) {
      dedupePush(
        actionItems,
        { id: `a-${cue.id}`, timeSec: cue.startSec, timing: cue.timing, speaker: cue.speaker, text, kind: "action" },
        seen,
      );
    }

    if (isTakeaway) {
      dedupePush(
        keyTakeaways,
        { id: `t-${cue.id}`, timeSec: cue.startSec, timing: cue.timing, speaker: cue.speaker, text, kind: "takeaway" },
        seen,
      );
    }

    const shouldAddMoment =
      i === 0 ||
      TRANSITION_PATTERN.test(text) ||
      (cue.startSec - lastMomentSec >= 35 && !isGreeting);

    if (shouldAddMoment && cue.startSec - lastMomentSec >= 15) {
      lastMomentSec = cue.startSec;
      const snippet = text.length > 72 ? `${text.slice(0, 69).trimEnd()}...` : text;
      dedupePush(
        moments,
        { id: `m-${cue.id}`, timeSec: cue.startSec, timing: cue.timing, speaker: cue.speaker, text: snippet, kind: "moment" },
        seen,
      );
    }
  }

  return {
    reviewGroups,
    keyTakeaways,
    questionsAsked,
    actionItems,
    moments,
    totalWords,
    totalCues: visible.length,
  };
}

export function formatNotesMarkdown(
  meta: LiveClassNoteMeta,
  cues: CaptionCue[],
  notes: SmartNotesSummary,
): string {
  const lines: string[] = [];
  lines.push(`# ${meta.subject} — Live Class Notes`);
  const metaBits: string[] = [];
  if (meta.teacher) metaBits.push(`Teacher: ${meta.teacher}`);
  if (meta.room) metaBits.push(`Room: ${meta.room}`);
  if (meta.periodLabel) metaBits.push(`Period: ${meta.periodLabel}`);
  if (metaBits.length > 0) lines.push(metaBits.join(" · "));
  if (meta.videoUrl) lines.push(`Video: ${meta.videoUrl}`);
  lines.push("");

  lines.push("## Key Takeaways (What Teacher Taught)");
  if (notes.keyTakeaways.length === 0) {
    lines.push("- No takeaways captured yet.");
  } else {
    for (const item of notes.keyTakeaways) {
      lines.push(`- [${item.timing === "estimated" ? "approx. " : ""}${formatTimestamp(item.timeSec)}] ${item.text}`);
    }
  }
  lines.push("");

  lines.push("## Questions Teacher Asked");
  if (notes.questionsAsked.length === 0) {
    lines.push("- No questions detected yet.");
  } else {
    for (const item of notes.questionsAsked) {
      lines.push(`- [${item.timing === "estimated" ? "approx. " : ""}${formatTimestamp(item.timeSec)}] ${item.text}`);
    }
  }
  lines.push("");

  lines.push("## Action Items & Exam Focus");
  if (notes.actionItems.length === 0) {
    lines.push("- No action items detected yet.");
  } else {
    for (const item of notes.actionItems) {
      lines.push(`- [${item.timing === "estimated" ? "approx. " : ""}${formatTimestamp(item.timeSec)}] ${item.text}`);
    }
  }
  lines.push("");

  lines.push("## Transcript review cues (confirm with teacher)");
  lines.push("These are caption excerpts. They are not official exam questions or verified past-paper matches.");
  for (const kind of Object.keys(REVIEW_CATEGORY_LABELS) as ReviewCategory[]) {
    lines.push(`### ${REVIEW_CATEGORY_LABELS[kind]}`);
    for (const item of notes.reviewGroups[kind]) lines.push(`- [${item.timing === "estimated" ? "approx. " : ""}${formatTimestamp(item.timeSec)}] ${item.text}`);
    if (!notes.reviewGroups[kind].length) lines.push("- None captured.");
  }
  lines.push("");
  lines.push("## Full Transcript");
  for (const cue of cues) {
    lines.push(`- **[${cue.timing === "estimated" ? "approx. " : ""}${formatTimestamp(cue.startSec)}] ${cue.speaker}:** ${cue.text}`);
  }

  return lines.join("\n");
}

function buildTimedCues(lines: Array<{ dur: number; text: string }>, speaker: string): CaptionCue[] {
  let cursor = 0;
  return lines.map((entry, idx) => {
    const startSec = cursor;
    const endSec = cursor + entry.dur;
    cursor = endSec;
    return {
      id: `demo-${idx + 1}`,
      startSec,
      endSec,
      speaker,
      text: entry.text,
    };
  });
}

export function getDefaultLessonCues(subjectName: string, teacherName?: string): CaptionCue[] {
  const speaker = teacherName?.trim() || "Teacher";
  const key = subjectName.toLowerCase();

  if (key.includes("math") || key.includes("algebra") || key.includes("geometry")) {
    return buildTimedCues(
      [
        { dur: 6, text: "Good morning everyone, today we are exploring Quadratic Equations and the discriminant formula." },
        { dur: 7, text: "A standard quadratic equation has the form ax² + bx + c = 0 where a is not equal to zero." },
        { dur: 7, text: "The discriminant is defined as D = b² - 4ac, and it tells us the nature of the roots." },
        { dur: 6, text: "What happens when the discriminant D is greater than zero?" },
        { dur: 7, text: "When D is positive, the equation has two distinct real roots because the square root is real." },
        { dur: 7, text: "If D equals zero, there is exactly one repeated real root, which means the parabola touches the x-axis." },
        { dur: 7, text: "Important for the exam: when D is negative, there are no real roots in the real number system." },
        { dur: 6, text: "Can anyone factor x² - 5x + 6 = 0 before we apply the quadratic formula?" },
        { dur: 7, text: "Correct, it factors into (x - 2)(x - 3) = 0, so the roots are x = 2 and x = 3." },
        { dur: 7, text: "For homework, complete worksheet questions 1 through 5 and submit them before Friday's class." },
        { dur: 6, text: "Remember to show the discriminant step clearly to earn full marks in your exam." },
      ],
      speaker,
    );
  }

  if (key.includes("english") || key.includes("literature")) {
    return buildTimedCues(
      [
        { dur: 6, text: "Welcome back class. Today we are analyzing theme and imagery in modern poetry." },
        { dur: 7, text: "Imagery refers to descriptive language that appeals to sight, sound, touch, taste, or smell." },
        { dur: 7, text: "Symbolism happens when a concrete object represents a deeper abstract idea or emotion." },
        { dur: 6, text: "Why does the poet repeat the image of a flickering lantern across three stanzas?" },
        { dur: 7, text: "The lantern symbolizes fragile hope during uncertainty, which reinforces the central theme of perseverance." },
        { dur: 7, text: "Notice the shift in tone between stanza two and the final couplet." },
        { dur: 7, text: "Write down one metaphor and one simile from the poem in your notebook for exam revision." },
        { dur: 7, text: "How does the rhythm slow down when the speaker reflects on memory?" },
        { dur: 7, text: "For your assignment, draft a short 120-word analysis paragraph explaining how imagery supports the theme." },
        { dur: 6, text: "Please revise poetic devices from Chapter 4 before next Tuesday's quiz." },
      ],
      speaker,
    );
  }

  if (key.includes("social") || key.includes("history") || key.includes("geography") || key.includes("civics")) {
    return buildTimedCues(
      [
        { dur: 6, text: "Good morning everyone, today we are examining the major causes of the Industrial Revolution." },
        { dur: 7, text: "First, new agricultural techniques increased food supply and led to rapid population growth in cities." },
        { dur: 7, text: "Second, abundant coal and iron deposits provided energy and raw materials for steam-powered machines." },
        { dur: 6, text: "Which invention transformed textile production from home cottages into large factories?" },
        { dur: 7, text: "The spinning jenny and James Watt's steam engine dramatically sped up cloth manufacturing and transport." },
        { dur: 7, text: "Railways lowered shipping costs and connected rural markets with urban industrial centers." },
        { dur: 7, text: "Remember for the exam: urbanization also created crowded housing and sparked labor reform movements." },
        { dur: 6, text: "What were two positive impacts and two challenges faced by factory workers?" },
        { dur: 7, text: "Draw the cause-and-effect timeline diagram from Chapter 3 in your notes before our next lesson." },
        { dur: 7, text: "Your homework is to write a brief summary comparing cottage industries with factory production." },
      ],
      speaker,
    );
  }

  // Default Science lecture (Photosynthesis & Light Reactions)
  return buildTimedCues(
    [
      { dur: 6, text: "Good morning everyone, today we are learning how Photosynthesis powers almost all life on Earth." },
      { dur: 7, text: "Photosynthesis is the process by which green plants convert light energy into chemical energy stored in glucose." },
      { dur: 7, text: "The overall equation is 6CO2 + 6H2O + sunlight gives C6H12O6 + 6O2." },
      { dur: 6, text: "First stage: the light-dependent reactions take place inside the thylakoid membranes of the chloroplast." },
      { dur: 7, text: "Chlorophyll absorbs sunlight and splits water molecules, which releases oxygen gas as a byproduct." },
      { dur: 6, text: "Can anyone tell me which two energy-carrying molecules are produced during the light reactions?" },
      { dur: 7, text: "That's right, ATP and NADPH are produced here and then sent to the stroma for the next stage." },
      { dur: 7, text: "Second stage: the Calvin cycle uses ATP and NADPH to fix carbon dioxide into glucose sugars." },
      { dur: 6, text: "Why do leaves still appear green to our eyes even though they absorb sunlight?" },
      { dur: 7, text: "Because chlorophyll absorbs mostly red and blue wavelengths and reflects green light back to us." },
      { dur: 7, text: "Important for the exam: remember to label the thylakoid, grana, and stroma in your chloroplast diagram." },
      { dur: 7, text: "For homework, draw the photosynthesis diagram and finish the worksheet questions in your portal by tomorrow." },
    ],
    speaker,
  );
}
