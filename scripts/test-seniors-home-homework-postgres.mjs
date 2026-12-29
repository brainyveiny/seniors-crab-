/** Fresh disposable PostgreSQL only. Compare the Home projection to full Classwork. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import ts from "typescript";

const url = new URL(process.env.DATABASE_URL || "");
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB, "1");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(new URL(process.env.DIRECT_URL || "").href, url.href);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
function load(file, dependencies) {
  const output = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", output)((key) => {
    assert.ok(Object.hasOwn(dependencies, key), key);
    return dependencies[key];
  }, exports);
  return exports;
}
const logic = load("src/application/seniors/continue-learning.ts", {});
const repo = load("src/infrastructure/seniors/seniors-repository.ts", {
  react: { cache: (fn) => fn },
  "next/cache": { unstable_cache: (fn) => fn },
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "@/application/seniors/continue-learning": logic,
  "@/domain/seniors/types": {},
  "@/domain/seniors/timetable-utils": {},
  "@/infrastructure/seniors/seniors-dashboard-cache": { seniorsDashboardsTag: (id) => id },
  "@/infrastructure/seniors/seniors-timetable": {},
});
const prefix = "synthetic-home-" + randomUUID();
let tenants = [];
try {
  assert.equal(await prisma.tenant.count(), 0, "Fresh empty DB required");
  const a = await prisma.tenant.create({ data: { slug: prefix + "-a" } });
  tenants.push(a.id);
  const b = await prisma.tenant.create({ data: { slug: prefix + "-b" } });
  tenants.push(b.id);
  const tenantId = a.id, studentId = prefix + "-student";
  const [year, oldYear, archivedYear, otherYear, cls, otherClass] = await Promise.all([
    prisma.seniorsAcademicYear.create({ data: { tenantId, label: "current" } }),
    prisma.seniorsAcademicYear.create({ data: { tenantId, label: "old", isActive: false } }),
    prisma.seniorsAcademicYear.create({ data: { tenantId, label: "archived", isArchived: true } }),
    prisma.seniorsAcademicYear.create({ data: { tenantId: b.id, label: "other" } }),
    prisma.seniorsClass.create({ data: { tenantId, name: "Class A" } }),
    prisma.seniorsClass.create({ data: { tenantId, name: "Class B" } }),
  ]);
  const date = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000);
  const assignments = [], submissions = [];
  function add(label, day, options = {}) {
    const { tid = tenantId, y = year.id, c = cls.id, status, gradedAt = date(day + 1), sid = studentId, subTenant = tid } = options;
    const id = prefix + "-" + label;
    assignments.push({ id, tenantId: tid, academicYearId: y, targetClassId: c, title: label,
      subjectName: "Fixture maths", chapterName: "Fractions", dueAt: date(day), questionCount: 2,
      description: "teacher body ".repeat(300), attachmentUrls: ["private-fixture"] });
    if (status) submissions.push({ tenantId: subTenant, assignmentId: id, studentId: sid, status,
      score: status === "graded" ? 7 : null, gradedAt: status === "graded" ? gradedAt : null,
      answerText: "student body ".repeat(300), feedback: "teacher feedback ".repeat(300),
      attachmentUrls: ["private-submission"] });
  }
  for (let i=0; i<60; i++) {
    add("old-"+i, i, { y: oldYear.id });
    add("graded-"+i, i+60, { status:"graded", gradedAt: i === 59 ? null : date(100 + Math.floor(i/2)) });
    add("submitted-"+i, i+120, { status:"submitted" });
  }
  for (let i=0; i<8; i++) add("open-"+i, 200+i, { status:i===0?"pending":undefined, c:i===1?null:cls.id });
  add("peer-completed", 198, { status:"submitted", sid:prefix+"-peer" });
  add("other-class", 1, { c:otherClass.id, status:"graded" });
  add("other-tenant", 1, { tid:b.id, y:otherYear.id, c:null, status:"graded" });
  add("archived", 1, { y:archivedYear.id, status:"graded" });
  add("wrong-submission-tenant", 199, { status:"graded", subTenant:b.id });
  await prisma.seniorsAssignment.createMany({data:assignments});
  await prisma.seniorsAssignmentSubmission.createMany({data:submissions});
  const full = await repo.loadStudentHomeworkForClass(tenantId, studentId, cls.id, {includeSubmitted:true,currentYearOnly:true});
  const expectedOpen = full.filter(h=>!["submitted","graded"].includes(h.submissionStatus)).slice(0,5);
  const expectedGraded = full.filter(h=>h.submissionStatus==="graded").sort((a,b)=>(b.gradedAt?new Date(b.gradedAt).getTime():0)-(a.gradedAt?new Date(a.gradedAt).getTime():0)).slice(0,5);
  const result = await repo.loadStudentHomeHomework(tenantId,studentId,cls.id);
  assert.equal(full.length,130,"Classwork remains complete");
  assert.deepEqual(result.homework.map(h=>h.id),expectedOpen.map(h=>h.id));
  assert.deepEqual(result.homeworkReturned.map(h=>[h.id,h.score,h.feedback]),expectedGraded.map(h=>[h.id,h.score,h.feedback]));
  const keys = ["id","title","subjectName","chapterName","dueAt","questionCount","status","score","feedback"];
  for (const item of [...result.homework,...result.homeworkReturned]) assert.ok(Object.keys(item).every(k=>keys.includes(k)));
  assert.ok(result.homework.every(h=>!("feedback" in h)));
  const notAssigned = await repo.loadStudentHomeHomework(tenantId,studentId,null);
  assert.deepEqual(notAssigned.homework.map(h=>h.title),["open-1"]);
  assert.equal(notAssigned.homeworkReturned.length,0);
  const href = id=>"/homework/"+id;
  const baseline = logic.resolveContinueLearning({homework:expectedOpen,exams:[],topics:[],homeworkHref:href,topicHref:href,examPrepHref:"/exam-prep"});
  assert.deepEqual(logic.resolveContinueLearning({homework:result.homework,exams:[],topics:[],homeworkHref:href,topicHref:href,examPrepHref:"/exam-prep"}),baseline);
  const size = x=>Buffer.byteLength(JSON.stringify(x));
  console.log("PASS: exact Home cards/overdue priority with 60 archived, 120 completed, cross-tenant/class/peer, null grade timestamps and ties; unassigned scope; private answers/attachments absent; own graded feedback preserved.");
  console.log("Serialized full Classwork fixture bytes:",size(full),"Home-only card bytes:",size(result),"(not an end-to-end speed measurement).");
} finally {
  if (tenants.length) await prisma.tenant.deleteMany({where:{id:{in:tenants}}});
  await prisma.$disconnect();
}
