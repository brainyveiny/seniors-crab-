/** Real PostgreSQL + Prisma concurrency regression. Fresh loopback DB only. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import ts from "typescript";

assert.equal(process.env.SENIORS_ISOLATED_TEST_DB, "1");
const url = new URL(process.env.DATABASE_URL || "");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(new URL(process.env.DIRECT_URL || "").href, url.href);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });

function load(file, deps) {
  const output = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", output)((key) => {
    assert.ok(Object.hasOwn(deps, key), key);
    return deps[key];
  }, exports);
  return exports;
}

const services = load("src/infrastructure/seniors/seniors-parent-services.ts", {
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "next/cache": { revalidateTag: () => {} },
  "@/infrastructure/seniors/seniors-dashboard-cache": { seniorsDashboardsTag: (t) => t },
  "@/shared/lib/html-sanitize": {},
});
let tenants = [];
try {
  assert.equal(await prisma.tenant.count(), 0, "fresh empty database required");
  const a = await prisma.tenant.create({data:{slug:"parent-service-fixture-a"}}),
    b = await prisma.tenant.create({data:{slug:"parent-service-fixture-b"}});
  tenants = [a.id,b.id];
  const tenantId = a.id, parentId = "parent-a", studentId = "student-a";
  for (const [id,t,role] of [[parentId,a.id,"parent"],["parent-b",a.id,"parent"],[studentId,a.id,"student"],
      ["foreign-student",b.id,"student"]]) {
    await prisma.platformUser.create({data:{id,tenantId:t,userType:role,fullName:id,email:id+"@fixture.test",joinedAt:new Date()}});
  }
  await prisma.seniorsParentChild.createMany({data:[
    {tenantId,parentId,studentId},{tenantId,parentId:"parent-b",studentId},
    // Deliberately inconsistent fixture proves extra role/tenant relation validation.
    {tenantId,parentId,studentId:"foreign-student"},
  ]});
  const route = await prisma.seniorsTransportRoute.create({data:{tenantId,name:"Route A"}});
  const catalog = await prisma.seniorsServiceCatalog.create({data:{tenantId,type:"uniform",title:"Fixture catalog",items:[
    {id:"shirt",name:"Shirt",price:120,sizes:["M"]},{id:"book",name:"Book",price:20},
  ]}});
  const who = {tenantId,parentId,studentId};
  const leave = {...who,fromDate:new Date("2027-01-04"),toDate:new Date("2027-01-05"),reason:"Fixture request"};
  const transport = {...who,routeId:route.id,stopName:"Stop A",note:"Fixture note"};
  const selection = {...who,type:"uniform",catalogId:catalog.id,selections:[
    {itemId:"shirt",qty:2,size:"M",name:"wrong",price:0},
    {itemId:"book",qty:1,name:"wrong",price:0},
  ]};
  for (const [label, submit, payload, model] of [
    ["leave",services.submitLeaveRequest,leave,prisma.seniorsLeaveRequest],
    ["transport",services.submitTransportUpdateRequest,transport,prisma.seniorsTransportUpdateRequest],
    ["catalog",services.submitCatalogSelection,selection,prisma.seniorsServiceSelection],
  ]) {
    const results = await Promise.all(Array.from({length:5},(_,n)=>submit(
      label==="catalog"&&n%2 ? {...payload,selections:[...payload.selections].reverse()} : payload
    )));
    assert.equal(new Set(results.map(r=>r.id)).size,1);
    assert.equal(await model.count({where:who}),1);
    if (label==="catalog") assert.equal(results[0].totalAmount,260);
    await assert.rejects(submit({...payload,studentId:"foreign-student"}), e=>e.statusCode===403);
    console.log("PASS: five concurrent",label,"retries one durable row; inconsistent cross-tenant child denied");
  }
  await services.submitTransportUpdateRequest({...transport,parentId:"parent-b",note:"other linked guardian"});
  const view = await services.loadParentTransportData(tenantId,studentId,parentId);
  assert.equal(view.updateRequests.length,1);
  assert.equal(view.updateRequests[0].note,"Fixture note");
  console.log("PASS: actual rows from second linked guardian excluded from transport request history");
  await prisma.seniorsParentChild.deleteMany({where:who});
  for(const [submit,payload] of [[services.submitLeaveRequest,leave],[services.submitTransportUpdateRequest,transport],[services.submitCatalogSelection,selection]]) {
    await assert.rejects(submit(payload),e=>e.statusCode===403);
  }
  console.log("PASS: unlink denies all three exact request replays");
  await prisma.seniorsParentChild.create({data:who});
  let releaseDelete, deleted;
  const deleteHeld = new Promise((resolve)=>{deleted=resolve;});
  const deleteAllowed = new Promise((resolve)=>{releaseDelete=resolve;});
  const removing = prisma.$transaction(async (tx)=>{
    await tx.seniorsParentChild.deleteMany({where:who});
    deleted();
    await deleteAllowed;
  });
  await deleteHeld;
  // Request handlers begin while the unlink is uncommitted. They cannot
  // authorize against an old snapshot; they wait on the guardian link.
  let settled = 0;
  const attempts = [[services.submitLeaveRequest,leave],[services.submitTransportUpdateRequest,transport],[services.submitCatalogSelection,selection]]
    .map(([submit,payload])=>submit(payload).then(()=>{settled++;return 200},e=>{settled++;return e.statusCode}));
  try {
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(settled,0,"requests must wait for held unlink");
  } finally { releaseDelete(); }
  await removing;
  assert.deepEqual(await Promise.all(attempts),[403,403,403]);
  console.log("PASS: concurrent uncommitted unlink blocks and denies all queued requests");
  // Distinct request remains valid, and once school resolves a request a later
  // identical request remains possible; this is pending-request dedupe only.
  const other = {...transport,parentId:"parent-b"};
  const prior = await services.submitTransportUpdateRequest(other);
  await prisma.seniorsTransportUpdateRequest.update({where:{id:prior.id},data:{status:"approved"}});
  const fresh = await services.submitTransportUpdateRequest(other);
  assert.notEqual(fresh.id,prior.id);
  console.log("PASS: later request after school resolution is not silently discarded");
} finally {
  if (tenants.length) await prisma.tenant.deleteMany({where:{id:{in:tenants}}});
  await prisma.$disconnect();
}
