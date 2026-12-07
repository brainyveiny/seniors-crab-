import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (id) => { assert.ok(Object.hasOwn(dependencies, id), id); return dependencies[id]; },
    result, result.exports,
  );
  return result.exports;
}

const request = load("../src/infrastructure/seniors/seniors-request.ts");
for (const date of ["2026-12-07", "2028-02-29"]) assert.equal(request.isSeniorsCalendarDate(date), true);
for (const date of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-1-01"]) {
  assert.equal(request.isSeniorsCalendarDate(date), false);
}

const completed = [];
const auth = { tenantId: "school-test", session: { userId: "teacher-test" } };
const questions = [{ id: "leaves", prompt: "What gives leaves their colour?", options: ["Chlorophyll", "Water"], correctIndex: 0 }];
const mutations = {
  createQuiz: async (tenant, payload) => { completed.push(["create", tenant, payload]); return { id: "quiz-test" }; },
  updateQuizDraft: async (tenant, payload) => { completed.push(["update", tenant, payload]); return { id: "quiz-test" }; },
};
const quiz = load("../src/app/api/tenants/[slug]/seniors/quizzes/route.ts", {
  "next/server": { NextResponse: Response },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireTeacherApi: async () => auth, isApiError: () => false,
    assertTeacherCanEditQuiz: async () => null, assertTeacherCanEditTopic: async () => null,
  },
  "@/infrastructure/seniors/seniors-mutations": mutations,
  "@/infrastructure/database/prisma": {},
  "@/infrastructure/seniors/seniors-repository": { trackSeniorsEvent: async () => {} },
  "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards: () => {} },
  "@/infrastructure/seniors/seniors-request": request,
  "@/shared/lib/html-sanitize": load("../src/shared/lib/html-sanitize.ts"),
  "@/infrastructure/seniors/teacher-subject-scope": load("../src/infrastructure/seniors/teacher-subject-scope.ts"),
});

const ctx = { params: Promise.resolve({ slug: "school-test" }) };
const input = (value) => new Request("http://localhost/quiz", { method: "POST", body: JSON.stringify(value) });
const lesson = { title: "Photosynthesis", topicId: "topic-test", quizId: "quiz-test" };
assert.equal((await quiz.POST(input({ ...lesson, questions }), ctx)).status, 201);
assert.equal((await quiz.PATCH(input({ ...lesson, questions }), ctx)).status, 200);
const invalid = [{ ...questions[0], correctIndex: 2 }];
assert.equal((await quiz.POST(input({ ...lesson, questions: invalid }), ctx)).status, 400);
assert.equal((await quiz.PATCH(input({ ...lesson, questions: invalid }), ctx)).status, 400);
assert.deepEqual(completed.map(([action, tenant]) => [action, tenant]), [["create", "school-test"], ["update", "school-test"]]);
console.log("Calendar dates and shared quiz creation/edit validation passed.");
