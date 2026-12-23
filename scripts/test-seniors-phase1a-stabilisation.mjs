import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import os from "node:os";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();

function loadTsModule(relPath, mocks = {}) {
  const absPath = path.resolve(ROOT, relPath);
  const src = fs.readFileSync(absPath, "utf8");
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const localRequire = Module.createRequire(absPath);
  const customRequire = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id];
    }
    if (id.startsWith("@/")) {
      const mapped = path.resolve(ROOT, "src", id.slice(2));
      for (const ext of [".ts", ".tsx", ".js", ""]) {
        const candidate = mapped + ext;
        if (fs.existsSync(candidate) && candidate.endsWith(".ts")) {
          return loadTsModule(path.relative(ROOT, candidate), mocks);
        }
      }
      return localRequire(mapped);
    }
    return localRequire(id);
  };

  const fn = new Function("exports", "require", "module", "__filename", "__dirname", transpiled);
  fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
  return mod.exports;
}

console.log("Starting Seniors Phase 1A Stabilisation Regression Suite...\n");

// ---------------------------------------------------------------------------
// 1. Actual rate-limit.ts behavior & contract
// ---------------------------------------------------------------------------
const rateLimitMod = loadTsModule("src/infrastructure/seniors/rate-limit.ts", {
  "next/server": makeNextServerMock(),
  "@/infrastructure/database/prisma": {
    isDatabaseConfigured: () => true,
    getPrismaClient: () => ({}),
  },
});
const {
  checkRateLimit,
  clientIpFromRequest,
  resetRateLimitBucketsForTests,
  setDistributedRateLimitStoreForTests,
} = rateLimitMod;

resetRateLimitBucketsForTests();
assert.equal(typeof checkRateLimit("test:init", 2, 1000), "boolean", "checkRateLimit must return boolean");
resetRateLimitBucketsForTests();

assert.equal(checkRateLimit("test:limit", 3, 60_000), true, "1st request allowed");
assert.equal(checkRateLimit("test:limit", 3, 60_000), true, "2nd request allowed");
assert.equal(checkRateLimit("test:limit", 3, 60_000), true, "3rd request allowed");
assert.equal(checkRateLimit("test:limit", 3, 60_000), false, "4th request blocked");
assert.equal(checkRateLimit("test:other", 3, 60_000), true, "Distinct key remains allowed");

assert.equal(checkRateLimit("test:zero", 0, 1000), false, "Zero maxRequests denied");
assert.equal(checkRateLimit("test:negwin", 5, 0), false, "Zero windowMs denied");

// Window expiration test
resetRateLimitBucketsForTests();
assert.equal(checkRateLimit("test:expire", 1, 25), true);
assert.equal(checkRateLimit("test:expire", 1, 25), false);
await new Promise((r) => setTimeout(r, 40));
assert.equal(checkRateLimit("test:expire", 1, 25), true, "Window resets after expiry");

assert.equal(
  clientIpFromRequest({ headers: new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }) }),
  "203.0.113.5",
);
assert.equal(
  clientIpFromRequest({ headers: new Headers({ "x-real-ip": "198.51.100.2" }) }),
  "198.51.100.2",
);
assert.equal(clientIpFromRequest({ headers: new Headers() }), "unknown");
console.log("✔ Test 1: Real rate-limit.ts contract, windowing, key isolation & IP extraction passed");

// ---------------------------------------------------------------------------
// 2. Real API route handlers respect rate-limit contract (no false 429; blocks over limit)
// ---------------------------------------------------------------------------
function makeNextServerMock() {
  return {
    NextResponse: {
      json(body, init = {}) {
        return {
          status: init.status ?? 200,
          body,
          cookies: { set() {}, delete() {} },
        };
      },
    },
  };
}

function makeReq(ip, bodyObj = {}) {
  return {
    headers: new Headers({ "x-forwarded-for": ip }),
    nextUrl: new URL("http://127.0.0.1:3000/test"),
    async json() {
      return bodyObj;
    },
  };
}

const nextServerMock = makeNextServerMock();
const commonRouteMocks = {
  "next/server": nextServerMock,
  "@/infrastructure/seniors/rate-limit": rateLimitMod,
  "@/infrastructure/database/prisma": {
    isDatabaseConfigured: () => true,
    getPrismaClient: () => ({}),
  },
  "@/infrastructure/auth/password": { verifyPassword: async () => false, hashPassword: async () => "" },
  "@/infrastructure/auth/phone": { generateOtp: () => "123456" },
  "@/infrastructure/notifications/email-service": { sendPlatformEmail: async () => ({ status: "queued_dev" }) },
  "@/infrastructure/notifications/msg91-otp-service": { isDevOtpExposed: () => false },
  "@/infrastructure/auth/auth-constants": { SENIORS_ROLES: ["student", "teacher", "parent", "school-admin"] },
  "@/infrastructure/auth/session": {
    clearAdminSessionCookie() {},
    clearParentSessionCookie() {},
    clearStudentSessionCookie() {},
    clearTeacherSessionCookie() {},
    setAdminSessionCookie: async () => {},
    setParentSessionCookie: async () => {},
    setStudentSessionCookie: async () => {},
    setTeacherSessionCookie: async () => {},
  },
  "@/infrastructure/auth/seniors-auth-session": {
    setSeniorsJoinRequestSessionCookie: async () => {},
    setSeniorsOtpChallengeCookie: () => {},
    getSeniorsOtpTokenFromRequest: () => null,
    clearSeniorsOtpChallengeCookie() {},
    setSeniorsAuthTicketCookie: () => {},
    getSeniorsAuthTicketTokenFromRequest: () => null,
    clearSeniorsAuthTicketCookie() {},
    setSeniorsSchoolCookie() {},
    clearSeniorsSchoolCookie() {},
  },
  "@/infrastructure/auth/seniors-auth-challenges": {
    ChallengeStoreUnavailableError: class extends Error {},
    ChallengeCooldownError: class extends Error { retryAfterSeconds = 60; },
    issueOtpChallenge: async () => ({ rawToken: "tok", challengeId: "c1", expiresAt: new Date(Date.now() + 600_000) }),
    verifyOtpAndIssueTicket: async () => ({ ok: false, reason: "invalid" }),
    readActiveVerifiedTicket: async () => null,
    consumeTicketAtomic: async () => false,
  },
  "@/infrastructure/auth/seniors-session-versions": {
    bumpUserSessionVersion: async () => 2,
    bumpUsersSessionVersion: async () => {},
    getUserSessionVersion: async () => 1,
    SessionRevocationStoreError: class extends Error {},
  },
  "@/infrastructure/auth/super-admin-session": { clearSuperAdminSessionCookie() {} },
  "@/infrastructure/seniors/seniors-invitations": { resolveSeniorsActivationToken: async () => null },
  "@/infrastructure/seniors/seniors-user-status": { isUserSuspended: async () => false, SUSPENDED_LOGIN_MESSAGE: "suspended" },
  "@/infrastructure/seniors/seniors-join-requests": { findJoinRequestForLogin: async () => null },
  "@/infrastructure/seniors/seniors-repository": { trackSeniorsEvent: async () => {} },
  "@/shared/lib/seniors-platform-urls": {
    SENIORS_REQUEST_STATUS_PATH: "/seniors/request-status",
    SENIORS_SCHOOL_COOKIE: "seniors_school",
    seniorsTenantPortalPath: () => "/school/student/home",
  },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireStudentApi: async () => ({ session: { userId: "stu-1" }, tenantId: "ten-1" }),
    isApiError: (v) => Boolean(v && typeof v.status === "number"),
  },
  "@/application/seniors/ai-doubt-solver": {
    askSeniorsDoubt: async () => ({ answer: "ok" }),
    getSeniorsDoubtSafetyResponse: () => null,
    SeniorsDoubtSolverOfflineError: class extends Error {},
    deleteSeniorsAiThread: async () => true,
    listSeniorsAiThreads: async () => [],
    loadSeniorsAiThread: async () => null,
  },
  "@/infrastructure/ai/seniors-llm": {
    completeSeniorsChat: async () => "calm reply",
    isSeniorsLlmConfigured: () => false,
    SeniorsLlmError: class extends Error { statusCode = 500; retryable = false; },
  },
};

const rateLimitedRoutes = [
  { file: "src/app/api/auth/seniors/login/route.ts", limit: 10, body: {}, ctx: undefined },
  { file: "src/app/api/auth/seniors/activate-invite/route.ts", limit: 10, body: { password: "short" }, ctx: undefined },
  { file: "src/app/api/auth/seniors/forgot-password/request-otp/route.ts", limit: 5, body: {}, ctx: undefined },
  { file: "src/app/api/auth/seniors/forgot-password/verify-otp/route.ts", limit: 5, body: { email: "a@b.com", otp: "123456" }, ctx: undefined },
  { file: "src/app/api/auth/seniors/forgot-password/reset/route.ts", limit: 5, body: {}, ctx: undefined },
  { file: "src/app/api/tenants/[slug]/seniors/ai/doubts/route.ts", limit: 20, body: { question: "hi" }, ctx: { params: Promise.resolve({ slug: "demo" }) } },
  // Public wellbeing resources deliberately have no quota; see test-seniors-wellness-safety.mjs.
];

for (const spec of rateLimitedRoutes) {
  resetRateLimitBucketsForTests();
  const distBuckets = new Map();
  setDistributedRateLimitStoreForTests({
    async incrementFixedWindow(key, windowMs, now) {
      const cur = distBuckets.get(key);
      if (!cur || cur.resetAt <= now) {
        const entry = { count: 1, resetAt: new Date(now.getTime() + windowMs) };
        distBuckets.set(key, entry);
        return entry;
      }
      cur.count += 1;
      return cur;
    },
  });
  const routeMod = loadTsModule(spec.file, commonRouteMocks);
  for (let i = 1; i <= spec.limit; i++) {
    const res = await routeMod.POST(makeReq("198.51.100.77", spec.body), spec.ctx);
    assert.notEqual(res.status, 429, `${spec.file} call #${i} within limit must not 429 (got ${res.status})`);
  }
  const blocked = await routeMod.POST(makeReq("198.51.100.77", spec.body), spec.ctx);
  assert.equal(blocked.status, 429, `${spec.file} call #${spec.limit + 1} exceeding limit must return 429`);
}
console.log(`✔ Test 2: All ${rateLimitedRoutes.length} rate-limited API route handlers allow 1..N and enforce 429 at N+1`);

// ---------------------------------------------------------------------------
// 3. media/upload GET route permission checks
// ---------------------------------------------------------------------------
function makeMediaUploadRoute({ teacherAllowed, adminAllowed }) {
  return loadTsModule("src/app/api/tenants/[slug]/seniors/media/upload/route.ts", {
    "next/server": nextServerMock,
    "@/infrastructure/database/tenant-repository": { findTenantBySlug: async () => null },
    "@/infrastructure/seniors/seniors-api-auth": {
      isApiError: (v) => Boolean(v && typeof v.status === "number"),
      requireTeacherApi: async () =>
        teacherAllowed ? { session: { userId: "t1" }, tenantId: "ten1" } : { status: 401, body: { error: "Teacher login required" } },
      requireSchoolAdminApi: async () =>
        adminAllowed ? { session: { userId: "a1" }, tenantId: "ten1" } : { status: 401, body: { error: "Admin login required" } },
      requireStudentApi: async () => ({ session: { userId: "s1" }, tenantId: "ten1" }),
    },
    "@/infrastructure/storage/r2-config": { isR2Configured: () => false },
    "@/infrastructure/storage/firebase-storage": { isFirebaseStorageConfigured: () => false },
    "@/infrastructure/storage/seniors-upload": { storeSeniorsUpload: async () => ({}) },
    "@/shared/lib/academy-image-limits": {
      ACADEMY_IMAGE_MAX_BYTES: 1024,
      ACADEMY_IMAGE_MAX_MB: 1,
      isAllowedAcademyImageMime: () => true,
    },
  });
}

const unauthGet = await makeMediaUploadRoute({ teacherAllowed: false, adminAllowed: false }).GET(
  makeReq("1.1.1.1"),
  { params: Promise.resolve({ slug: "demo" }) },
);
assert.equal(unauthGet.status, 401, "Unauthenticated/student media GET must return 401");
assert.equal(unauthGet.body.r2, undefined, "Unauthorized media GET must not leak config");

const teacherGet = await makeMediaUploadRoute({ teacherAllowed: true, adminAllowed: false }).GET(
  makeReq("1.1.1.1"),
  { params: Promise.resolve({ slug: "demo" }) },
);
assert.equal(teacherGet.status, 200, "Teacher media GET allowed");
assert.equal(teacherGet.body.db, true);

const adminGet = await makeMediaUploadRoute({ teacherAllowed: false, adminAllowed: true }).GET(
  makeReq("1.1.1.1"),
  { params: Promise.resolve({ slug: "demo" }) },
);
assert.equal(adminGet.status, 200, "Admin media GET allowed");
console.log("✔ Test 3: Real media/upload GET handler enforces teacher/admin authorization");

// ---------------------------------------------------------------------------
// 4. pg-pool-config.ts strict TLS & CA trust behavior
// ---------------------------------------------------------------------------
const pgConfigMod = loadTsModule("src/infrastructure/database/pg-pool-config.ts");
const { buildPgPoolConfig, isLocalDatabaseUrl, withoutSslMode } = pgConfigMod;

assert.equal(isLocalDatabaseUrl("postgresql://postgres:pw@localhost:5432/seniors"), true);
assert.equal(isLocalDatabaseUrl("postgresql://postgres:pw@127.0.0.1:5432/seniors"), true);
assert.equal(isLocalDatabaseUrl("postgresql://postgres:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"), false);

assert.equal(
  withoutSslMode("postgresql://u:p@host:6543/db?sslmode=require&sslrootcert=ca.crt&pgbouncer=true"),
  "postgresql://u:p@host:6543/db?pgbouncer=true",
);

const prevReject = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
const prevCa = process.env.DATABASE_SSL_CA;
const prevCaPath = process.env.DATABASE_SSL_CA_PATH;
try {
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = "false";
  delete process.env.DATABASE_SSL_CA;
  delete process.env.DATABASE_SSL_CA_PATH;

  const remoteDefault = buildPgPoolConfig("postgresql://u:p@remote.db.example:6543/postgres");
  assert.equal(
    remoteDefault.ssl.rejectUnauthorized,
    true,
    "Remote TLS must NEVER disable rejectUnauthorized even if DATABASE_SSL_REJECT_UNAUTHORIZED=false",
  );
  assert.equal(remoteDefault.ssl.ca, undefined);

  process.env.DATABASE_SSL_CA = "-----BEGIN CERTIFICATE-----\\nTESTCA\\n-----END CERTIFICATE-----";
  const withInlineCa = buildPgPoolConfig("postgresql://u:p@remote.db.example:6543/postgres");
  assert.equal(withInlineCa.ssl.rejectUnauthorized, true);
  assert.ok(withInlineCa.ssl.ca.includes("\nTESTCA\n"), "Escaped newlines normalized in DATABASE_SSL_CA");
  delete process.env.DATABASE_SSL_CA;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "seniors-ca-test-"));
  const caFile = path.join(tmpDir, "test-ca.crt");
  fs.writeFileSync(caFile, "-----BEGIN CERTIFICATE-----\nFILECA\n-----END CERTIFICATE-----\n", "utf8");
  try {
    const withQueryCa = buildPgPoolConfig(
      `postgresql://u:p@remote.db.example:6543/postgres?sslrootcert=${encodeURIComponent(caFile)}`,
    );
    assert.equal(withQueryCa.ssl.rejectUnauthorized, true);
    assert.ok(withQueryCa.ssl.ca.includes("FILECA"));

    assert.throws(
      () => buildPgPoolConfig("postgresql://u:p@remote.db.example:6543/postgres?sslrootcert=/nonexistent/missing.crt"),
      /Failed to read configured PostgreSQL CA certificate/,
      "Missing CA path must throw explicitly rather than falling back to insecure TLS",
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
} finally {
  if (prevReject === undefined) delete process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  else process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = prevReject;
  if (prevCa === undefined) delete process.env.DATABASE_SSL_CA;
  else process.env.DATABASE_SSL_CA = prevCa;
  if (prevCaPath === undefined) delete process.env.DATABASE_SSL_CA_PATH;
  else process.env.DATABASE_SSL_CA_PATH = prevCaPath;
}
console.log("✔ Test 4: Real pg-pool-config.ts enforces rejectUnauthorized=true and resolves CA cleanly");
console.log("\nALL PHASE 1A STABILISATION REGRESSION TESTS PASSED!");
