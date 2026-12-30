// Actual Prisma + disposable loopback PostgreSQL; never a hosted DB.
// Run only after migrations in an empty test database, with
// SENIORS_ISOLATED_TEST_DB=1 and explicit loopback DATABASE_URL.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import ts from "typescript";
const url = new URL(process.env.DATABASE_URL || "postgresql://invalid");
if (process.env.SENIORS_ISOLATED_TEST_DB !== "1" || !["127.0.0.1","localhost"].includes(url.hostname)) throw new Error("Disposable local database only");
const prisma = new PrismaClient({adapter:new PrismaPg({connectionString:url.toString()})});
const fixtureId = "teacher-insight-" + randomUUID();
const tenant = fixtureId, otherTenant = fixtureId+"-other";
const id = s=>fixtureId+"-"+s;
const now = new Date();
let calls=0,prompt="",revoke=false;
function load(file,mocks={}){
  const source=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function("require","module","exports",source)((key)=>{
    assert.ok(Object.hasOwn(mocks,key),key);return mocks[key];
  },mod,mod.exports);
  return mod.exports;
}
const helper=load("src/infrastructure/seniors/teacher-subject-scope.ts");
const summary=load("src/shared/lib/doubt-summary.ts");
const app=load("src/application/seniors/teacher-doubt-summary.ts",{
  "@/infrastructure/database/prisma":{getPrismaClient:()=>prisma},
  "@/infrastructure/seniors/teacher-subject-scope":helper,
  "@/shared/lib/doubt-summary":summary,
  "@/infrastructure/ai/seniors-llm":{
    getSeniorsLlmConfig:()=>({provider:"synthetic"}),
    completeSeniorsChat:async turns=>{
      calls++;prompt=JSON.stringify(turns);
      if(revoke) await prisma.seniorsTeacherAssignment.deleteMany({where:{tenantId:tenant,teacherId:id("teacher")}});
      return '{"overview":"Review recurring questions.","confusions":[{"topicTitle":"T1","confusion":"Repeated activity","suggestion":"Check understanding."}]}';
    },
  },
});
const attendance=load("src/infrastructure/seniors/seniors-attendance.ts",{
  "next/cache":{unstable_cache:fn=>fn},
  "@/infrastructure/database/prisma":{getPrismaClient:()=>prisma},
  "@/infrastructure/seniors/seniors-dashboard-cache":{seniorsDashboardsTag:()=>"fixture"},
});
const originalFlag=process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
try{
  assert.equal(await prisma.tenant.count(),0,"Must use fresh empty disposable DB");
  await prisma.tenant.createMany({data:[{id:tenant,slug:tenant},{id:otherTenant,slug:otherTenant}]});
  for(const [name,userType,t] of [["teacher","teacher",tenant],["s1","student",tenant],["s2","student",tenant],["s3","student",tenant],["s4","student",tenant],["outsider","student",otherTenant]]){
    await prisma.platformUser.create({data:{id:id(name),tenantId:t,fullName:name,email:name+"@fixture.invalid",userType,joinedAt:now}});
  }
  for(const [name,t] of [["a",tenant],["b",tenant],["c",otherTenant]]) await prisma.seniorsClass.create({data:{id:id(name),tenantId:t,name:"Class "+name}});
  for(const [stu,cls,t] of [["s1","a",tenant],["s2","a",tenant],["s3","a",tenant],["s4","b",tenant],["outsider","c",otherTenant]]) await prisma.seniorsStudentProfile.create({data:{tenantId:t,classId:id(cls),studentId:id(stu)}});
  for(const [name,t] of [["year",tenant],["year-other",otherTenant]]) await prisma.seniorsAcademicYear.create({data:{id:id(name),tenantId:t,label:"Fixture year"}});
  for(const [sub,cls,t,y] of [["Math","a",tenant,"year"],["English","a",tenant,"year"],["Biology","b",tenant,"year"],["Outsider","c",otherTenant,"year-other"]]){
    await prisma.seniorsSubject.create({data:{id:id(sub),tenantId:t,classId:id(cls),name:sub}});
    await prisma.seniorsChapter.create({data:{id:id(sub+"-chapter"),tenantId:t,subjectId:id(sub),name:sub+" chapter"}});
    await prisma.seniorsTopic.create({data:{id:id(sub+"-topic"),tenantId:t,chapterId:id(sub+"-chapter"),academicYearId:id(y),slug:sub.toLowerCase(),title:sub+" topic"}});
  }
  const createAssignments=()=>prisma.seniorsTeacherAssignment.createMany({data:[{tenantId:tenant,teacherId:id("teacher"),classId:id("a"),subjectId:id("Math")},{tenantId:tenant,teacherId:id("teacher"),classId:id("b"),subjectId:id("Biology")}]});
  await createAssignments();
  const cases=[["s1","Math",tenant],["s2","Math",tenant],["s3","Math",tenant],["s1","English",tenant],["s1","Biology",tenant],["s4","Biology",tenant],["s1",null,tenant],["outsider","Outsider",otherTenant]];
  for(let i=0;i<cases.length;i++){
    const [stu,sub,t]=cases[i];
    const thread=await prisma.seniorsAiThread.create({data:{tenantId:t,studentId:id(stu),topicId:sub?id(sub+"-topic"):null,title:"PRIVATE THREAD TITLE"}});
    await prisma.seniorsAiMessage.create({data:{threadId:thread.id,role:"user",content:"PRIVATE_STUDENT_SECRET contact@fixture.invalid"}});
    if(i===0) await prisma.seniorsAiMessage.create({data:{threadId:thread.id,role:"assistant",content:"Assistant not counted"}});
  }
  delete process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
  const read= (options={})=>app.loadTeacherDoubtSummary(tenant,id("teacher"),options);
  const scoped=await read();
  assert.equal(scoped.totalQuestions,4);
  assert.equal(scoped.totalStudents,4);
  assert.deepEqual(scoped.topics.map(t=>t.topicTitle),["Math topic","Biology topic"]);
  assert.equal(calls,0);
  assert.ok(!JSON.stringify(scoped).includes("PRIVATE_STUDENT"));
  assert.equal((await read({classId:id("c")})).totalQuestions,0);
  console.log("PASS actual DB scope: wrong subject, wrong class, general, other tenant and assistant ignored");
  await prisma.seniorsTeacherAssignment.deleteMany({where:{tenantId:tenant,teacherId:id("teacher")}});
  assert.equal((await read()).totalQuestions,0);
  await createAssignments();
  await prisma.seniorsStudentProfile.update({where:{studentId:id("s3")},data:{classId:id("b")}});
  assert.equal((await read()).totalQuestions,3);
  await prisma.seniorsStudentProfile.update({where:{studentId:id("s3")},data:{classId:id("a")}});
  console.log("PASS actual DB grant revocation and student transfer take effect on next read");
  process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI="true";
  const ai=await read();
  assert.equal(ai.aiStatus,"used");
  assert.equal(calls,1);
  assert.ok(!prompt.includes("PRIVATE_STUDENT") && !prompt.includes("Math topic") && !prompt.includes("Biology topic") && !prompt.includes(tenant) && !prompt.includes("T2"));
  assert.equal(ai.ai.confusions[0].topicTitle,"Math topic");
  revoke=true;
  const revoked=await read();
  assert.equal(revoked.totalQuestions,0);
  assert.equal(revoked.ai,null);
  console.log("PASS actual DB provider boundary: synthetic aggregate-only payload and in-flight reassignment rejection");
  const statuses=["present","late","absent","holiday"];
  for(let i=0;i<statuses.length;i++) await prisma.seniorsAttendance.create({data:{tenantId:tenant,studentId:id("s1"),date:new Date(Date.UTC(2026,10,i+1)),status:statuses[i]}});
  const report=await attendance.loadStudentAttendanceSummary(tenant,id("s1"),new Date("2026-11-15"));
  const school=await attendance.loadSchoolAttendanceOverview(tenant,new Date("2026-11-15"));
  assert.equal(report.percent,67);
  assert.equal(school.classes.find(c=>c.id===id("a")).presentPercent,67);
  assert.equal(report.daysRecorded,4);
  console.log("PASS actual DB attendance: holidays excluded from percentage while recorded dates retained");
} finally {
  if(originalFlag===undefined) delete process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI;
  else process.env.SENIORS_ENABLE_TEACHER_DOUBT_SUMMARY_AI=originalFlag;
  await prisma.tenant.deleteMany({where:{id:{in:[tenant,otherTenant]}}});
  await prisma.$disconnect();
}
