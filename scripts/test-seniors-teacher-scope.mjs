import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, mocks = {}) {
  const src = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(src, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017,
  } });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (key) => { assert.ok(Object.hasOwn(mocks, key), key); return mocks[key]; },
    result, result.exports,
  );
  return result.exports;
}
const helper = load("src/infrastructure/seniors/teacher-subject-scope.ts");
const requests = load("src/infrastructure/seniors/seniors-request.ts");
const school = "staging-test";
const scienceA = { classId: "class-a", subjectId: "bio-a", subjectName: "Biology" };
const scienceB = { classId: "class-b", subjectId: "bio-b", subjectName: "Biology" };
const writingB = { classId: "class-b", subjectId: "eng-b", subjectName: "English" };
assert.deepEqual(helper.teacherHomeworkWhere(school, []), { tenantId: school, OR: [] });
assert.deepEqual(helper.teacherTopicWhere(school, [scienceA, writingB]).chapter.subject.OR, [
  { id: "bio-a", classId: "class-a" }, { id: "eng-b", classId: "class-b" },
]);
assert.equal(helper.resolveTeacherHomeworkPair([scienceA, scienceB], {
  topicSubjectIds: [], subjectName: "Biology",
}), null, "Legacy subject labels alone cannot pick across classes");
assert.equal(helper.resolveTeacherHomeworkPair([scienceA, writingB], {
  classId: "class-b", topicSubjectIds: ["bio-a"],
}), null, "Selected class must match the topic's assigned pair");
assert.equal(helper.resolveTeacherHomeworkPair([scienceA, writingB], { topicSubjectIds: ["bio-a", "eng-b"] }), null);
assert.equal(helper.resolveTeacherHomeworkPair([scienceA, scienceB], {
  topicSubjectIds: ["bio-a"], subjectName: "Biology",
}), scienceA);

const audience = load("src/infrastructure/seniors/seniors-announcement-audience.ts");
assert.equal(audience.teacherCanViewAnnouncement({ audienceType: "roles", targetClassIds: ["class-a"] }, ["class-a"], new Set()), true);
assert.equal(audience.teacherCanViewAnnouncement({ audienceType: "roles", targetClassIds: ["class-a", "class-b"] }, ["class-a"], new Set()), false);
assert.equal(audience.teacherCanViewAnnouncement({ audienceType: "people", targetUserIds: ["student-a"] }, ["class-a"], new Set(["student-a"])), true);
assert.equal(audience.isAnnouncementVisibleTo({ source: "teacher", audienceType: "roles", targetClassIds: [] },
  { role: "student", userId: "student-a", classIds: ["class-a"] }), false);

let previewAssignments = [];
let previewQueryCount = 0;
const preview = load("src/application/seniors/doubt-preview-scope.ts", {
  "@/infrastructure/database/prisma": { getPrismaClient: () => ({
    seniorsTeacherAssignment: { findMany: async () => previewAssignments },
    seniorsClass: { findMany: async ({ where }) => {
      previewQueryCount += 1;
      assert.deepEqual(where.id.in, ["class-a", "class-b"]);
      return [
        { id: "class-a", name: "A", subjects: [{ id: "bio-a", chapters: [] }, { id: "eng-b", chapters: [] }] },
        { id: "class-b", name: "B", subjects: [{ id: "eng-b", chapters: [] }] },
      ];
    } },
  }) },
  "@/infrastructure/seniors/seniors-repository": { getActiveAcademicYearId: async () => "year-a" },
  "@/shared/lib/doubt-preview": {},
});
assert.deepEqual(await preview.loadDoubtPreviewScope(school, { role: "teacher", id: "teacher-a" }), { classes: [] });
assert.equal(previewQueryCount, 0);
previewAssignments = [scienceA, writingB];
const authorizedPreview = await preview.loadDoubtPreviewScope(school, { role: "teacher", id: "teacher-a" });
assert.deepEqual(authorizedPreview.classes.map((row) => row.subjects.map((subject) => subject.id)), [["bio-a"], ["eng-b"]]);

let pairs = [];
let writes = 0;
const tx = {
  seniorsTopic: { findMany: async ({ where }) => {
    assert.deepEqual(where.chapter.subject.OR, [{ id: "bio-a", classId: "class-a" }]);
    assert.deepEqual(where.id.in, ["topic-a"]);
    return [{ chapter: { subjectId: "bio-a" } }];
  } },
  seniorsAssignmentSubmission: { findFirst: async ({ where }) => {
    assert.equal(where.assignment.tenantId, school);
    assert.equal(where.assignment.OR[0].targetClassId, "class-a");
    return { id: "submission-a", studentId: "student-a", assignment: { targetClassId: "class-a" } };
  } },
  seniorsStudentProfile: { findFirst: async ({ where }) => {
    assert.deepEqual({ tenantId: where.tenantId, studentId: where.studentId, classId: where.classId }, {
      tenantId: school, studentId: "student-a", classId: "class-a",
    });
    return { id: "profile-a" };
  } },
};
const db = {
  $transaction: async (work, opts) => { assert.equal(opts.isolationLevel, "Serializable"); return work(tx); },
};
const routes = "src/app/api/tenants/[slug]/seniors/";
const assigned = load(routes + "assignments/route.ts", {
  "next/server": { NextResponse: Response },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireTeacherApi: async () => ({ tenantId: school, session: { userId: "teacher-a", fullName: "Fixture Teacher" } }),
    isApiError: () => false,
    getFreshTeacherAssignmentScope: async () => ({ pairs, hasAssignments: pairs.length > 0, classIds: pairs.map((pair) => pair.classId) }),
  },
  "@/infrastructure/database/prisma": { getPrismaClient: () => db },
  "@/infrastructure/seniors/teacher-subject-scope": helper,
  "@/infrastructure/seniors/seniors-request": requests,
  "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards: () => {} },
  "@/infrastructure/seniors/seniors-repository": { trackSeniorsEvent: async () => {} },
  "@/infrastructure/seniors/seniors-mutations": {
    createAssignment: async (tenantId, payload, client) => {
      assert.equal(tenantId, school);
      assert.equal(client, tx);
      assert.equal(payload.targetClassId, "class-a");
      assert.equal(payload.subjectName, "Biology");
      writes += 1;
      return { id: "assignment-a" };
    },
    gradeSubmission: async (tenantId, id, payload, client) => {
      assert.equal(tenantId, school);
      assert.equal(client, tx);
      assert.equal(id, "submission-a");
      assert.equal(payload.score, 9);
      writes += 1;
      return { id, score: 9 };
    },
  },
});
const pollWrites = [];
const pollDb = {
  seniorsAnalyticsEvent: { create: async ({ data }) => {
    pollWrites.push(data);
    return { id: "poll-fixture" };
  } },
};
const polls = load(routes + "polls/route.ts", {
  "next/server": { NextResponse: Response },
  "@/infrastructure/database/prisma": { getPrismaClient: () => ({
    $transaction: (work) => work(pollDb),
  }) },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireTeacherApi: async () => ({ tenantId: school, session: { userId: "teacher-a", fullName: "Fixture Teacher" } }),
    getFreshTeacherAssignmentScope: async (_tenant, _teacher, client) => {
      assert.equal(client, pollDb);
      return { classIds: ["class-a"] };
    },
    isApiError: () => false,
  },
});
const pollResponse = await polls.POST(new Request("http://localhost", {
  method: "POST",
  body: JSON.stringify({ action: "create", classId: "class-a", question: "Which activity next?", options: ["Read", "Practice"] }),
}), { params: Promise.resolve({ slug: "test-school" }) });
assert.equal(pollResponse.status, 200);
assert.equal(pollWrites[0].metadata.classId, "class-a");

const ctx = { params: Promise.resolve({ slug: "test-school" }) };
const input = (body) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });
const assignment = { title: "Fixture worksheet", dueAt: "2026-12-12", topicIds: ["topic-a"], targetClassId: "class-a" };
assert.deepEqual(await (await assigned.GET({}, ctx)).json(), { assignments: [] });
assert.equal((await assigned.POST(input(assignment), ctx)).status, 403);
assert.equal(writes, 0);
pairs = [scienceA];
assert.equal((await assigned.POST(input(assignment), ctx)).status, 201);
assert.equal((await assigned.POST(input({ action: "grade", submissionId: "submission-a", score: 9 }), ctx)).status, 200);
assert.equal(writes, 2);
console.log("Teacher scope: current class/subject pairs, empty-scope read, authorized assignment and grade passed.");
