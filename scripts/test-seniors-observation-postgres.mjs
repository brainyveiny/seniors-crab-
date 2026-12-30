// Actual disposable PostgreSQL; no hosted database or real student data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import ts from "typescript";
const url=new URL(process.env.DATABASE_URL || "postgresql://invalid");
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB,"1");
assert.equal(url.hostname,"127.0.0.1");
const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString()})});
function load(file,mocks={}) {
  const {outputText}=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const mod={exports:{}};
  new Function("require","module","exports",outputText)(key=>{
    assert.ok(Object.hasOwn(mocks,key),key); return mocks[key];
  },mod,mod.exports);
  return mod.exports;
}
const app=load(process.env.OBSERVATIONS_BASELINE || "src/infrastructure/seniors/seniors-observations.ts",{
  "@/infrastructure/database/prisma":{getPrismaClient:()=>prisma},
  "@/infrastructure/seniors/seniors-optional-table":load("src/infrastructure/seniors/seniors-optional-table.ts"),
});
const tenant="observations-"+randomUUID(), id=x=>tenant+"-"+x;
const teacher={id:id("teacher"),name:"Fixture teacher"};
const other={id:id("other"),name:"Fixture other teacher"};
const input=(student,subject="Math")=>({studentId:id(student),body:"Synthetic observation",kind:"note",subjectName:subject});
const rejectsStatus=(fn,status)=>assert.rejects(fn,error=>error.status===status);
try {
  assert.equal(await prisma.tenant.count(),0,"Fresh fixture DB only");
  await prisma.tenant.create({data:{id:tenant,slug:tenant}});
  for(const [u,role] of [["teacher","teacher"],["other","teacher"],["parent","parent"],["parent2","parent"],["s1","student"],["s2","student"]]) {
    await prisma.platformUser.create({data:{id:id(u),tenantId:tenant,userType:role,fullName:u,email:u+"@fixture.invalid",joinedAt:new Date()}});
  }
  for(const cls of ["a","b"]) await prisma.seniorsClass.create({data:{id:id(cls),tenantId:tenant,name:cls}});
  for(const [s,cls] of [["s1","a"],["s2","b"]]) await prisma.seniorsStudentProfile.create({data:{studentId:id(s),classId:id(cls),tenantId:tenant}});
  for(const [name,cls] of [["Math","a"],["English","a"],["Biology","b"]]) await prisma.seniorsSubject.create({data:{id:id(name),tenantId:tenant,name,classId:id(cls)}});
  await prisma.seniorsTeacherAssignment.createMany({data:[
    {tenantId:tenant,teacherId:teacher.id,classId:id("a"),subjectId:id("Math")},
    {tenantId:tenant,teacherId:other.id,classId:id("b"),subjectId:id("Biology")},
  ]});
  await prisma.seniorsParentChild.create({data:{tenantId:tenant,parentId:id("parent"),studentId:id("s1")}});
  const good=await app.createTeacherObservation(tenant,teacher,input("s1"));
  const outside=await app.createTeacherObservation(tenant,other,input("s2","Biology"));
  assert.deepEqual((await app.listTeacherObservations(tenant,teacher.id,[id("s1"),id("s2")])).map(x=>x.id),[good.id]);
  console.log("PASS forged student IDs cannot expose other class notes");
  await rejectsStatus(()=>app.createTeacherObservation(tenant,teacher,input("s1","English")),403);
  await rejectsStatus(()=>app.createTeacherObservation(tenant,teacher,input("s2","Biology")),403);
  await rejectsStatus(()=>app.createTeacherObservation(tenant,teacher,{...input("s1"),kind:"nonsense"}),400);
  await rejectsStatus(()=>app.createTeacherObservation(tenant,teacher,null),400);
  assert.equal((await app.createTeacherObservation(tenant,teacher,input("s1",""))).subjectName,"");
  console.log("PASS only assigned class/subject and valid observation inputs; General retained");
  await rejectsStatus(()=>app.deleteTeacherObservation(tenant,teacher.id,outside.id),404);
  await prisma.seniorsTeacherAssignment.deleteMany({where:{tenantId:tenant,teacherId:teacher.id}});
  await prisma.seniorsTeacherAssignment.create({data:{tenantId:tenant,teacherId:teacher.id,classId:id("a"),subjectId:id("Biology")}});
  assert.equal((await app.loadTeacherObservationRoster(tenant,teacher.id)).students.length,0);
  assert.equal((await app.listTeacherObservations(tenant,teacher.id,[id("s1")])).length,0);
  await rejectsStatus(()=>app.createTeacherObservation(tenant,teacher,input("s1","")),403);
  await rejectsStatus(()=>app.deleteTeacherObservation(tenant,teacher.id,good.id),404);
  console.log("PASS revoked and malformed assignments cannot read, write or delete old notes");
  assert.equal((await app.listObservationsForParent(tenant,id("parent"),id("s1"))).length,2);
  assert.equal((await app.listObservationsForParent(tenant,id("parent"),id("s2"))).length,0);
  assert.equal((await app.listObservationsForParent(tenant,id("parent2"),id("s1"))).length,0);
  await prisma.seniorsParentChild.deleteMany({where:{tenantId:tenant,parentId:id("parent")}});
  assert.equal((await app.listObservationsForParent(tenant,id("parent"),id("s1"))).length,0);
  console.log("PASS parent only sees linked child's observations, unlink revokes access");
} finally {
  await prisma.tenant.deleteMany({where:{id:tenant}});
  await prisma.$disconnect();
}
