import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const url = new URL("../src/app/api/tenants/[slug]/seniors/topics/route.ts", import.meta.url);
const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

async function run({ profile, subjects = [], teacher = false }) {
  const calls = {};
  const tenantId = "school-one";
  const fakePrisma = {
    seniorsStudentProfile: { findFirst: async (query) => { calls.profile = query; return profile; } },
    seniorsSubject: { findMany: async (query) => { calls.subjects = query; return subjects; } },
    seniorsTopic: { findMany: async (query) => { calls.topics = query; return []; } },
  };
  const dependencies = {
    "next/server": { NextResponse: { json: (body) => JSON.stringify(body) } },
    "@/infrastructure/seniors/seniors-api-auth": {
      isApiError: (response) => response.denied === true,
      requireStudentApi: async () => ({ tenantId, session: { userId: "student-one" } }),
      requireTeacherApi: async () => teacher
        ? { tenantId, session: { userId: "teacher-one" } }
        : { denied: true },
    },
    "@/infrastructure/database/prisma": { getPrismaClient: () => fakePrisma },
    "@/infrastructure/seniors/seniors-repository": {
      getActiveAcademicYearId: async () => "current-year",
      getTeacherScope: async () => ({ hasAssignments: true, subjectIds: ["teacher-subject"] }),
    },
    "@/infrastructure/seniors/seniors-mutations": {},
    "@/infrastructure/seniors/seniors-dashboard-cache": {},
  };
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (id) => {
      assert.ok(Object.hasOwn(dependencies, id), `Unexpected import: ${id}`);
      return dependencies[id];
    },
  });
  const response = await exports.GET({}, { params: Promise.resolve({ slug: "test-school" }) });
  return { response: JSON.parse(response), calls };
}

for (const profile of [null, { classId: null }, { classId: "class-without-subjects" }]) {
  const result = await run({ profile });
  assert.deepEqual(result.response, { topics: [] });
  assert.equal(result.calls.topics, undefined, "Do not query topics for a student without assigned subjects");
}
const assigned = await run({ profile: { classId: "class-one" }, subjects: [{ id: "subject-one" }] });
assert.equal(assigned.calls.subjects.where.tenantId, "school-one");
assert.equal(assigned.calls.subjects.where.classId, "class-one");
assert.equal(assigned.calls.topics.where.tenantId, "school-one");
assert.equal(assigned.calls.topics.where.academicYearId, "current-year");
assert.deepEqual(Array.from(assigned.calls.topics.where.chapter.subjectId.in), ["subject-one"]);

const teacher = await run({ teacher: true });
assert.equal(teacher.calls.profile, undefined);
assert.deepEqual(Array.from(teacher.calls.topics.where.chapter.subjectId.in), ["teacher-subject"]);
console.log("Seniors topic scope checks passed.");
