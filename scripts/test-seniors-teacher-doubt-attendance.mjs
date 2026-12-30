import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, mocks = {}) {
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", outputText)((id) => {
    assert.ok(Object.hasOwn(mocks, id), `Unexpected import ${id}`);
    return mocks[id];
  }, mod, mod.exports);
  return mod.exports;
}

const summaryHelper = load("src/shared/lib/doubt-summary.ts");
const topicHelper = load("src/infrastructure/seniors/teacher-subject-scope.ts");
const classA = { id: "a", name: "Class A", section: "", sortOrder: 1, tenantId: "school" };
const classB = { id: "b", name: "Class B", section: "", sortOrder: 2, tenantId: "school" };
function assignment(cls, subjectId, name) {
  return { classId: cls.id, subjectId, class: cls, subject: { id: subjectId, classId: cls.id, name, tenantId: "school" } };
}
const allowed = assignment(classA, "math-a", "Math");
const other = assignment(classB, "bio-b", "Biology");
function message(studentId, classId, subjectId, subjectName, topicTitle) {
  return { content: "MY_PRIVATE_QUESTION contact student@example.invalid", createdAt: new Date(), role: "user",
    thread: { tenantId: "school", studentId, topic: subjectId ? { id: subjectId + "-topic", title: topicTitle, tenantId: "school",
      chapter: { tenantId: "school", subject: { id: subjectId, classId, name: subjectName, tenantId: "school" } } } : null } };
}
const messages = [
  message("s1", "a", "math-a", "Math", "Fractions"),
  message("s2", "a", "math-a", "Math", "Fractions"),
  message("s3", "a", "math-a", "Math", "Fractions"),
  message("s1", "a", "english-a", "English", "PRIVATE OTHER SUBJECT"),
  message("s1", "b", "bio-b", "Biology", "PRIVATE WRONG CLASS"),
  message("s4", "b", "bio-b", "Biology", "Cells"),
  message("s1", "a", null, "", "PRIVATE GENERAL"),
];
let assignments = [allowed, other];
let profiles = [{studentId:"s1",classId:"a"},{studentId:"s2",classId:"a"},{studentId:"s3",classId:"a"},{studentId:"s4",classId:"b"}];
let providerCalls = 0;
let providerPrompt = "";
let revokeOnProvider = false;
let lastSelect = null;
function matchesTopic(topic, condition) {
  if (!topic) return false;
  return condition.chapter.subject.OR.some(pair => topic.chapter.subject.id === pair.id && topic.chapter.subject.classId === pair.classId);
}
const db = {
  seniorsTeacherAssignment: { findMany: async () => assignments },
  seniorsStudentProfile: { findMany: async ({where}) =>
    profiles.filter(p => where.classId.in.includes(p.classId)).map(p=>({ ...p })) },
  seniorsAiMessage: { findMany: async ({where, select, take}) => {
    lastSelect = select;
    let rows = messages.filter(m => where.OR
      ? where.OR.some(({thread}) => thread.studentId.in.includes(m.thread.studentId) && matchesTopic(m.thread.topic, thread.topic))
      : where.thread.studentId.in.includes(m.thread.studentId));
    return rows.slice(0,take).map(m => select.content ? m : ({thread:m.thread}));
  }},
  $transaction: async (fn) => fn(db),
};
const app = load("src/application/seniors/teacher-doubt-summary.ts", {
  "@/infrastructure/database/prisma": { getPrismaClient: () => db },
  "@/infrastructure/seniors/teacher-subject-scope": topicHelper,
  "@/infrastructure/ai/seniors-llm": {
    getSeniorsLlmConfig: () => ({ provider: "synthetic" }),
    completeSeniorsChat: async (turns) => {
      providerCalls++;
      providerPrompt = JSON.stringify(turns);
      if (revokeOnProvider) assignments = [];
      return '{"overview":"Focus on recurring needs.","confusions":[{"topicTitle":"T1","confusion":"Repeat questions","suggestion":"Review examples."}]}';
    },
  },
  "@/shared/lib/doubt-summary": summaryHelper,
});
const loadSummary = app.loadTeacherDoubtSummary;
const originalFlag = process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
delete process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
const cases = [];
function test(name, fn) { cases.push([name, fn]); }
test("doubt scope excludes wrong subject, wrong class and unassigned general chat", async () => {
  assignments = [allowed, other];
  const result = await loadSummary("school","teacher-scope",{useAi:false});
  assert.equal(result.totalQuestions,4);
  assert.deepEqual(result.topics.map(t=>t.topicTitle),["Fractions","Cells"]);
  assert.ok(!lastSelect.content,"Do not select private question text");
  assert.ok(!JSON.stringify(result).includes("MY_PRIVATE_QUESTION"));
});
test("authorization loss cannot reuse cached class summary", async () => {
  assignments = [allowed];
  const first = await loadSummary("school","teacher-revoked",{useAi:false});
  assert.ok(first.totalQuestions>0);
  assignments = [];
  const second = await loadSummary("school","teacher-revoked",{useAi:false});
  assert.equal(second.totalQuestions,0);
  assert.deepEqual(second.classes,[]);
});
test("invalid class selection does not broaden scope", async () => {
  assignments = [allowed];
  const summary = await loadSummary("school","teacher-wrong-class",{classId:"foreign",useAi:false});
  assert.equal(summary.totalQuestions,0);
});
test("student text is neither returned nor sent to external provider; gate defaults off", async () => {
  assignments = [allowed];
  providerCalls=0;
  const result = await loadSummary("school","teacher-provider-default");
  assert.equal(providerCalls,0);
  assert.equal(result.aiStatus,"skipped");
  assert.ok(!JSON.stringify(result).includes("MY_PRIVATE_QUESTION"));
});
test("explicit opt-in provider receives aggregate numbers only; sparse group excluded", async () => {
  assignments = [allowed,other];
  providerCalls=0;
  process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI="true";
  const result = await loadSummary("school","teacher-provider-enabled");
  assert.equal(providerCalls,1);
  assert.equal(result.aiStatus,"used");
  assert.ok(!providerPrompt.includes("MY_PRIVATE_QUESTION"));
  assert.ok(!providerPrompt.includes("Fractions"));
  assert.ok(!providerPrompt.includes("Cells"));
  assert.ok(!providerPrompt.includes("student@example.invalid"));
  assert.ok(!providerPrompt.includes("school"));
  assert.ok(!providerPrompt.includes("T2"));
  assert.equal(result.ai.confusions[0].topicTitle,"Fractions");
  assignments=[allowed,other];
  revokeOnProvider = true;
  const revoked = await loadSummary("school","teacher-provider-revoke");
  assert.equal(revoked.totalQuestions,0);
  assert.equal(revoked.ai,null);
  revokeOnProvider = false;
  delete process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
});
test("holiday does not penalize student or school percentages; late counts present", async () => {
  const attendanceRecords = ["present","late","absent","holiday"].map((status,index)=>({
    id:"r"+index, studentId:"s1", date:new Date(Date.UTC(2026,10,index+1)), status, note:"",
  }));
  const attendanceDb = {
    seniorsAttendance:{findMany:async()=>attendanceRecords},
    seniorsClass:{findMany:async()=>[{id:"a",name:"A",section:"",_count:{students:1}}]},
    seniorsStudentProfile:{findMany:async()=>[{studentId:"s1",classId:"a"}]},
  };
  const attendance=load("src/infrastructure/seniors/seniors-attendance.ts", {
    "next/cache":{unstable_cache:fn=>fn},
    "@/infrastructure/database/prisma":{getPrismaClient:()=>attendanceDb},
    "@/infrastructure/seniors/seniors-dashboard-cache":{seniorsDashboardsTag:()=>"fixture"},
  });
  const student=await attendance.loadStudentAttendanceSummary("school","s1",new Date("2026-11-15"));
  const school=await attendance.loadSchoolAttendanceOverview("school",new Date("2026-11-15"));
  assert.equal(student.percent,67);
  assert.equal(student.daysRecorded,4);
  assert.equal(student.daysPresent,2);
  assert.equal(school.classes[0].presentPercent,67);
  assert.equal(school.classes[0].daysRecorded,4);
});
let failures=0;
for(const [name,fn] of cases){
  try { await fn(); console.log("PASS",name); } catch(e){ failures++; console.error("FAIL",name,e.message); }
}
if(originalFlag===undefined) delete process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
else process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI=originalFlag;
if(failures) process.exitCode=1;
