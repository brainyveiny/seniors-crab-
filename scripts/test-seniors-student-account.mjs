import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (key) => { assert.ok(Object.hasOwn(dependencies, key), key); return dependencies[key]; },
    result, result.exports,
  );
  return result.exports;
}
const scopeModule = load("src/infrastructure/seniors/student-topic-scope.ts");
const requestModule = load("src/infrastructure/seniors/seniors-request.ts");
const base = "src/app/api/tenants/[slug]/seniors/";
const context = { params: Promise.resolve({ slug: "school-a" }) };
const signedIn = { tenantId: "school-a-id", session: {
  userId: "student-a", tenant: "school-a", role: "student", fullName: "Fake Student", email: "student@example.test",
} };
let identity = signedIn;
const auth = {
  requireStudentApi: async () => identity, isApiError: (value) => value instanceof Response,
};
const writes = [];
const expectedScope = {
  tenantId: "school-a-id",
  academicYear: { tenantId: "school-a-id", isActive: true, isArchived: false },
  chapter: { tenantId: "school-a-id", subject: { tenantId: "school-a-id", class: {
    tenantId: "school-a-id", students: { some: { tenantId: "school-a-id", studentId: "student-a" } },
  } } },
};
assert.deepEqual(scopeModule.studentTopicScope("school-a-id", "student-a"), expectedScope);
let visible = true;
const tx = {
  seniorsTopic: { findFirst: async ({ where }) => {
    assert.deepEqual(where, { ...expectedScope, id: "current-lesson" });
    return visible ? { id: "current-lesson", slug: "test-lesson" } : null;
  } },
  seniorsAnalyticsEvent: { create: async ({ data }) => writes.push(["star", data]) },
};
let aborts = 1;
const db = { $transaction: async (fn, options) => {
  assert.equal(options.isolationLevel, "Serializable");
  if (aborts-- > 0) throw Object.assign(new Error("serialization failure"), { code: "P2034" });
  return fn(tx);
} };
const common = {
  "next/server": { NextResponse: Response },
  "next/cache": { revalidateTag: () => {} },
  "@/infrastructure/seniors/seniors-api-auth": auth,
  "@/infrastructure/database/prisma": { getPrismaClient: () => db },
  "@/infrastructure/seniors/seniors-request": requestModule,
  "@/infrastructure/seniors/student-topic-scope": scopeModule,
  "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards: () => {} },
};
const progress = load(base + "progress/route.ts", { ...common,
  "@/infrastructure/database/retry-serializable": load("src/infrastructure/database/retry-serializable.ts"),
  "@/infrastructure/seniors/seniors-mutations": { upsertTopicProgress: async (tenant, topic, user, patch, client) => {
    assert.equal(client, tx);
    assert.equal(tenant, "school-a-id");
    assert.equal(user, "student-a");
    writes.push(["progress", patch]);
    return { topicId: topic, ...patch };
  } },
});
const stars = load(base + "student/topics/star/route.ts", common);
const input = (body) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });
assert.equal((await progress.POST(input({ topicId: "current-lesson", progressPercent: 50 }), context)).status, 200);
assert.equal((await stars.POST(input({ topicId: "current-lesson", isStarred: true }), context)).status, 200);
visible = false;
assert.equal((await progress.POST(input({ topicId: "current-lesson", isCompleted: true }), context)).status, 404);
assert.equal((await stars.POST(input({ topicId: "current-lesson", isStarred: false }), context)).status, 404);
assert.equal(writes.length, 2);

const session = load("src/app/api/auth/student/session/route.ts", common);
const req = { nextUrl: new URL("http://localhost/?tenant=school-a") };
assert.equal((await (await session.GET(req)).json()).session.studentId, "student-a");
identity = Response.json({ error: "Unavailable account" }, { status: 401 });
const denied = await session.GET(req);
assert.equal(denied.headers.get("cache-control"), "private, no-store");
assert.deepEqual(await denied.json(), { session: null });

let used = false;
const targeted = [];
let roster = [
  { id: "student-a", tenantId: "school-a-id", userType: "student", lastLoginAt: new Date("2026-12-30"), joinedAt: new Date("2026-01-01"), tenant: { slug: "school-a", status: "active", customDomain: null } },
  { id: "teacher-a", tenantId: "school-a-id", userType: "teacher", lastLoginAt: null, joinedAt: new Date("2026-01-01"), tenant: { slug: "school-a", status: "active", customDomain: null } },
  { id: "student-b", tenantId: "school-b-id", userType: "student", lastLoginAt: new Date("2026-12-01"), joinedAt: new Date("2026-01-01"), tenant: { slug: "school-b", status: "active", customDomain: null } },
];
const passwordTx = {
  platformUser: { update: async ({ where }) => { targeted.push(where); } },
};
const reset = load("src/app/api/auth/seniors/forgot-password/reset/route.ts", { ...common,
  "@/infrastructure/auth/auth-constants": { SENIORS_ROLES: ["student", "teacher", "parent", "school-admin"] },
  "@/infrastructure/auth/password": { hashPassword: async () => "unused-fake-hash" },
  "@/infrastructure/auth/seniors-account-resolution": load("src/infrastructure/auth/seniors-account-resolution.ts"),
  "@/infrastructure/auth/seniors-auth-challenges": {
    ChallengeStoreUnavailableError: class extends Error {},
    readActiveVerifiedTicket: async () => ({ id: "verified-fake-ticket", email: "student@example.test" }),
    consumeTicketAtomic: async (_id, client) => {
      assert.equal(client, passwordTx);
      if (used) return false;
      used = true; return true;
    },
  },
  "@/infrastructure/auth/seniors-auth-session": {
    getSeniorsAuthTicketTokenFromRequest: () => "fake-test-token",
    clearSeniorsAuthTicketCookie: () => {},
  },
  "@/infrastructure/auth/seniors-session-versions": {
    bumpUserSessionVersion: async (id, client) => {
      assert.equal(id, "student-a");
      assert.equal(client, passwordTx);
    },
  },
  "@/infrastructure/database/prisma": { isDatabaseConfigured: () => true, getPrismaClient: () => ({
    platformUser: { findMany: async ({ where, take }) => roster.filter((u) =>
      (!where.tenant.slug || where.tenant.slug === u.tenant.slug) &&
      (typeof where.userType !== "string" || where.userType === u.userType)).slice(0, take) },
    $transaction: async (fn) => fn(passwordTx),
  }) },
  "@/infrastructure/seniors/rate-limit": { clientIpFromRequest: () => "fixture", enforceDistributedRateLimit: async () => null },
  "@/infrastructure/seniors/seniors-user-status": { isUserSuspended: async () => false },
});
const password = { newPassword: "FakeOnly-2026" };
// Email-only reset: no role/school code is asked. The backend resolves the
// primary account for the OTP-verified email (most recently used: student-a).
assert.equal((await reset.POST(input({ ...password }))).status, 200);
assert.equal(used, true);
assert.deepEqual(targeted, [{ id: "student-a", tenantId: "school-a-id", email: "student@example.test", userType: "student" }]);
assert.equal((await reset.POST(input({ ...password }))).status, 401);
assert.equal(targeted.length, 1);
console.log("Student class-scoped writes, current session status, and one-account recovery passed.");
