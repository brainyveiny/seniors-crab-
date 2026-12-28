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
const resets = [];
const reset = () => resets.forEach(fn => fn());
const captionStore = loadTsModule(
  "src/presentation/components/templates/seniors/student/RecordedClassCaptionsCard.tsx",
  {
    "../shared/outlined-card.module.css": {},
    "../studio/AdFreeVideoPlayer": videoMod,
    "@/domain/seniors/live-class-notes": notes,
    "@/domain/seniors/class-recording-reference": loadTsModule("src/domain/seniors/class-recording-reference.ts"),
    "@/shared/lib/seniors-client-cache-purge": {
      registerSeniorsCacheReset: (cb) => { resets.push(cb); },
      ensureActiveViewerScope: () => viewer || "anon",
    },
    "@/shared/lib/seniors-viewer": { readSeniorsViewerId: () => viewer },
    "next/link": () => null,
  },
);
const record = { subject: "Science", source: "transcript", cues: vttCues, savedAt: "2026-12-23T00:00:00Z" };
assert.equal(captionStore.saveLiveClassRecord("school-a", record, "student-a"), true);
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a", "Science"), {...record, videoUrl:undefined});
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

// Explicitly saved approved transcripts recover after a refresh in this tab;
// microphone and autosaved captions never reach browser storage.
const saved = new Map();
globalThis.sessionStorage = {
  getItem: key => saved.get(key) ?? null,
  setItem: (key,value) => saved.set(key,value),
  removeItem: key => saved.delete(key),
};
viewer = "student-a";
assert.equal(captionStore.saveLiveClassRecord("school-a", record, viewer), true);
assert.equal(saved.size,0);
assert.equal(captionStore.saveLiveClassRecord("school-a", {...record,source:"mic"}, viewer,true), true);
assert.equal(saved.size,0);
assert.equal(captionStore.saveLiveClassRecord("school-a", record, viewer,true), true);
assert.equal(saved.size,2);
reset(); // simulate fresh in-memory state on reload
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science"),record);
viewer="student-b";
assert.equal(captionStore.readSavedLiveClassRecord("school-a","Science"),null);
saved.clear();reset();viewer="student-a";
assert.equal(captionStore.readSavedLiveClassRecord("school-a","Science"),null);
console.log("PASS: explicit transcript survives refresh only for originating viewer; microphone never persisted");

// Synthetic teacher-created caption: exact claims and source time, no extrapolation.
const categorized = notes.parseTranscript(`WEBVTT

00:00:01.000 --> 00:00:06.000
Important for the exam: explain refraction.

00:00:07.000 --> 00:00:12.000
For homework, complete the worksheet.

00:00:13.000 --> 00:00:18.000
Today we are learning optics.

00:00:19.000 --> 00:00:24.000
This question was repeated in last year's exam.

00:00:25.000 --> 00:00:29.000
This is not important for the exam.
`);
const review = notes.extractSmartNotes(categorized);
assert.equal(categorized[0].text, "Important for the exam: explain refraction.");
assert.equal(categorized[0].speaker, "Teacher");
assert.equal(review.reviewGroups.exam.length, 1);
assert.equal(review.reviewGroups.exam[0].timeSec, 1);
assert.equal(review.reviewGroups.assignment[0].timeSec, 7);
assert.equal(review.reviewGroups.topic[0].timeSec, 13);
assert.equal(review.reviewGroups["past-paper"][0].timeSec, 19);
assert.equal(notes.extractSmartNotes(categorized, 12).reviewGroups["past-paper"].length, 0);
assert.equal(notes.parseTranscript("Important for the exam: explain optics")[0].timing, "estimated");
assert.match(notes.formatNotesMarkdown({subject:"Optics"}, categorized, review), /Past-paper claim \(unverified\)/);
assert.equal(videoMod.parseAdFreeVideoUrl("https://example.invalid/school-video.mp4").kind,"video");
assert.equal(videoMod.parseAdFreeVideoUrl("/synthetic-recording.webm").kind,"video");
assert.equal(videoMod.parseAdFreeVideoUrl("http://example.invalid/video.mp4").kind,"invalid");
viewer = "student-a";
assert.equal(captionStore.saveLiveClassRecord("school-a",{...record,videoUrl:"https://example.invalid/recording.mp4?token=test-token"},viewer,true),false);
assert.ok(!JSON.stringify([...saved.values()]).includes("test-token"));
console.log("PASS: exact exam, assignment, topic, past-paper cues; estimated timestamps; recording URL validation, token non-retention");

// Distinct recordings of the same subject never overwrite one another.
const aUrl="/synthetic/lesson-a.mp4", bUrl="/synthetic/lesson-b.webm";
const recordA={...record,videoUrl:aUrl,cues:categorized};
const recordB={...record,videoUrl:bUrl,cues:ytCues};
assert.equal(captionStore.saveLiveClassRecord("school-a",recordA,viewer,true),true);
assert.equal(captionStore.saveLiveClassRecord("school-a",recordB,viewer,true),true);
reset();
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science",aUrl),recordA);
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science",bUrl),recordB);
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science"),recordB);
assert.equal(captionStore.readSavedLiveClassRecord("school-a","Science","/synthetic/unseen.mp4"),null);
assert.equal(captionStore.canonicalTranscriptVideo("https://www.youtube.com/watch?v=abcdefghijk"),"https://youtu.be/abcdefghijk");
assert.equal(captionStore.canonicalTranscriptVideo("https://example.invalid/lesson.mp4?secret=token"),null);
assert.equal(captionStore.canonicalTranscriptVideo("https://user:pass@example.invalid/lesson.mp4"),null);
const periodA={...record,periodId:"period-a"},periodB={...record,periodId:"period-b",cues:ytCues};
assert.equal(captionStore.saveLiveClassRecord("school-a",periodA,viewer,true),true);
assert.equal(captionStore.saveLiveClassRecord("school-a",periodB,viewer,true),true);
reset();
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science","","period-a"),periodA);
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science","","period-b"),periodB);
viewer="student-b";
assert.equal(captionStore.readSavedLiveClassRecord("school-a","Science",aUrl),null);
viewer="student-a";
console.log("PASS: separate same-subject recordings and period IDs survive reload; canonical identity and viewer isolation");
saved.clear();reset();
const legacyKey="seniors-live-class-notes:v2:"+JSON.stringify([viewer,JSON.stringify(["school-a","science"])]);
saved.set(legacyKey,JSON.stringify(recordA));
assert.equal(captionStore.readSavedLiveClassRecord("school-a","Science",bUrl),null);
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science",aUrl),recordA);
assert.deepEqual(captionStore.readSavedLiveClassRecord("school-a","Science"),recordA);
console.log("PASS: v2 last saved transcript restored only for matching recording/viewer");


// Invoke the actual POST handler, with mocked authentication/database adapters,
// to ensure a recording cannot bypass teacher assignment checks.
const referenceMod = loadTsModule("src/domain/seniors/class-recording-reference.ts");
let role = "student";
let scoped = false;
let writes = 0;
const nextResponse = { json: (body, init = {}) => ({ body, status: init.status ?? 200 }) };
const contentRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/content/route.ts", {
  "next/server": { NextResponse: nextResponse, after: () => {} },
  "@/domain/seniors/class-recording-reference": referenceMod,
  "@/infrastructure/seniors/seniors-topic-embeddings": { reindexTopicQuietly: async () => {} },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireTeacherApi: async () => role === "teacher" ? { tenantId:"school-a", session:{userId:"teacher-a",fullName:"Synthetic teacher"} } : {status:403},
    isApiError: (v) => v.status === 403,
    assertTeacherCanEditTopic: async () => scoped ? null : {status:403},
  },
  "@/infrastructure/seniors/seniors-mutations": {
    createTopicContent: async (_tenant,input) => { writes++; return {id:"synthetic-recording",...input}; },
  },
  "@/infrastructure/database/prisma": {},
  "@/infrastructure/seniors/seniors-repository": { trackSeniorsEvent: async () => {} },
  "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards: () => {} },
  "@/infrastructure/seniors/teacher-subject-scope": {},
});
const recordingPayload = {topicId:"synthetic-topic",title:"Teacher recording",contentType:"studio_video",body:JSON.stringify({source:"class_recording",url:"https://school.example/recording.mp4"}),status:"published"};
const rpc = (body) => contentRoute.POST({json:async()=>body},{params:Promise.resolve({slug:"school-a"})});
assert.equal((await rpc(recordingPayload)).status,403);
role="teacher";
assert.equal((await rpc(recordingPayload)).status,403);
assert.equal(writes,0);
scoped=true;
assert.equal((await rpc({...recordingPayload,body:JSON.stringify({source:"class_recording",url:"https://school.example/recording.mp4?token=secret"})})).status,400);
assert.equal(writes,0);
assert.equal((await rpc(recordingPayload)).status,201);
assert.equal(writes,1);
console.log("PASS: actual content POST control flow rejects student and unassigned teacher; invalid reference 400; scoped teacher publication accepted (mock adapters)");
