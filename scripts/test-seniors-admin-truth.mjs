import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function getFunction(file, name, context) {
  const url = new URL(`../${file}`, import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true);
  const node = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, name);
  const { outputText } = ts.transpileModule(`${node.getText(source)}\nexports.subject = ${name};`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, ...context });
  return exports.subject;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const tests = [];
const check = (name, test) => tests.push([name, test]);

const students = [
  { id: "stu-a", email: "first@example.test", fullName: "Same Name" },
  { id: "stu-b", email: "second@example.test", fullName: "Same Name" },
  { id: "stu-c", email: "duplicate@example.test", fullName: "Unique Name" },
  { id: "stu-d", email: "DUPLICATE@example.test", fullName: "Another Name" },
];
function bulkFixture(existing) {
  const writes = [];
  const db = {
    platformUser: {
      findMany: async ({ where }) => { assert.equal(where.tenantId, "school-a"); assert.equal(where.userType, "student"); return students; },
      findFirst: async ({ where }) => { assert.equal(where.tenantId, "school-a"); return existing ?? null; },
    },
    seniorsParentChild: { findMany: async ({ where }) => { assert.equal(where.tenantId, "school-a"); return [{ studentId: "stu-c" }]; } },
  };
  const invoke = getFunction("src/infrastructure/seniors/seniors-mutations.ts", "bulkCreateParents", {
    getPrismaClient: () => db,
    createSchoolUser: async (tenant, input) => { assert.equal(tenant, "school-a"); writes.push(["create", plain(input.childStudentIds)]); return { id: "parent-new" }; },
    setParentChildren: async (tenant, id, ids) => { assert.equal(tenant, "school-a"); writes.push(["link", plain(ids)]); },
    updateSchoolUser: async () => { writes.push(["update"]); },
    generateTemporaryPassword: () => "synthetic-password",
  });
  return { invoke, writes };
}
const row = (children) => ({ email: "parent@example.test", fullName: "Synthetic Parent", children });

check("ambiguous name rejects whole row without creating or updating any account", async () => {
  for (const existing of [undefined, { id: "parent-old", userType: "parent" }]) {
    const { invoke, writes } = bulkFixture(existing);
    const [result] = await invoke("school-a", [row(["stu-c", "Same Name"])]);
    assert.equal(result.ok, false);
    assert.match(result.error, /ambiguous/i);
    assert.deepEqual(writes, []);
  }
});
check("duplicate normalized email rejects rather than picking first child", async () => {
  const { invoke, writes } = bulkFixture();
  const [result] = await invoke("school-a", [row(["duplicate@example.test"])]);
  assert.equal(result.ok, false);
  assert.match(result.error, /ambiguous/i);
  assert.deepEqual(writes, []);
});
check("immutable ID and unique normalized email link exact chosen children and report server IDs", async () => {
  const { invoke, writes } = bulkFixture();
  const [result] = await invoke("school-a", [row(["stu-b", "FIRST@example.test", "stu-b"])]);
  assert.equal(result.ok, true);
  assert.deepEqual(writes, [["create", ["stu-b", "stu-a"]]]);
  assert.deepEqual(plain(result.linkedStudentIds), ["stu-b", "stu-a"]);
});
check("a unique legacy name still resolves and existing parent retains prior child", async () => {
  const { invoke, writes } = bulkFixture({ id: "parent-old", userType: "parent" });
  const [result] = await invoke("school-a", [row(["Another Name"])]);
  assert.equal(result.ok, true);
  assert.deepEqual(writes, [["link", ["stu-c", "stu-d"]], ["update"]]);
  assert.deepEqual(plain(result.linkedStudentIds), ["stu-d"]);
});

const now = Date.parse("2026-12-30T12:00:00Z");
const DAY = 86400000;
const ago = (days) => new Date(now - days * DAY);
class FixedDate extends Date { constructor(value = now) { super(value); } static now() { return now; } }
function dashboardFixture() {
  const teachers = [
    { id: "t-a", joinedAt: ago(365), lastLoginAt: ago(2) },
    { id: "t-b", joinedAt: ago(365), lastLoginAt: null },
    { id: "t-c", joinedAt: ago(365), lastLoginAt: null },
  ];
  const events = [
    { userId: "t-a", role: "teacher", createdAt: ago(2) },
    { userId: "t-a", role: "teacher", createdAt: ago(3) },
    { userId: "t-b", role: "teacher", createdAt: ago(7) },
    { userId: "t-b", role: "teacher", createdAt: ago(20) },
    { userId: "deleted", role: "teacher", createdAt: ago(3) },
    { userId: "t-c", role: "student", createdAt: ago(3) },
    { userId: "t-c", role: "teacher", createdAt: ago(-1) },
  ];
  const db = {
    platformUser: {
      count: async ({ where }) => {
        assert.equal(where.tenantId, "school-a");
        if (where.userType === "teacher") return 3;
        if (where.userType === "parent") return 9;
        if (where.lastLoginAt) return 2;
        if (where.seniorsChildLinks) return 1;
        return 4;
      },
      findMany: async ({ where }) => { assert.equal(where.tenantId, "school-a"); assert.equal(where.userType, "teacher"); return teachers; },
    },
    seniorsTopic: { groupBy: async () => [{ contentStatus: "complete", _count: { _all: 2 } }] },
    seniorsAnalyticsEvent: {
      count: async () => 999,
      findMany: async () => events.filter((e) => e.role === "teacher"),
      groupBy: async ({ where }) => {
        assert.equal(where.tenantId, "school-a"); assert.equal(where.role, "teacher");
        return [...new Set(events.filter((e) => e.role === "teacher" && where.userId.in.includes(e.userId) && e.createdAt >= where.createdAt.gte && e.createdAt < where.createdAt.lt).map((e) => e.userId))].map((userId) => ({ userId }));
      },
    },
    seniorsSchoolSettings: { findUnique: async () => null },
    seniorsJoinRequest: { count: async () => 0 },
  };
  return getFunction("src/application/seniors/role-server.ts", "fetchSchoolAdminDashboardData", { getPrismaClient: () => db, Date: FixedDate });
}
check("dashboard reports actual sign-ins and recorded unique weekly teachers, not enrollment or fictitious trends", async () => {
  const result = plain(await dashboardFixture()("school-a"));
  assert.equal(result.stats.totalTeachers, 3);
  assert.equal(result.stats.platformUsage, 50);
  assert.equal(result.stats.parentAdoption, 25);
  assert.deepEqual(result.usageSeries.teachers, [0, 0, 1, 0, 2]);
  assert.equal(result.usageSeries.labels.at(-1), "Last 7 days");
  assert.equal(Object.hasOwn(result.usageSeries, "students"), false);
});
check("dashboard does not label enrolled teachers online or display an invented sparkline", () => {
  const ui = readFileSync(new URL("../src/presentation/components/templates/seniors/school-admin/SchoolAdminDashboardPage.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(ui, /active now|function Sparkline/);
  assert.match(ui, /Last 30 days/);
  assert.match(ui, /last 7 days/i);
});
check("parent import UI displays server-confirmed IDs and actionable collision error instead of guessing", () => {
  const ui = readFileSync(new URL("../src/presentation/components/templates/seniors/school-admin/SchoolAdminSectionPages.tsx", import.meta.url), "utf8");
  const block = ui.slice(ui.indexOf("async function bulkImportParents("), ui.indexOf("async function bulkImportParents(") + 5000);
  assert.match(block, /result\.linkedStudentIds/);
  assert.doesNotMatch(block, /s\.fullName\.trim\(\)\.toLowerCase/);
  assert.match(block, /failures\.join/);
});
let failed = 0;
for (const [name, test] of tests) {
  try { await test(); console.log("PASS", name); } catch (err) { failed++; console.error("FAIL", name, err.message); }
}
if (failed) process.exitCode = 1;
