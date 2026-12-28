import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
const nativeRequire = createRequire(import.meta.url);
function load(path, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (key) => Object.hasOwn(dependencies, key) ? dependencies[key] : nativeRequire(key),
    result, result.exports,
  );
  return result.exports;
}
const crypto = load("src/infrastructure/seniors/scheduled-material-crypto.ts");
const pdf = Buffer.from("%PDF-1.4\nSynthetic question: 1 + 1?\n%%EOF");
const sealed = crypto.sealScheduledPdf(pdf);
assert.notDeepEqual(sealed.ciphertext.subarray(0, pdf.length), pdf);
assert.equal(sealed.ciphertext.length, pdf.length + 16);
assert.deepEqual(crypto.openScheduledPdf(sealed), pdf);
assert.notDeepEqual(crypto.sealScheduledPdf(pdf).key, sealed.key);
assert.throws(() => crypto.openScheduledPdf({ ...sealed, id: "different" }));
assert.throws(() => crypto.openScheduledPdf({ ...sealed, ciphertext: Uint8Array.from(sealed.ciphertext, (x) => x ^ 1) }));
assert.throws(() => crypto.sealScheduledPdf(Buffer.from("<html>bad</html>")));
assert.throws(() => crypto.sealScheduledPdf(Buffer.alloc(2097153)));
const day = 86400000;
const now = Date.now();
const record = { ...sealed, topicId: "topic", title: "Exam A", kind: "question_paper", releaseAt: new Date(now+3600000), closeAt: new Date(now+7200000), revokedAt: null, fileName: "question-paper.pdf", createdById: "teacher" };
assert.equal(crypto.scheduledWindow(record, new Date(now-day*2)), "scheduled");
assert.equal(crypto.scheduledWindow(record, new Date(now)), "prefetch");
assert.equal(crypto.scheduledWindow(record, record.releaseAt), "released");
assert.equal(crypto.scheduledWindow(record, record.closeAt), "closed");
assert.equal(crypto.scheduledWindow({ ...record, revokedAt: new Date() }), "closed");
assert.equal(crypto.scheduledWindow({ ...record, kind: "note" }, new Date(now-2*day)), "prefetch");

let student = "student", classId = "class-a", tenantId = "tenant-a", teacher = "teacher", currentYear = true;
let authorized = true, limited = false;
let rows = [record];
function projection(row, select) { return Object.fromEntries(Object.keys(select).map((k) => [k,row[k]])); }
const prisma = {
  seniorsStudentProfile: { findFirst: async () => classId === null ? null : { classId } },
  seniorsTopic: { findFirst: async ({ where }) => where.id === "topic" && where.tenantId === "tenant-a" && currentYear ? { id:"topic" }:null },
  seniorsScheduledMaterial: {
    findMany: async ({ where, select }) => {
      if (where.topic?.academicYear) {
        assert.equal(where.topic.chapter.subject.class.students.some.studentId, student);
        if (where.topic.tenantId !== "tenant-a" || classId !== "class-a" || !currentYear) return [];
      }
      return rows.filter(r => !r.revokedAt).map(r => projection(r,select));
    },
    findFirst: async ({ where, select }) => {
      if (where.topic?.academicYear) {
        assert.equal(where.topic.chapter.subject.class.students.some.studentId, student);
        if (where.topic.tenantId !== "tenant-a" || classId !== "class-a" || !currentYear) return null;
      } else if (where.topic?.tenantId !== "tenant-a") return null;
      const row = rows.find(r => r.id === where.id && !r.revokedAt && (!where.topicId || r.topicId === where.topicId) && (!where.kind || where.kind === r.kind) && (!where.createdById || where.createdById === r.createdById) &&
        (!where.releaseAt || r.releaseAt <= where.releaseAt.lte) && (!where.OR || !r.closeAt || r.closeAt > where.OR[1].closeAt.gt));
      return row ? (select ? projection(row,select) : row) : null;
    },
    create: async ({ data, select }) => { rows.push(data); return projection(data,select); },
    updateMany: async ({ where, data }) => {
      const row = rows.find(r => r.id === where.id && r.createdById === teacher && !r.revokedAt && where.topic.tenantId === "tenant-a");
      if (!row) return { count:0 };
      Object.assign(row,data); return { count:1 };
    },
  },
};
const deps = {
  "next/server": { NextResponse: Response },
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireStudentApi: async () => authorized ? { tenantId, session: { userId:student } } : Response.json({}, { status:401 }),
    requireTeacherApi: async () => authorized ? { tenantId, session: { userId:teacher } } : Response.json({}, { status:401 }),
    isApiError: a => a instanceof Response,
    getFreshTeacherAssignmentScope: async () => ({ pairs:[{ classId:"class-a", subjectId:"subject" }] }),
  },
  "@/infrastructure/seniors/teacher-subject-scope": { teacherTopicWhere: (tenantId) => ({ tenantId }) },
  "@/infrastructure/seniors/rate-limit": { enforceDistributedRateLimit: async () => limited ? Response.json({}, { status:429 }) : null },
  "@/infrastructure/seniors/scheduled-material-crypto": crypto,
};
const studentRoute = load("src/app/api/tenants/[slug]/seniors/student/scheduled-materials/route.ts",deps);
const teacherRoute = load("src/app/api/tenants/[slug]/seniors/scheduled-materials/route.ts",deps);
const ctx = { params:Promise.resolve({ slug:"synthetic" }) };
function studentReq(action, id=record.id) {
  return studentRoute.GET({ nextUrl:new URL("http://test/?"+new URLSearchParams({ action, id, topicId:"topic" })) },ctx);
}
function teacherReq(fields, bytes = pdf) {
  const form = new FormData();
  for (const [k,v] of Object.entries(fields)) form.set(k,v);
  if (bytes) form.set("file",new File([bytes],"test.pdf",{ type:"application/pdf" }));
  return teacherRoute.POST(new Request("http://test/",{ method:"POST",body:form }),ctx);
}
process.env.SENIORS_ENABLE_SCHEDULED_MATERIALS = "false";
assert.equal((await studentReq("list")).status,404);
process.env.SENIORS_ENABLE_SCHEDULED_MATERIALS = "true";
authorized=false; assert.equal((await studentReq("pack")).status,401); authorized=true;
let res=await studentReq("list"); assert.equal(res.status,200); assert.match(res.headers.get("cache-control"),/no-store/);
let body=await res.json(); assert.equal(body.materials[0].state,"prefetch"); assert.ok(!("key" in body.materials[0])); assert.ok(!("ciphertext" in body.materials[0]));
res=await studentReq("pack"); assert.equal(res.status,200); body=await res.json(); assert.ok(!("key" in body)); assert.ok(!JSON.stringify(body).includes("Synthetic question")); const pack=body;
assert.equal((await studentReq("unlock")).status,403);
tenantId="tenant-b"; assert.equal((await studentReq("pack")).status,404); tenantId="tenant-a";
classId="class-b"; assert.equal((await studentReq("pack")).status,404); classId=null; assert.equal((await studentReq("pack")).status,404); classId="class-a";
currentYear=false; assert.equal((await studentReq("pack")).status,404); currentYear=true;
limited=true; assert.equal((await studentReq("pack")).status,429); limited=false;
record.releaseAt=new Date(now-1000); res=await studentReq("unlock"); assert.equal(res.status,200); body=await res.json();
const webKey=await globalThis.crypto.subtle.importKey("raw",Buffer.from(body.key,"base64"),"AES-GCM",false,["decrypt"]);
const decrypted=await globalThis.crypto.subtle.decrypt({ name:"AES-GCM", iv:Buffer.from(pack.iv,"base64"), additionalData:new TextEncoder().encode(pack.id),tagLength:128 },webKey,Buffer.from(pack.ciphertext,"base64"));
assert.deepEqual(Buffer.from(decrypted),pdf);
record.closeAt=new Date(now-1); assert.equal((await studentReq("unlock")).status,410);
record.closeAt=new Date(now+day); record.revokedAt=new Date(); assert.equal((await studentReq("unlock")).status,404); record.revokedAt=null;
const note = { topicId:"topic",kind:"note",title:"Saved note",releaseAt:new Date(now+day).toISOString() };
res=await teacherReq(note); assert.equal(res.status,201); body=await res.json(); assert.ok(!("key" in body.material)); const noteId=body.material.id;
res=await teacherReq({ ...note,title:"Next year note",reuseNoteId:noteId },null); assert.equal(res.status,201); body=await res.json(); assert.notEqual(body.material.id,noteId); assert.notDeepEqual(rows.at(-1).key,rows.at(-2).key); assert.deepEqual(crypto.openScheduledPdf(rows.at(-1)),pdf);
assert.equal((await teacherReq({ ...note,kind:"question_paper",reuseNoteId:noteId,closeAt:new Date(now+2*day).toISOString() },null)).status,400);
assert.equal((await teacherReq({ ...note,kind:"question_paper" })).status,400);
assert.equal((await teacherReq({ ...note,releaseAt:new Date(now-1000).toISOString() })).status,400);
assert.equal((await teacherReq({ ...note,releaseAt:"2027-02-30T09:00:00Z" })).status,400);
assert.equal((await teacherReq(note,Buffer.from("<html>bad</html>"))).status,400);
teacher="teacher2"; assert.equal((await teacherReq({ ...note,reuseNoteId:noteId },null)).status,404); teacher="teacher";
assert.equal((await teacherReq({ action:"withdraw",id:noteId },null)).status,200);
assert.equal((await teacherReq({ ...note,reuseNoteId:noteId },null)).status,404);
console.log("PASS scheduled PDF crypto, time windows, server release, student class/year/tenant isolation, rate limits, reuse, withdrawal and Web Crypto interoperability");
