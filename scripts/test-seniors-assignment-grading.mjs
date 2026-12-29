import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createHash, randomUUID } from "node:crypto";
function load(file, deps = {}) {
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } });
  const mod = { exports: {} };
  new Function("require","module","exports",outputText)((id) => {
    assert.ok(Object.hasOwn(deps,id), id); return deps[id];
  }, mod, mod.exports);
  return mod.exports;
}

const tenantId = "synthetic-school", teacherId = "fake-teacher";
const firstTime = new Date("2026-12-28T00:00:00.000Z");
let row = { id: "sub-a", tenantId, assignmentId: "a", studentId: "s", status: "submitted",
  updatedAt: firstTime, score: null, feedback: "", attachmentUrls: ["/api/tenants/school/seniors/media/asset-a.png"], corrections: [], assignment: { targetClassId: "class-a", maxMarks: 10 } };
let quizEvents = 0, progressWrites = 0, raceOnce = false, studentId = "s";
const quizAttempts = new Map();
let events = [], forcedConflict = false, attempts = 0, klass = "class-a";
let currentQuiz = { id: "quiz-a", topicId: "topic-a", publishedAt: firstTime, updatedAt: firstTime, topic: { chapter: { subject: { classId: "class-a" } } },
  questions: [{ id: "q1", prompt: "2+2", options: ["3","4"], correctIndex: 1 },
    { id: "q2", prompt: "1+1", options: ["2","4"], correctIndex: 0 }] };
const tx = {
  seniorsMediaFile: { findFirst: async ({ where }) => where.id === "asset-a" && where.tenantId === tenantId && where.fileName.startsWith === "private-student:s:" ? {id:"asset-a"} : null },
  seniorsAssignmentSubmission: {
    findFirst: async ({ where }) => {
      if (where.id !== row.id || where.tenantId !== row.tenantId || !where.status.in.includes(row.status)) return null;
      return { ...row };
    },
    updateMany: async ({ where, data }) => {
      if (forcedConflict || where.id !== row.id || where.tenantId !== row.tenantId ||
          where.status !== row.status || +where.updatedAt !== +row.updatedAt) return { count: 0 };
      row = { ...row, ...data, updatedAt: new Date(+row.updatedAt + 1) }; return { count: 1 };
    },
    findFirstOrThrow: async () => ({...row}),
  },
  seniorsStudentProfile: { findFirst: async () => ({ id: "profile", classId: klass }) },
  seniorsAnalyticsEvent: { create: async ({ data }) => { events.push(data); return { id:"event", createdAt: firstTime }; } },
  seniorsQuiz: { findFirst: async () => currentQuiz },
  seniorsQuizAttempt: {
    findFirst: async ({where}) => {
      const existing = quizAttempts.get(where.id);
      return existing && existing.tenantId === where.tenantId && existing.quizId === where.quizId && existing.studentId === where.studentId ? existing : null;
    },
    create: async ({data}) => {
      const id = data.id ?? "attempt-" + (attempts + 1);
      if (quizAttempts.has(id)) throw Object.assign(new Error("unique"), {code:"P2002"});
      const created = {...data,id};
      attempts++;
      quizAttempts.set(id,created);
      // Simulate the other concurrent transaction committing before this one hits uniqueness.
      if (raceOnce) { raceOnce = false; progressWrites++; throw Object.assign(new Error("unique"), {code:"P2002"}); }
      return created;
    },
  },
  seniorsTopic: { findFirst: async () => ({ id: "topic-a" }) },
  seniorsTopicProgress: { findUnique: async () => null, upsert: async () => { progressWrites++; return {}; } },
};
const db = {...tx, $transaction: async (fn) => fn(tx)};
const mutations = load("src/infrastructure/seniors/seniors-mutations.ts", {
  "node:crypto": {createHash}, "@/infrastructure/database/prisma": {getPrismaClient: () => db},
  "@/infrastructure/database/retry-serializable": {retrySerializable: (fn)=>fn()},
  "@/infrastructure/auth/password": {}, "@/infrastructure/seniors/seniors-repository": {},
  "@/shared/lib/html-sanitize": {}, "@/domain/seniors/topic-diagrams": {},
  "@/domain/seniors/class-recording-reference": load("src/domain/seniors/class-recording-reference.ts"),
});
const ctx = { params: Promise.resolve({slug: "school"}) };
const req = (payload) => new Request("http://localhost/", {method:"POST",body:JSON.stringify(payload)});
const common = {
  "next/server": {NextResponse: Response},
  "@/infrastructure/seniors/seniors-api-auth": {
    isApiError: () => false,
    requireTeacherApi: async () => ({ tenantId, session:{userId:teacherId,fullName:"Teacher"} }),
    requireStudentApi: async () => ({ tenantId, session:{userId:studentId,fullName:"Student"} }),
    getFreshTeacherAssignmentScope: async () => ({ hasAssignments:true,pairs:[],classIds:["class-a"] }),
  },
  "@/infrastructure/seniors/seniors-mutations": mutations,
  "@/infrastructure/database/prisma": {getPrismaClient: () => db},
  "@/infrastructure/seniors/seniors-request": load("src/infrastructure/seniors/seniors-request.ts"),
  "@/infrastructure/seniors/seniors-repository": {trackSeniorsEvent: async (_t,event) => { if (event === "quiz_attempt") quizEvents++; }},
  "@/infrastructure/seniors/seniors-dashboard-cache": {revalidateSeniorsDashboards: () => {}},
  "@/infrastructure/seniors/teacher-subject-scope": {teacherHomeworkWhere: () => ({tenantId})},
};
const route = load("src/app/api/tenants/[slug]/seniors/assignments/route.ts", common);
const grade = (score, expectedUpdatedAt, corrections) => route.POST(req({action:"grade", submissionId:"sub-a",score,expectedUpdatedAt,corrections}),ctx);
for (const score of [-1, 10.01, 10001, "", null]) { const res = await grade(score); assert.equal(res.status,400, `score=${score}: ${JSON.stringify(await res.json())}`); }
assert.equal(row.score,null);
assert.equal((await grade(0,firstTime.toISOString())).status,200); // explicit zero is valid
assert.equal(row.score,0);
assert.equal(events[0].metadata.previousScore,null);
assert.equal(events[0].metadata.score,0);
assert.equal((await grade(9,firstTime.toISOString())).status,409);
assert.equal((await grade(9)).status,409);
assert.equal((await grade(8.5,row.updatedAt.toISOString())).status,200);
assert.equal(row.score,8.5);
assert.equal(events[1].metadata.previousScore,0);
assert.equal(events.length,2);
forcedConflict = true;
assert.equal((await grade(9,row.updatedAt.toISOString())).status,409);
assert.equal(events.length,2);
assert.equal(row.score,8.5);
forcedConflict = false;
row.status="pending";
assert.equal((await grade(9)).status,404);
row.status="submitted";
row.assignment.maxMarks=null; // do not invent a legacy maximum
assert.equal((await grade(3.25)).status,200);
assert.equal(row.score,3.25);
const originalUrl = row.attachmentUrls[0];
const correction = [{attachmentIndex:0,marks:[{kind:"pen",points:[[20,30],[40,50]]},{kind:"tick",points:[[50,60]]},{kind:"comment",points:[[100,100]],text:"Good reasoning"}]}];
const beforeCorrectionVersion = row.updatedAt.toISOString();
for (const invalid of [
  [{attachmentIndex:11,marks:correction[0].marks}],
  [{attachmentIndex:0,marks:[{kind:"pen",points:[[-1,30],[40,50]]}]}],
  [{attachmentIndex:0,marks:[{kind:"comment",points:[[100,100]],text:"x".repeat(161)}]}],
  [correction[0], correction[0]],
]) assert.equal((await grade(5,beforeCorrectionVersion,invalid)).status,400);
row.attachmentUrls=["https://remote.invalid/asset.png"];
assert.equal((await grade(5,beforeCorrectionVersion,correction)).status,400);
row.attachmentUrls=["/api/tenants/school/seniors/media/wrong-owner.png"];
assert.equal((await grade(5,beforeCorrectionVersion,correction)).status,400);
row.attachmentUrls=[originalUrl];
assert.equal((await grade(5,beforeCorrectionVersion,correction)).status,200);
assert.deepEqual(row.corrections,correction);
assert.equal(row.attachmentUrls[0],originalUrl);
assert.equal((await grade(6,beforeCorrectionVersion,[])).status,409);
assert.deepEqual(row.corrections,correction);
row.tenantId="another-school";
assert.equal((await grade(1)).status,404);

const qr = load("src/app/api/tenants/[slug]/seniors/quiz-attempts/route.ts",common);
const quiz = (answers, quizVersion = firstTime.toISOString()) => qr.POST(req({quizId:"quiz-a",answers,quizVersion}),ctx);
assert.equal((await quiz({q1:99})).status,400);
assert.equal((await quiz({wrong:0})).status,400);
assert.equal((await quiz({q1:-2})).status,400);
assert.equal(attempts,0);
assert.equal((await qr.POST(req({quizId:"quiz-a",answers:{q1:1}}),ctx)).status,409); // known publication requires a version
const done = await quiz({q1:1,q2:-1}); assert.equal(done.status,200);
const {attempt} = await done.json();
assert.equal(attempt.score,1); assert.equal(attempt.maxScore,2);
klass="class-b"; assert.equal((await quiz({q1:1})).status,403); klass="class-a";
currentQuiz={ ...currentQuiz, questions:[{id:"q1",options:["a"],correctIndex:2}] };
assert.equal((await quiz({q1:0})).status,409);
assert.equal(attempts,1);
currentQuiz={ ...currentQuiz, publishedAt:new Date(+firstTime+1000), questions:[{id:"q1",options:["a","b"],correctIndex:0}] };
assert.equal((await quiz({q1:0})).status,409); // same ID, newer published revision
assert.equal(attempts,1);
assert.equal((await quiz({q1:0},currentQuiz.publishedAt.toISOString())).status,200);
assert.equal(attempts,2);
console.log("Assignment grade API: bounds, explicit zero, partial credit, stale revisions, audit, CAS, draft and tenant scope; quiz API: invalid answers, deterministic marks, class scope, corrupt key, required revision and immutable image corrections passed.");

const revision = currentQuiz.publishedAt.toISOString();
const key = randomUUID();
const keyed = (submissionKey=key, answers={q1:0}, quizVersion=revision) => qr.POST(req({quizId:"quiz-a",answers,quizVersion,submissionKey}),ctx);
const before = { attempts, progressWrites, quizEvents };
const first = await keyed();
assert.equal(first.status,200);
const firstBody = await first.json();
assert.equal(firstBody.replayed,false);
const duplicate = await keyed();
assert.equal(duplicate.status,200);
const duplicateBody = await duplicate.json();
assert.equal(duplicateBody.replayed,true);
assert.deepEqual(duplicateBody.attempt,firstBody.attempt);
assert.equal(attempts,before.attempts+1);
assert.equal(progressWrites,before.progressWrites+1);
assert.equal(quizEvents,before.quizEvents+1);
assert.equal((await keyed(key,{q1:1})).status,409);
assert.equal((await keyed(key,{q1:0},firstTime.toISOString())).status,409);
assert.equal((await keyed("malformed")).status,400);
klass="class-b"; assert.equal((await keyed()).status,403); klass="class-a";
studentId="peer"; const peer = await keyed(); assert.equal(peer.status,200);
assert.notEqual((await peer.json()).attempt.id, firstBody.attempt.id); studentId="s";
const retake = await keyed(randomUUID()); assert.equal(retake.status,200);
assert.notEqual((await retake.json()).attempt.id, firstBody.attempt.id);
raceOnce=true;
const race = await keyed(randomUUID()); assert.equal(race.status,200); assert.equal((await race.json()).replayed,true);
currentQuiz={...currentQuiz,publishedAt:new Date(+currentQuiz.publishedAt+1000)};
assert.equal((await keyed()).status,200); // a lost response survives a subsequent teacher republish
console.log("Quiz retry checks: exact response, one attempt/progress/event, malformed key, mismatched answers/version, authorization, peer isolation, intentional retake, modeled concurrent uniqueness conflict, republish passed.");
