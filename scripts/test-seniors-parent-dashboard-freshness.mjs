import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

const roleServer = readFileSync(new URL("../src/application/seniors/role-server.ts", import.meta.url), "utf8");
const parentData = readFileSync(new URL("../src/application/seniors/parent-portal-data.ts", import.meta.url), "utf8");
const notifications = readFileSync(new URL("../src/app/api/tenants/[slug]/seniors/notifications/route.ts", import.meta.url), "utf8");
function slice(source, start, end) {
  const i = source.indexOf(start);
  const j = source.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return source.slice(i, j);
}
function loadFunction(source, name, context) {
  const code = stripTypeScriptTypes(source.replace("export async function", "async function"));
  return vm.runInNewContext(code + "\n" + name, context);
}
const identity = {session: {userId: "synthetic-parent"}, tenantId: "synthetic-school"};
let calls = 0;
let dashboard = {children: [{id: "synthetic-child"}]};
const loadDashboard = loadFunction(
  slice(roleServer, "export async function loadParentDashboard", "async function fetchParentDashboardData"),
  "loadParentDashboard",
  {fetchParentDashboardData: async (tenant, tenantId, parentId, childId) => {
    assert.equal(tenant, "fixture"); assert.equal(tenantId, identity.tenantId);
    assert.equal(parentId, identity.session.userId); assert.equal(childId, "synthetic-child");
    calls++; return dashboard;
  }},
);
assert.equal((await loadDashboard("fixture", "synthetic-child", identity)).children.length, 1);
dashboard = {children: []};
assert.equal((await loadDashboard("fixture", "synthetic-child", identity)).children.length, 0);
assert.equal(calls, 2);
console.log("PASS: guardian dashboard re-reads current relationship for consecutive requests");

const resolveChild = loadFunction(
  slice(parentData, "export async function resolveParentChild", "export async function loadParentHomeworkData"),
  "resolveParentChild",
  {getPrismaClient: () => ({seniorsParentChild: {findMany: async ({where}) => {
    assert.equal(where.tenantId, identity.tenantId);
    assert.equal(where.parentId, identity.session.userId);
    assert.equal(where.student.tenantId, identity.tenantId);
    assert.equal(where.student.userType, "student");
    return [];
  }}})},
);
const resolved = await resolveChild(identity.tenantId, identity.session.userId);
assert.equal(resolved.activeChild, null);
assert.equal(resolved.children.length, 0);
console.log("PASS: parent child lookup uses current school and student scope");

const dashboardSource = slice(roleServer, "async function fetchParentDashboardData", "export async function loadSchoolAdminDashboard");
const childSource = slice(roleServer, "export async function loadParentChildrenData", "export async function loadContentOversight");
const calendarSource = slice(parentData, "export async function loadParentCalendarData", "export async function loadParentLessonPlanData");
const bellSource = slice(notifications, 'if (requestedRole === "parent")', "const auth = await requireStudentApi");
for (const [name, source] of [["dashboard", dashboardSource], ["children", childSource], ["calendar", calendarSource], ["bell", bellSource]]) {
  assert.match(source, /source: "school", publishedAt: \{ lte: new Date\(\) \}/, name);
}
for (const [name, source] of [
  ["results", slice(parentData, "export async function loadParentTestResultsData", "export async function loadParentAttendanceData")],
  ["profile", slice(parentData, "export async function loadParentProfileData", "export async function loadParentTimetableData")],
  ["children", childSource],
]) assert.match(source, /score: \{ not: null \}, quiz: \{ tenantId \}/, name);
console.log("PASS: all four parent announcement readers honor publish time; three quiz readers include school scope (source assertions)");
