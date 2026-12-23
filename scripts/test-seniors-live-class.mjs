import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const root = process.cwd();
const require = createRequire(import.meta.url);

function loadTsModule(relPath, mockModules = {}) {
  const fullPath = path.join(root, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", outputText);
  fn(
    (id) => {
      if (id in mockModules) return mockModules[id];
      return require(id);
    },
    mod,
    mod.exports,
  );
  return mod.exports;
}

const notes = loadTsModule("src/domain/seniors/live-class-notes.ts");

// 1) WebVTT with voice tag
const vtt = `WEBVTT

00:00:01.000 --> 00:00:07.000
<v Priya Menon>Photosynthesis is the process by which plants convert light energy into glucose.</v>

00:00:08.000 --> 00:00:14.000
Can anyone tell me what gas is released during light reactions?

00:00:15.000 --> 00:00:22.000
Important for the exam: remember to label the thylakoid diagram and submit the worksheet.
`;
const vttCues = notes.parseTranscript(vtt, "Teacher");
assert.equal(vttCues.length, 3);
assert.equal(vttCues[0].speaker, "Priya Menon");
assert.equal(vttCues[0].startSec, 1);

// 2) SRT format
const srt = `1
00:00:00,000 --> 00:00:05,500
Teacher: Quadratic equations have the form ax^2 + bx + c = 0.

2
00:00:06,000 --> 00:00:12,000
What happens when the discriminant is negative?
`;
const srtCues = notes.parseTranscript(srt, "Fallback");
assert.equal(srtCues.length, 2);
assert.equal(srtCues[0].speaker, "Teacher");
assert.equal(srtCues[1].startSec, 6);

// 3) YouTube two-line timestamp format
const yt = `0:00
Good morning everyone, today we learn cell division.
0:09
Mitosis produces two identical daughter cells.
0:18
For homework, draw the mitosis diagram before tomorrow.
`;
const ytCues = notes.parseTranscript(yt, "Bio Teacher");
assert.equal(ytCues.length, 3);
assert.equal(ytCues[1].startSec, 9);

// 4) Inline timestamped format
const inline = `[01:05] Chlorophyll absorbs sunlight and reflects green light.
[01:12] Why do leaves look green?`;
const inlineCues = notes.parseTranscript(inline, "Ms. Rao");
assert.equal(inlineCues.length, 2);
assert.equal(inlineCues[0].startSec, 65);

// 5) Smart notes extraction + time cutoff
const summaryMid = notes.extractSmartNotes(vttCues, 10);
assert.equal(summaryMid.totalCues, 2);
assert.equal(summaryMid.keyTakeaways.length, 1);
assert.equal(summaryMid.questionsAsked.length, 1);
assert.equal(summaryMid.actionItems.length, 0);

const summaryFull = notes.extractSmartNotes(vttCues, Infinity);
assert.equal(summaryFull.totalCues, 3);
assert.equal(summaryFull.actionItems.length, 1);
assert.ok(summaryFull.moments.length >= 1);

// 6) Markdown formatting
const md = notes.formatNotesMarkdown(
  { subject: "Science", teacher: "Priya Menon", room: "Lab 2" },
  vttCues,
  summaryFull,
);
assert.ok(md.includes("# Science — Live Class Notes"));
assert.ok(md.includes("## Key Takeaways"));
assert.ok(md.includes("## Questions Teacher Asked"));
assert.ok(md.includes("## Action Items & Exam Focus"));

// 7) Default subject cues
for (const subj of ["Science", "Mathematics", "English", "Social Studies"]) {
  const defaultCues = notes.getDefaultLessonCues(subj, "Teacher");
  assert.ok(defaultCues.length >= 8, `Expected >= 8 cues for ${subj}`);
}

// 8) parseAdFreeVideoUrl supports /live/, watch, youtu.be, rejects insecure/javascript
const videoMod = loadTsModule(
  "src/presentation/components/templates/seniors/studio/AdFreeVideoPlayer.tsx",
  {
    "@/shared/lib/html-sanitize": {
      sanitizeHrefUrl: (u) => {
        const s = String(u ?? "").trim();
        if (/^(javascript|data|vbscript):/i.test(s)) return "";
        return s;
      },
    },
    react: { useMemo: (fn) => fn(), useState: (v) => [v, () => {}] },
    "react/jsx-runtime": { jsx: () => null, jsxs: () => null, Fragment: "Fragment" },
    "lucide-react": new Proxy({}, { get: () => () => null }),
  },
);

assert.equal(
  videoMod.parseAdFreeVideoUrl("https://www.youtube.com/live/dQw4w9WgXcQ?feature=share").kind,
  "youtube",
);
assert.equal(
  videoMod.parseAdFreeVideoUrl("https://youtu.be/dQw4w9WgXcQ").embedUrl.startsWith(
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?",
  ),
  true,
);
assert.equal(videoMod.parseAdFreeVideoUrl("http://youtube.com/watch?v=dQw4w9WgXcQ").kind, "invalid");
assert.equal(videoMod.parseAdFreeVideoUrl("javascript:alert(1)").kind, "invalid");

console.log("PASS: test-seniors-live-class (all assertions passed)");

// 9) Caption notes never use persistent school-wide storage, and cannot cross viewers.
let viewer = "student-a";
let reset;
const captionStore = loadTsModule(
  "src/presentation/components/templates/seniors/student/RecordedClassCaptionsCard.tsx",
  {
    "../shared/outlined-card.module.css": {},
    "../studio/AdFreeVideoPlayer": videoMod,
    "@/domain/seniors/live-class-notes": notes,
    "@/shared/lib/seniors-client-cache-purge": {
      registerSeniorsCacheReset: (cb) => { reset = cb; },
      ensureActiveViewerScope: () => viewer || "anon",
    },
    "@/shared/lib/seniors-viewer": { readSeniorsViewerId: () => viewer },
    "next/link": () => null,
  },
);
const record = { subject: "Science", source: "transcript", cues: vttCues, savedAt: "2026-12-23T00:00:00Z" };
assert.equal(captionStore.saveLiveClassRecord("school-a", record, "student-a"), true);
assert.equal(captionStore.readSavedLiveClassRecord("school-a", "Science"), record);
assert.equal(captionStore.readSavedLiveClassRecord("school-b", "Science"), null);
assert.equal(captionStore.readSavedLiveClassRecord("school-a", "Science Lab"), null);
assert.equal(captionStore.saveLiveClassRecord("school-a", { ...record, source: "demo" }, "student-a"), false);
viewer = "student-b";
assert.equal(captionStore.readSavedLiveClassRecord("school-a", "Science"), null);
assert.equal(captionStore.saveLiveClassRecord("school-a", record, "student-a"), false);
assert.equal(captionStore.saveLiveClassRecord("school-a", record, "student-b"), true);
reset();
assert.equal(captionStore.readSavedLiveClassRecord("school-a", "Science"), null);
viewer = "";
assert.equal(captionStore.saveLiveClassRecord("school-a", record, ""), false);
console.log("PASS: captions remain in the active viewer tab; no demo or stale viewer writes");
