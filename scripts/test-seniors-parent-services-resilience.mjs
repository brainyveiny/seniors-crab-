/**
 * Source-level regression of real parent server loaders, route, and JSX expressions
 * with synthetic Prisma/React fixtures, no database or external services.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(path, deps = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (id) => { assert.ok(Object.hasOwn(deps, id), id); return deps[id]; }, mod, mod.exports,
  );
  return mod.exports;
}

let failures = 0;
async function check(name, test) {
  try { await test(); console.log("PASS:", name); }
  catch (error) { failures++; console.error("FAIL:", name, error.message); }
}

const tenantId = "school-a", parentId = "parent-a", studentId = "student-a";
const owner = { tenantId, parentId, studentId };
const date = (s) => new Date(s + "T00:00:00.000Z");
const repoMock = {
  getActiveAcademicYearId: async () => null,
  loadStudentHomework: async () => [],
  loadStudentSubjects: async () => [],
};
const parentLoaders = load("src/application/seniors/parent-portal-data.ts", {
  "@/infrastructure/database/prisma": { getPrismaClient: () => ({ seniorsParentChild: { findMany: async () => [] } }) },
  "@/infrastructure/seniors/seniors-attendance": {},
  "@/infrastructure/seniors/seniors-repository": repoMock,
  "@/infrastructure/seniors/seniors-timetable": {},
});
const section = load("src/presentation/components/templates/seniors/parent/ParentSectionPages.tsx", {
  "react/jsx-runtime": { jsx: (type, props) => ({type, props}), jsxs: (type, props) => ({type, props}) },
  "lucide-react": {},
  "@/domain/seniors/timetable-utils": {},
  "@/presentation/components/templates/seniors/shared/SeniorsUi": {},
  "@/shared/lib/format-date": {},
  "./ParentChildShell": { ParentChildShell: "ParentChildShell" },
});
await check("No linked child Test Results has the renderable exams array", async () => {
  const data = await parentLoaders.loadParentTestResultsData(tenantId, parentId);
  assert.ok(section.ParentTestResultsPage({ ctx: {}, data: { ...data, session: { fullName: "Test Parent" } } }));
  assert.deepEqual(data.exams, []);
});

const rows = { leave: [], transport: [], selections: [] };
let caches = 0, inTransaction = false, txCount = 0, transactionOptions, locks = 0;
let linked = true;
let routeExists = true;
let catalogOpen = true;
const catalogs = { id: "catalog-a", tenantId, type: "uniform", isOpen: true, items: [
  { id: "shirt", name: "Shirt", price: 100, sizes: ["M", "L"] },
  { id: "book", name: "Book", price: 10 },
] };
function match(row, where) {
  return Object.entries(where).every(([k, v]) => {
    if (v instanceof Date) return row[k]?.getTime() === v.getTime();
    if (v && typeof v === "object" && "equals" in v) return JSON.stringify(row[k]) === JSON.stringify(v.equals);
    return row[k] === v;
  });
}
function repo(key) {
  return {
    findFirst: async ({ where }) => rows[key].find((row) => match(row, where)) ?? null,
    findMany: async ({ where }) => rows[key].filter((row) => match(row, where)),
    create: async ({ data }) => {
      const row = { id: key + "-" + (rows[key].length+1), ...data };
      rows[key].push(row);
      return row;
    },
  };
}
const db = {
  $queryRaw: async (strings, tenant, parent, student) => {
    assert.ok(inTransaction);
    assert.match(strings.join("?"), /FOR UPDATE OF link/);
    locks++;
    return linked && match(owner,{tenantId:tenant,parentId:parent,studentId:student}) ? [{id:"link-a"}] : [];
  },
  seniorsParentChild: { findFirst: async ({where}) => linked && match(owner, { tenantId:where.tenantId,parentId:where.parentId,studentId:where.studentId }) ? owner : null },
  seniorsLeaveRequest: repo("leave"),
  seniorsTransportRoute: { findFirst: async ({where}) => routeExists && where.tenantId === tenantId && where.id === "route-a" ? {id:"route-a"} : null, findMany: async () => [] },
  seniorsStudentTransport: { findFirst: async () => null },
  seniorsTransportUpdateRequest: repo("transport"),
  seniorsServiceCatalog: { findFirst: async ({where}) => catalogOpen && match(catalogs, where) ? catalogs : null },
  seniorsServiceSelection: repo("selections"),
};
const prisma = {
  ...db,
  $transaction: async (fn, options) => {
    txCount++; transactionOptions = options;
    inTransaction = true;
    try { return await fn(db); }
    finally { inTransaction = false; }
  },
};
const services = load("src/infrastructure/seniors/seniors-parent-services.ts", {
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "next/cache": { revalidateTag: () => { assert.equal(inTransaction, false, "cache invalidation after commit"); caches++; } },
  "@/infrastructure/seniors/seniors-dashboard-cache": { seniorsDashboardsTag: (t) => t },
  "@/shared/lib/html-sanitize": {},
});
const leave = { ...owner, fromDate: date("2027-01-05"), toDate: date("2027-01-06"), reason: "Family visit" };
const transport = { ...owner, routeId: "route-a", stopName: "Stop 1", note: "New stop" };
const catalog = { ...owner, catalogId: "catalog-a", type: "uniform", selections: [
  { itemId: "shirt", name: "Fake", qty: 2, size: "M", price: 1 },
  { itemId: "book", name: "Fake", qty: 1, price: 0 },
] };
await check("Exact pending leave retry deduplicates within a link-locked transaction", async () => {
  const a = await services.submitLeaveRequest(leave), b = await services.submitLeaveRequest(leave);
  assert.equal(a.id, b.id); assert.equal(rows.leave.length, 1);
  assert.equal(transactionOptions.isolationLevel, "ReadCommitted"); assert.equal(locks,2);
});
await check("Blank or excessively long direct leave reason rejected", async () => {
  for (const reason of [" ", "x".repeat(1001)]) await assert.rejects(services.submitLeaveRequest({ ...leave, reason }), services.ParentServiceError);
});
await check("Transport retry deduplicates and history belongs to requesting guardian", async () => {
  const a = await services.submitTransportUpdateRequest(transport), b = await services.submitTransportUpdateRequest(transport);
  assert.equal(a.id, b.id); assert.equal(rows.transport.length, 1);
  rows.transport.push({ ...rows.transport[0], id: "other-guardian", parentId: "parent-b", note: "another guardian note" });
  const view = await services.loadParentTransportData(tenantId, studentId, parentId);
  assert.deepEqual(view.updateRequests.map((r) => r.id), [a.id]);
});
await check("Catalog deduplicates equivalent retries and distrusts client price/name", async () => {
  const a = await services.submitCatalogSelection(catalog);
  const b = await services.submitCatalogSelection({ ...catalog, selections: [...catalog.selections].reverse() });
  assert.equal(a.id, b.id); assert.equal(a.totalAmount, 210);
  assert.equal(rows.selections.length, 1);
  assert.equal(a.selections.find((r) => r.itemId === "shirt").name, "Shirt");
});
await check("Catalog duplicate item lines and missing/invalid size rejected", async () => {
  for (const selections of [
    [catalog.selections[0], catalog.selections[0]],
    [{itemId:"shirt",qty:1}],
    [{itemId:"shirt",qty:1,size:"XL"}],
  ]) await assert.rejects(services.submitCatalogSelection({ ...catalog, selections }), services.ParentServiceError);
});
await check("Unlinked guardian denied on every request type", async () => {
  linked = false;
  try {
    for (const [method, payload] of [["submitLeaveRequest", leave], ["submitTransportUpdateRequest", transport], ["submitCatalogSelection", catalog]]) {
      await assert.rejects(services[method](payload), (err) => err instanceof services.ParentServiceError && err.statusCode === 403);
    }
  } finally { linked = true; }
});
const route = load("src/app/api/tenants/[slug]/seniors/parent/services/route.ts", {
  "next/server": {NextResponse: {json: (value, init={}) => ({ value, status: init.status ?? 200 })}},
  "@/infrastructure/seniors/seniors-api-auth": { isApiError: () => false, requireParentApi: async () => ({ tenantId, session:{userId:parentId} }) },
  "@/infrastructure/seniors/seniors-parent-services": {
    ...services,
    submitLeaveRequest: async () => { throw new Error("PRIVATE_DB_CONNECTION_STRING"); },
  },
});
const ctx = { params: Promise.resolve({slug:"school-a"}) };
const req = (body) => ({ json: async () => body });
const valid = { action:"apply_leave", childId:studentId, fromDate:"2027-01-05", toDate:"2027-01-06", reason:"Family visit" };
await check("Unexpected error returns generic 500 without private database information", async () => {
  const res = await route.POST(req(valid), ctx);
  assert.equal(res.status,500); assert.ok(!JSON.stringify(res.value).includes("PRIVATE_DB_CONNECTION_STRING"));
});
await check("Malformed JSON, null, impossible date and oversized text return 400", async () => {
  const cases = [
    {json: async () => {throw new Error("private parse error")}},
    req(null), req([]), req({ ...valid, fromDate:"2027-02-31" }), req({ ...valid, reason:"x".repeat(1001) }),
    req({ ...valid, childId: { unexpected:true } }), req({ ...valid, reason: 1234 }),
  ];
  for (const request of cases) assert.equal((await route.POST(request, ctx)).status, 400);
});
if (failures) process.exitCode = 1;
