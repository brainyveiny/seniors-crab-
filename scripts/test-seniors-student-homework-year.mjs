import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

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
const tenantId = "fixture-school", studentId = "fixture-student", classId = "fixture-class";
const at = (day) => new Date(Date.UTC(2026, 0, 1) + day * 86400000);
const rows = [];
function assignment(id, day, opts = {}) {
  const { active = true, archived = false, tenant = tenantId, target = classId, status, ...rest } = opts;
  rows.push({
    id, tenantId: tenant, targetClassId: target, academicYear: { tenantId: tenant, isActive: active, isArchived: archived },
    title: id, subjectName: "Fixture mathematics", chapterName: "Fractions", questionCount: 1, dueAt: at(day), attachmentUrls: [],
    submissions: status ? [{
      tenantId: tenant, studentId, status, score: status === "graded" ? 8 : null,
      answerText: status === "pending" ? "Saved draft" : "", feedback: "", attachmentUrls: [],
      gradedAt: status === "graded" ? at(day + 1) : null,
    }] : [],
    ...rest,
  });
}
for (let i = 0; i < 60; i++) assignment("old-" + i, i, { active: false, archived: true });
for (let i = 0; i < 60; i++) assignment("done-" + i, i + 100, { status: i % 2 ? "submitted" : "graded" });
assignment("pending-a", 200, { status: "pending" });
assignment("pending-b", 201, { target: null });
assignment("other-class", 202, { target: "other-class-id" });
assignment("other-school", 203, { tenant: "other-school-id" });
assignment("inactive-not-archived", 204, { active: false });
assignment("active-archived", 205, { active: true, archived: true });
assignment("someone-elses-completion", 206, { submissions: [
  { tenantId, studentId: "another-student", status: "submitted" },
] });

// Emulate only these Prisma predicates, so executing the old query reproduces
// the 50-row truncation. The integrated disposable DB should also run this case.
const queryLog = [], cacheKeys = [];
const matches = (row, criteria) => Object.entries(criteria).every(([key, value]) =>
  value && typeof value === "object" && "in" in value ? value.in.includes(row[key]) : row[key] === value);
const prisma = {
  seniorsStudentProfile: { findFirst: async () => ({ classId }) },
  seniorsAssignment: { findMany: async (query) => {
    queryLog.push(query);
    const { where, take, include } = query;
    const result = rows.filter((row) =>
      row.tenantId === where.tenantId &&
      where.OR.some((scope) => row.targetClassId === scope.targetClassId) &&
      (!where.academicYear || matches(row.academicYear, where.academicYear)) &&
      (!where.submissions?.none || !row.submissions.some((s) => matches(s, where.submissions.none))))
      .sort((a, b) => a.dueAt - b.dueAt || a.id.localeCompare(b.id))
      .map((row) => ({ ...row, submissions: row.submissions.filter((s) => matches(s, include.submissions.where)) }));
    return take == null ? result : result.slice(0, take);
  } },
};
const functions = { homeworkStatus: () => "overdue" };
const repo = load("src/infrastructure/seniors/seniors-repository.ts", {
  "react": { cache: (fn) => fn },
  "next/cache": { unstable_cache: (fn, keys) => { cacheKeys.push(keys); return fn; } },
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "@/application/seniors/continue-learning": functions,
  "@/domain/seniors/types": {},
  "@/domain/seniors/timetable-utils": {},
  "@/infrastructure/seniors/seniors-dashboard-cache": { seniorsDashboardsTag: (id) => id },
  "@/infrastructure/seniors/seniors-timetable": {},
});
const full = await repo.loadStudentHomework(tenantId, studentId, { includeSubmitted: true, currentYearOnly: true });
assert.equal(full.length, 63, "All current-year submissions plus pending work are represented");
assert.equal(full.find((item) => item.id === "pending-a")?.hasDraft, true);
assert.ok(full.some((item) => item.id === "pending-b"));
assert.equal(full.find((item) => item.id === "someone-elses-completion")?.submissionStatus, "pending");
assert.ok(full.every((item) => !item.id.startsWith("old-") && !["inactive-not-archived", "active-archived", "other-class", "other-school"].includes(item.id)));
const open = await repo.loadStudentHomeworkForClass(tenantId, studentId, classId, { currentYearOnly: true });
assert.deepEqual(open.map((item) => item.id), ["pending-a", "pending-b", "someone-elses-completion"]);
assert.ok(queryLog[1].where.submissions.none.status.in.includes("graded"), "Filter before any limit");
assert.equal(queryLog[0].include.submissions.where.tenantId, tenantId);
assert.ok(cacheKeys[0].includes("current-year"), "Do not reuse old cross-year cache contents");

// Legacy shared helper callers continue to use their old historical bound, not
// silently adopt the student's current-year presentation.
const legacy = await repo.loadStudentHomework(tenantId, studentId, { includeSubmitted: true });
assert.equal(legacy.length, 50);
assert.ok(legacy[0].id.startsWith("old-"));

const route = load("src/app/api/tenants/[slug]/seniors/homework/route.ts", {
  "next/server": { NextResponse: Response },
  "@/infrastructure/seniors/seniors-request": {},
  "@/infrastructure/seniors/seniors-api-auth": {
    requireStudentApi: async () => ({ tenantId, session: { userId: studentId } }),
    isApiError: () => false,
  },
  "@/infrastructure/seniors/seniors-mutations": {},
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "@/application/seniors/continue-learning": functions,
  "@/infrastructure/seniors/seniors-repository": repo,
  "@/infrastructure/seniors/seniors-dashboard-cache": {},
});
const response = await route.GET({ nextUrl: new URL("http://localhost/") }, { params: Promise.resolve({ slug: "fixture" }) });
assert.equal(response.status, 200);
assert.deepEqual((await response.json()).assignments.map((item) => item.id), full.map((item) => item.id));
console.log("Student classwork: 60 archived + 60 submitted records do not hide current work; list API, scope, current-year cache and draft status correct.");
