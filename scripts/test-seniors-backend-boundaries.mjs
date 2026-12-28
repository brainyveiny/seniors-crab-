import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const mockAuth = (role, userId) => ({ tenantId: "synthetic-school", session: { role, userId } });
const response = (data, options={}) => ({ data, status: options.status ?? 200, headers: options.headers });
const dependencies = {
  "next/server": { NextResponse: { json: response } },
  "@/infrastructure/seniors/seniors-api-auth": {
    isApiError: () => false,
    requireStudentApi: async () => mockAuth("student", "fake-student"),
    requireTeacherApi: async () => mockAuth("teacher", "fake-teacher"),
  },
  "@/infrastructure/seniors/rate-limit": { enforceDistributedRateLimit: async () => null },
  "@/infrastructure/seniors/seniors-request": {},
};
function load(file) {
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (id) => { assert.ok(Object.hasOwn(dependencies,id), id); return dependencies[id]; },
    mod, mod.exports,
  );
  return mod.exports;
}
class SeniorsDoubtSolverOfflineError extends Error {}
class SeniorsLlmError extends Error {
  constructor(message, statusCode, retryable) {
    super(message);
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}
let state = "offline";
let providerStatus = 429;
let providerRetryable = true;
dependencies["@/application/seniors/ai-doubt-solver"] = {
  SeniorsDoubtSolverOfflineError,
  getSeniorsDoubtSafetyResponse: () => null,
  askSeniorsDoubt: async () => {
    if (state === "offline") throw new SeniorsDoubtSolverOfflineError("Not set up");
    throw new SeniorsLlmError("Internal provider detail", providerStatus, providerRetryable);
  },
};
dependencies["@/infrastructure/ai/seniors-llm"] = { SeniorsLlmError };
const context = { params: Promise.resolve({ slug: "fake" }) };
const routes = "src/app/api/tenants/[slug]/seniors";
const doubts = load(routes + "/ai/doubts/route.ts");
const post = (question) => doubts.POST({ json: async () => ({ question }) }, context);
const offline = await post("Why do leaves look green?");
assert.equal(offline.status, 503);
assert.equal(offline.data.offline, true);
state = "provider-error";
for (const [upstream, retryable, expected] of [
  [429, true, 429], [504, true, 504], [500, true, 503], [400, false, 502],
]) {
  providerStatus = upstream;
  providerRetryable = retryable;
  const failure = await post("Why do leaves look green?");
  assert.equal(failure.status, expected);
  assert.equal(failure.data.retryable, retryable);
  assert.ok(!failure.data.error.includes("Internal provider detail"));
}
assert.equal((await post([])).status, 400);
let gradeWhere;
dependencies["@/infrastructure/database/prisma"] = {
  getPrismaClient: () => ({ seniorsAnalyticsEvent: {
    findMany: ({ where }) => { gradeWhere = where; return []; },
  } }),
};
const grades = load(routes + "/grading/route.ts");
const history = await grades.GET({}, context);
assert.deepEqual(gradeWhere, { tenantId: "synthetic-school", eventType: "subjective_grade",
  role: "teacher", userId: "fake-teacher" });
assert.equal(history.headers["Cache-Control"], "private, no-store");
console.log("Backend API boundaries: grading privacy, offline AI and safe provider errors passed.");

dependencies["@/infrastructure/seniors/seniors-request"] = load(
  "src/infrastructure/seniors/seniors-request.ts",
);
dependencies["@/infrastructure/seniors/seniors-mutations"] = {
  submitAssignment: () => assert.fail("Malformed homework must not write"),
  createAssignment: () => assert.fail("Malformed assignment must not write"),
  gradeSubmission: () => assert.fail("Malformed grade must not write"),
};
dependencies["@/infrastructure/seniors/teacher-subject-scope"] = load("src/infrastructure/seniors/teacher-subject-scope.ts");
dependencies["@/application/seniors/continue-learning"] = {};
dependencies["@/infrastructure/seniors/seniors-repository"] = {};
dependencies["@/infrastructure/seniors/seniors-dashboard-cache"] = {};
const homework = load(routes + "/homework/route.ts");
const assignments = load(routes + "/assignments/route.ts");
for (const payload of [null, [], { assignmentId: "fixture", attachmentUrls: "not-a-list" }]) {
  const reply = await homework.POST({ json: async () => payload }, context);
  assert.equal(reply.status, 400);
}
for (const payload of [{ action: "grade", score: "not-a-number" }, { title: "Test", topicIds: {} }, []]) {
  const reply = await assignments.POST({ json: async () => payload }, context);
  assert.equal(reply.status, 400);
}
console.log("Malformed homework and assignment requests return 400 before writes.");
