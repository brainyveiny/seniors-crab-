import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(path, deps) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)((id) => {
    assert.ok(Object.hasOwn(deps, id), id);
    return deps[id];
  }, result, result.exports);
  return result.exports;
}
const auth = "@/infrastructure/auth/";
const common = "@/infrastructure/seniors/";
const db = "@/infrastructure/database/prisma";
const api = "src/app/api/auth/seniors/";
const roles = ["student", "parent", "teacher", "school-admin"];
const counts = new Map();
let ip = "school-shared-ip";
let emailForSession;
let sessionEpoch;
let snapshotEpoch = 1;
let snapshotHash = "fixture-hash";
let rawUnavailable = false;
let rawCalls = 0;
let hashed = [];
let available = true;
let delivered = 0;
const readJson = async (req) => {
  try { const x = await req.json(); return x && typeof x === "object" && !Array.isArray(x) ? x : null; }
  catch { return null; }
};
const actualRate = load("src/infrastructure/seniors/rate-limit.ts", {
  "next/server": { NextResponse: Response },
  [db]: { isDatabaseConfigured: () => true, getPrismaClient: () => ({}) },
});
actualRate.setDistributedRateLimitStoreForTests({
  async readFixedWindow(key) {
    if (!available) throw new Error("Offline fixture");
    const count = counts.get(key);
    return count === undefined ? null : { count, resetAt: new Date(Date.now() + 60_000) };
  },
  async incrementFixedWindow(key, windowMs, now) {
    if (!available) throw new Error("Offline fixture");
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return { count, resetAt: new Date(now.getTime() + windowMs) };
  },
});
const rate = { ...actualRate, clientIpFromRequest: () => ip };
const fixtureUser = (email) => ({
  id: email, fullName: "Synthetic Pupil", email, userType: "student",
  passwordHash: "fixture-hash", tenantId: "test-school-id",
  tenant: { slug: "test-school", status: "active" },
});
const client = {
  platformUser: {
    findMany: async ({ where }) => where.email?.endsWith("@school.example.test") ? [fixtureUser(where.email)] : [],
    update: async ({ where }) => ({ id: where.id }),
  },
  $queryRaw: async (sql, email, slug) => {
    rawCalls++;
    if (rawUnavailable) throw Object.assign(new Error("private fixture details"), { code: "P2024" });
    assert.match(sql.join("?"), /LEFT JOIN "SeniorsSessionVersion"/);
    assert.match(sql.join("?"), /u."userType" = 'student'/);
    assert.equal(slug, "test-school");
    if (!email.endsWith("@school.example.test")) return [];
    const { tenant, ...row } = fixtureUser(email);
    return [{ ...row, passwordHash: snapshotHash, tenantSlug: tenant.slug,
      tenantStatus: tenant.status, preLoginTv: snapshotEpoch }];
  },
  $transaction: async (work) => work(client),
};
const store = {
  ChallengeStoreUnavailableError: class extends Error {},
  ChallengeCooldownError: class extends Error {},
  bindLoginCredential: () => "fixture-binding",
  issueOtpChallenge: async () => ({ rawToken: "fixture-token" }),
  verifyOtpAndIssueTicket: async () => ({ ok: false, reason: "invalid" }),
  readActiveVerifiedTicket: async () => ({ id: "fixture", email: "pupil@school.example.test" }),
  consumeTicketAtomic: async () => true,
};
const deps = {
  "node:crypto": { randomBytes: (n) => Buffer.alloc(n, 1) },
  "next/server": { NextResponse: Response, after: () => {} },
  [auth + "auth-constants"]: { SENIORS_ROLES: roles },
  [auth + "password"]: { verifyPassword: async (value, hash) => value === "correct8" && hash === "fixture-hash", hashPassword: async (password) => { hashed.push(password); return "new-hash"; } },
  [auth + "phone"]: { generateOtp: () => "123456" },
  [auth + "seniors-auth-challenges"]: store,
  [auth + "seniors-session-versions"]: { getUserSessionVersion: async () => 1, bumpUserSessionVersion: async () => 2 },
  [auth + "seniors-auth-session"]: {
    setSeniorsJoinRequestSessionCookie: () => {}, setSeniorsSchoolCookie: () => {},
    setSeniorsOtpChallengeCookie: () => {}, getSeniorsOtpTokenFromRequest: () => "fixture-token",
    getSeniorsAuthTicketTokenFromRequest: () => "fixture-ticket", clearSeniorsAuthTicketCookie: () => {},
  },
  [auth + "session"]: {
    clearAdminSessionCookie: () => {}, clearStudentSessionCookie: () => {},
    clearParentSessionCookie: () => {}, clearTeacherSessionCookie: () => {},
    setStudentSessionCookie: (_res, claims) => { emailForSession = claims.email; sessionEpoch = claims.tv; },
  },
  [auth + "super-admin-session"]: { clearSuperAdminSessionCookie: () => {} },
  [db]: { getPrismaClient: () => client, isDatabaseConfigured: () => true },
  [common + "rate-limit"]: rate,
  [common + "seniors-request"]: { readSeniorsJsonObject: readJson },
  [common + "seniors-join-requests"]: { findJoinRequestForLogin: async () => null },
  [common + "seniors-auth-cleanup"]: { scheduleSeniorsAuthStateCleanup: () => {} },
  [common + "seniors-repository"]: { trackSeniorsEvent: async () => {} },
  [common + "seniors-user-status"]: { isUserSuspended: async () => false },
  [common + "seniors-invitations"]: { resolveSeniorsActivationToken: async () => null },
  "next/headers": {},
  "@/shared/lib/seniors-platform-urls": { seniorsTenantPortalPath: () => "/test-school/student/home" },
  "@/infrastructure/notifications/email-service": { sendPlatformEmail: async () => { delivered++; return { status: "queued_dev" }; } },
  "@/infrastructure/notifications/msg91-otp-service": { isDevOtpExposed: () => false },
};
const request = (body) => new Request("http://local.test", { method: "POST", body: JSON.stringify(body) });
const login = load(api + "login/route.ts", deps);
const form = (email, password = "correct8") => ({ tenant: "test-school", email, password, role: "student" });
for (let i = 0; i < 500; i++) {
  const email = `pupil${i}@school.example.test`;
  const res = await login.POST(request(form(email)));
  assert.equal(res.status, 200, `distinct school NAT pupil ${i}: ${res.status}`);
  assert.equal(emailForSession, email);
}
assert.equal(rawCalls, 500);
assert.equal(sessionEpoch, 1);
console.log("500 distinct successful synthetic login route calls from one mocked shared IP passed.");
for (let i = 500; i < 600; i++) assert.equal((await login.POST(request(form(`pupil${i}@school.example.test`)))).status, 200);
assert.equal((await login.POST(request(form("pupil600@school.example.test")))).status, 429);
counts.clear();
for (let i = 0; i < 10; i++) {
  // Legitimate successful users must not consume the failure budget.
  assert.equal((await login.POST(request(form(`good${i}@school.example.test`)))).status, 200);
  assert.equal((await login.POST(request(form(`spray${i}@school.example.test`, "wrong")))).status, 401);
}
assert.equal((await login.POST(request(form("spray10@school.example.test", "wrong")))).status, 429);
assert.equal(counts.get("login:invalid-credentials:ip:school-shared-ip"), 10);
counts.clear();
for (let i = 0; i < 10; i++) assert.equal((await login.POST(request(form("pupil@school.example.test", "wrong")))).status, 401);
assert.equal((await login.POST(request(form("pupil@school.example.test", "wrong")))).status, 429);
counts.clear();
for (let i = 0; i < 25; i++) {
  ip = `fixture-ip-${i}`;
  assert.equal((await login.POST(request(form("pupil@school.example.test", "wrong")))).status, 401);
}
ip = "fixture-ip-new";
assert.equal((await login.POST(request(form("pupil@school.example.test", "wrong")))).status, 429);
counts.clear();
for (let i = 0; i < 10; i++) assert.equal((await login.POST(request({ ...form(`generic${i}@school.example.test`), tenant: "" }))).status, 200);
assert.equal((await login.POST(request({ ...form("generic10@school.example.test"), tenant: "" }))).status, 429);
counts.clear();
for (const input of [null, [], {}, { email: 1 }, { email: "x", password: 42 }, { email: "x", password: "y", role: 9 }]) {
  assert.equal((await login.POST(request(input))).status, 400);
}
assert.equal((await login.POST(new Request("http://local.test", { method: "POST", body: "{" }))).status, 400);
for (let i = 0; i < 3; i++) assert.equal((await login.POST(request({}))).status, 400);
assert.equal((await login.POST(request({}))).status, 429);
available = false;
assert.equal((await login.POST(request(form("pupil2@school.example.test")))).status, 503);
available = true;
counts.clear();
snapshotEpoch = 12;
assert.equal((await login.POST(request(form("epoch@school.example.test")))).status, 200);
assert.equal(sessionEpoch, 12);
snapshotHash = "changed-hash";
assert.equal((await login.POST(request(form("epoch@school.example.test")))).status, 401);
snapshotHash = "fixture-hash";
rawUnavailable = true;
const busy = await login.POST(request(form("busy@school.example.test")));
assert.equal(busy.status, 503);
assert.equal(busy.headers.get("Retry-After"), "2");
assert.doesNotMatch(await busy.text(), /private fixture/);
rawUnavailable = false;
snapshotEpoch = 1;
console.log("Aggregate hard cap, strict network failed-credential cap, both account limits, malformed-request protection and fail-closed admission passed.");

const oversized = "😀".repeat(19); // 76 UTF-8 bytes, only 38 UTF-16 code units
const maxBytes = "😀".repeat(18); // 72 UTF-8 bytes
for (const route of ["verify-email-otp/route.ts", "forgot-password/verify-otp/route.ts"]) {
  const endpoint = load(api + route, deps);
  for (const bad of [null, {}, { email: 42, otp: "123456" }, { email: "x", otp: 42 }]) {
    assert.equal((await endpoint.POST(request(bad))).status, 400);
  }
  assert.equal((await endpoint.POST(new Request("http://local.test", { method: "POST", body: "{" }))).status, 400);
}
counts.clear();
const create = load(api + "request-email-otp/route.ts", deps);
const originalEnv = process.env.NODE_ENV;
process.env.NODE_ENV = "production";
for (const bad of ["short77", oversized]) {
  assert.equal((await create.POST(request({ email: "pupil@school.example.test", password: bad, mode: "signup" }))).status, 400);
}
assert.equal(hashed.length, 0);
assert.equal((await create.POST(request({ email: "pupil@school.example.test", password: maxBytes, mode: "signup" }))).status, 200);
assert.deepEqual(hashed, [maxBytes]);
if (originalEnv === undefined) delete process.env.NODE_ENV;
else process.env.NODE_ENV = originalEnv;
counts.clear();
const reset = load(api + "forgot-password/reset/route.ts", deps);
for (const bad of ["short77", oversized]) {
  assert.equal((await reset.POST(request({ newPassword: bad, role: "student" }))).status, 400);
}
assert.equal(hashed.length, 1);
assert.equal((await reset.POST(request({ newPassword: maxBytes, role: "student" }))).status, 200);
assert.deepEqual(hashed, [maxBytes, maxBytes]);
counts.clear();
const invite = load(api + "activate-invite/route.ts", deps);
for (const bad of ["short77", oversized]) {
  assert.equal((await invite.POST(request({ token: "fake-invite", password: bad }))).status, 400);
}
assert.equal((await invite.POST(request({ token: "fake-invite", password: maxBytes }))).status, 410); // syntactically valid, fake token invalid
assert.equal(delivered, 0);
console.log("Malformed verification DTOs and new password byte-boundary checks passed; no provider called or real account accessed.");
