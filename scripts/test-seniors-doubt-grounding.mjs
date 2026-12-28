import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, dependencies = {}) {
  const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (key) => { assert.ok(Object.hasOwn(dependencies, key), key); return dependencies[key]; },
    result, result.exports,
  );
  return result.exports;
}

const lecture = {
  id: "lesson-a", slug: "photosynthesis", title: "Photosynthesis",
  learningObjective: "", teacherExplanation: "<p>Photosynthesis converts light energy into chemical energy.</p>",
  keywords: [], markingScheme: "", answerFormat: "", revisionChecklist: [],
  chapter: { name: "Plants", subject: { name: "Biology", classId: "class-a", class: { name: "Class A" } } },
  contents: [{ contentType: "notes", title: "Published worksheet", body: "Chlorophyll absorbs light during photosynthesis." }],
};
let configured = true;
let modelOutput = '["2"]';
const prompts = [];
let retrieved = "class-a";
const studentId = "fixture-student";
const schoolId = "fixture-school";
const db = {
  seniorsSchoolSettings: { findUnique: async () => ({ schoolName: "Fixture School" }) },
  tenant: { findUnique: async () => ({ platformName: "Fixture School" }) },
  seniorsTopic: { findFirst: async (query) => {
    assert.equal(query.where.tenantId, schoolId);
    assert.equal(query.where.academicYearId, "test-year");
    assert.equal(query.where.chapter.tenantId, schoolId);
    assert.equal(query.where.chapter.subject.classId, retrieved);
    assert.equal(query.where.chapter.subject.class.tenantId, schoolId);
    assert.deepEqual(query.include.contents.where, { tenantId: schoolId, academicYearId: "test-year", status: "published" });
    return retrieved === "class-a" ? lecture : null;
  } },
  seniorsStudentProfile: { findFirst: async () => ({ classId: retrieved }) },
  $queryRaw: async () => [],
  $transaction: async () => assert.fail("A staff preview must not store conversations"),
};
const ai = {
  isSeniorsLlmConfigured: () => configured,
  completeSeniorsChat: async (messages) => { prompts.push(messages); return modelOutput; },
};
let previewSearches = 0;
db.seniorsTopic.findMany = async ({ where }) => {
  previewSearches++;
  assert.deepEqual(where.chapter.subject.id, { in: ["biology-a"] });
  return [lecture];
};
const solver = load("src/application/seniors/ai-doubt-solver.ts", {
  "@/infrastructure/database/prisma": { getPrismaClient: () => db },
  "@/infrastructure/seniors/seniors-repository": { getActiveAcademicYearId: async () => "test-year" },
  "@/infrastructure/seniors/student-topic-scope": load("src/infrastructure/seniors/student-topic-scope.ts"),
  "@/infrastructure/ai/seniors-llm": ai,
  "@/shared/lib/wellbeing-safety": {
    detectWellbeingOrCrisisMessage: (question) => question === "synthetic support request"
      ? { kind: "crisis", reply: "Fixture support resources" } : null,
  },
});
const preview = {
  tenantId: schoolId, classId: "class-a", topicId: lecture.id, question: "Please explain photosynthesis.",
  history: [{ role: "user", content: "Private old fixture turn" }],
};
const response = await solver.previewSeniorsDoubt(preview);
assert.equal(response.answerKind, "ai", JSON.stringify(prompts));
assert.match(response.answer, /Chlorophyll absorbs light during photosynthesis\./);
assert.doesNotMatch(response.answer, /converts light/);
assert.deepEqual(response.sources, [{ topicTitle: lecture.title, label: "Published worksheet", topicSlug: lecture.slug }]);
assert.equal(prompts.length, 1);
assert.doesNotMatch(JSON.stringify(prompts[0]), /Private old fixture turn/);

modelOutput = '["2", "99"]';
const unknown = await solver.previewSeniorsDoubt(preview);
assert.equal(unknown.answerKind, "fallback");
assert.deepEqual(unknown.sources, []);
modelOutput = "Unverified free-form model output.";
const prose = await solver.previewSeniorsDoubt(preview);
assert.doesNotMatch(prose.answer, /Unverified free-form/);
assert.deepEqual(prose.sources, []);

const supportedCalls = prompts.length;
const unsupported = await solver.previewSeniorsDoubt({ ...preview, question: "What is lithosphere?" });
assert.equal(unsupported.answerKind, "fallback");
assert.equal(prompts.length, supportedCalls);
configured = false;
await assert.rejects(solver.previewSeniorsDoubt(preview), solver.SeniorsDoubtSolverOfflineError);
assert.equal(prompts.length, supportedCalls);
retrieved = "class-b";
await assert.rejects(solver.previewSeniorsDoubt({ ...preview, classId: "class-b" }), /not found for this class/);
assert.equal(prompts.length, supportedCalls);

// A bound student provider admission runs only when there is eligible evidence.
// Throwing from admission prevents the model call and database turn write.
retrieved = "class-a";
configured = true;
let paidAdmission = 0;
const budgetBlocked = new Error("Synthetic quota exhausted");
await assert.rejects(solver.askSeniorsDoubt({
  tenantId: schoolId, studentId, topicId: lecture.id,
  question: "Please explain photosynthesis.",
  beforeProviderRequest: async () => { paidAdmission++; throw budgetBlocked; },
}), (error) => error === budgetBlocked);
assert.equal(paidAdmission, 1);
assert.equal(prompts.length, supportedCalls);
configured = false;
await assert.rejects(solver.askSeniorsDoubt({
  tenantId: schoolId, studentId, topicId: lecture.id,
  question: "Please explain photosynthesis.",
  beforeProviderRequest: async () => { paidAdmission++; },
}), solver.SeniorsDoubtSolverOfflineError);
assert.equal(paidAdmission, 1, "Provider-disabled mode must not charge paid admission");

let rateLimitCalls = 0;
const route = load("src/app/api/tenants/[slug]/seniors/ai/doubts/route.ts", {
  "next/server": { NextResponse: Response },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireStudentApi: async () => ({ tenantId: schoolId, session: { userId: studentId } }),
    isApiError: () => false,
  },
  "@/application/seniors/ai-doubt-solver": solver,
  "@/infrastructure/ai/seniors-llm": ai,
  "@/infrastructure/seniors/rate-limit": {
    enforceDistributedRateLimit: async () => { rateLimitCalls += 1; return new Response(null, { status: 429 }); },
  },
});
const result = await route.POST({
  json: async () => ({ question: "synthetic support request" }),
}, { params: Promise.resolve({ slug: "school-fixture" }) });
assert.equal(result.status, 200);
assert.equal(result.headers.get("cache-control"), "private, no-store");
assert.equal((await result.json()).answer, "Fixture support resources");
assert.equal(prompts.length, supportedCalls);
assert.equal(rateLimitCalls, 0);
configured = true;
modelOutput = '["2"]';
const classPreview = { ...preview, topicId: undefined, subjectIds: ["biology-a"] };
assert.match((await solver.previewSeniorsDoubt(classPreview)).answer, /Chlorophyll/);
assert.equal(previewSearches, 1);
assert.equal((await solver.previewSeniorsDoubt({ ...classPreview, subjectIds: [] })).answerKind, "fallback");
assert.equal(previewSearches, 1, "No assigned subjects means no topic query");
console.log("Ask a Doubt: published notes, teacher subject scope, and pre-limit support passed.");
