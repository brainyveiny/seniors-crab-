import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();

// ---------------------------------------------------------------------------
// Explicit safety check: offline isolated suite must never touch live Supabase.
// ---------------------------------------------------------------------------
function assertNotLiveSupabaseUrl(url) {
  if (!url) return;
  if (/supabase\.co|pooler\.supabase\.com/i.test(url)) {
    throw new Error(
      "SAFETY ABORT: Phase 1B isolated tests must never connect to live Supabase.",
    );
  }
}

assertNotLiveSupabaseUrl("postgresql://test:test@127.0.0.1:5432/seniors_test_isolated");

// In-memory isolated relational DB state (two independent schools + super admin)
function createIsolatedDbState() {
  let seq = 1;
  const nextId = (p) => `${p}_${seq++}`;

  const state = {
    tenants: [
      {
        id: "ten_alpha",
        slug: "alpha-high",
        platformName: "Alpha High",
        activeTemplateId: "seniors-platform",
        status: "active",
      },
      {
        id: "ten_beta",
        slug: "beta-academy",
        platformName: "Beta Academy",
        activeTemplateId: "seniors-platform",
        status: "active",
      },
    ],
    users: [],
    parentChildren: [],
    joinRequests: [],
    suspensions: [],
    classes: [
      { id: "cls_alpha_10a", tenantId: "ten_alpha", name: "Class 10", section: "A" },
      { id: "cls_beta_10a", tenantId: "ten_beta", name: "Class 10", section: "A" },
    ],
    subjects: [
      { id: "sub_alpha_math", tenantId: "ten_alpha", classId: "cls_alpha_10a", name: "Math" },
    ],
    studentProfiles: [],
    teacherAssignments: [],
    authChallenges: [],
    sessionVersions: new Map(),
    rateBuckets: new Map(),
    superAdmins: [],
    auditLogs: [],
  };

  function matchWhere(row, where = {}) {
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === "tenant" && typeof cond === "object" && cond !== null) {
        const tenant = state.tenants.find((t) => t.id === row.tenantId);
        if (!tenant || !matchWhere(tenant, cond)) return false;
        continue;
      }
      if (k === "NOT" && typeof cond === "object" && cond !== null) {
        if (matchWhere(row, cond)) return false;
        continue;
      }
      if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
        const val = row[k];
        if ("in" in cond) {
          if (!cond.in.includes(val)) return false;
        }
        if ("gt" in cond) {
          if (typeof cond.gt === "number" ? !(typeof val === "number" && val > cond.gt) : !(val instanceof Date && val > cond.gt)) return false;
        }
        if ("gte" in cond) {
          if (typeof cond.gte === "number" ? !(typeof val === "number" && val >= cond.gte) : !(val instanceof Date && val >= cond.gte)) return false;
        }
        if ("lt" in cond) {
          if (typeof cond.lt === "number" ? !(typeof val === "number" && val < cond.lt) : !(val instanceof Date && val < cond.lt)) return false;
        }
        if ("contains" in cond) {
          if (typeof val !== "string" || !val.toLowerCase().includes(String(cond.contains).toLowerCase())) {
            return false;
          }
        }
        continue;
      }
      if (row[k] !== cond) return false;
    }
    return true;
  }

  function applyData(row, data) {
    const out = { ...row };
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in v) {
        out[k] = Number(out[k] ?? 0) + Number(v.increment);
      } else {
        out[k] = v;
      }
    }
    out.updatedAt = new Date();
    return out;
  }

  const prisma = {
    tenant: {
      async findUnique({ where }) {
        return state.tenants.find((t) => matchWhere(t, where)) ?? null;
      },
      async findFirst({ where }) {
        return state.tenants.find((t) => matchWhere(t, where)) ?? null;
      },
    },
    platformUser: {
      async findMany({ where, orderBy, take }) {
        let rows = state.users
          .filter((u) => matchWhere(u, where))
          .map((u) => ({
            ...u,
            tenant: state.tenants.find((t) => t.id === u.tenantId) ?? null,
          }));
        if (orderBy?.joinedAt === "asc") {
          rows.sort((a, b) => a.joinedAt - b.joinedAt);
        }
        if (typeof take === "number") rows = rows.slice(0, take);
        return rows;
      },
      async findFirst({ where }) {
        const u = state.users.find((x) => matchWhere(x, where));
        if (!u) return null;
        return { ...u, tenant: state.tenants.find((t) => t.id === u.tenantId) ?? null };
      },
      async findUnique({ where }) {
        const u = state.users.find((x) => matchWhere(x, where));
        if (!u) return null;
        return { ...u, tenant: state.tenants.find((t) => t.id === u.tenantId) ?? null };
      },
      async create({ data }) {
        const row = {
          id: data.id || nextId("usr"),
          phone: "",
          isInternational: false,
          phoneVerified: false,
          emailVerified: false,
          source: "admin",
          lastLoginAt: null,
          joinedAt: new Date(),
          ...data,
        };
        state.users.push(row);
        return { ...row };
      },
      async update({ where, data }) {
        const idx = state.users.findIndex((x) => matchWhere(x, where));
        if (idx === -1) throw new Error("User not found");
        state.users[idx] = applyData(state.users[idx], data);
        return { ...state.users[idx] };
      },
      async updateMany({ where, data }) {
        let count = 0;
        state.users = state.users.map((u) => {
          if (matchWhere(u, where)) {
            count += 1;
            return applyData(u, data);
          }
          return u;
        });
        return { count };
      },
      async delete({ where }) {
        const idx = state.users.findIndex((x) => matchWhere(x, where));
        if (idx === -1) throw new Error("User not found");
        const [removed] = state.users.splice(idx, 1);
        return removed;
      },
    },
    seniorsClass: {
      async findFirst({ where }) {
        return state.classes.find((c) => matchWhere(c, where)) ?? null;
      },
    },
    seniorsSubject: {
      async findFirst({ where }) {
        return state.subjects.find((s) => matchWhere(s, where)) ?? null;
      },
    },
    seniorsStudentProfile: {
      async create({ data }) {
        const row = { id: nextId("prof"), ...data };
        state.studentProfiles.push(row);
        return row;
      },
    },
    seniorsTeacherAssignment: {
      async createMany({ data }) {
        for (const d of data) state.teacherAssignments.push({ id: nextId("ta"), ...d });
        return { count: data.length };
      },
    },
    seniorsParentChild: {
      async findMany({ where }) {
        return state.parentChildren.filter((l) => matchWhere(l, where));
      },
      async createMany({ data, skipDuplicates }) {
        let count = 0;
        for (const d of data) {
          const exists = state.parentChildren.some(
            (l) => l.parentId === d.parentId && l.studentId === d.studentId,
          );
          if (exists) {
            if (skipDuplicates) continue;
            throw new Error("Unique constraint failed on SeniorsParentChild");
          }
          state.parentChildren.push({ id: nextId("pc"), createdAt: new Date(), ...d });
          count += 1;
        }
        return { count };
      },
      async upsert({ where, create }) {
        const key = where.parentId_studentId;
        const found = state.parentChildren.find(
          (l) => l.parentId === key.parentId && l.studentId === key.studentId,
        );
        if (found) return found;
        const row = { id: nextId("pc"), createdAt: new Date(), ...create };
        state.parentChildren.push(row);
        return row;
      },
    },
    seniorsJoinRequest: {
      async findMany({ where, orderBy }) {
        const rows = state.joinRequests
          .filter((r) => matchWhere(r, where))
          .map((r) => ({
            ...r,
            tenant: state.tenants.find((t) => t.id === r.tenantId) ?? null,
          }));
        if (orderBy?.updatedAt === "desc") rows.sort((a, b) => b.updatedAt - a.updatedAt);
        return rows;
      },
      async findFirst({ where, orderBy }) {
        let rows = state.joinRequests.filter((r) => matchWhere(r, where));
        if (orderBy?.updatedAt === "desc") rows.sort((a, b) => b.updatedAt - a.updatedAt);
        const r = rows[0];
        if (!r) return null;
        return { ...r, tenant: state.tenants.find((t) => t.id === r.tenantId) ?? null };
      },
      async create({ data }) {
        const now = new Date();
        const row = { id: nextId("jr"), createdAt: now, updatedAt: now, ...data };
        state.joinRequests.push(row);
        return { ...row };
      },
      async update({ where, data }) {
        const idx = state.joinRequests.findIndex((r) => matchWhere(r, where));
        if (idx === -1) throw new Error("JoinRequest not found");
        state.joinRequests[idx] = applyData(state.joinRequests[idx], data);
        return { ...state.joinRequests[idx] };
      },
      async updateMany({ where, data }) {
        let count = 0;
        state.joinRequests = state.joinRequests.map((r) => {
          if (matchWhere(r, where)) {
            count += 1;
            return applyData(r, data);
          }
          return r;
        });
        return { count };
      },
    },
    seniorsUserSuspension: {
      async findFirst({ where }) {
        return state.suspensions.find((s) => matchWhere(s, where)) ?? null;
      },
      async findMany({ where }) {
        return state.suspensions.filter((s) => matchWhere(s, where));
      },
      async upsert({ where, create, update }) {
        const idx = state.suspensions.findIndex((s) => s.userId === where.userId);
        if (idx >= 0) {
          state.suspensions[idx] = applyData(state.suspensions[idx], update);
          return state.suspensions[idx];
        }
        const row = { id: nextId("susp"), createdAt: new Date(), ...create };
        state.suspensions.push(row);
        return row;
      },
      async deleteMany({ where }) {
        const before = state.suspensions.length;
        state.suspensions = state.suspensions.filter((s) => !matchWhere(s, where));
        return { count: before - state.suspensions.length };
      },
    },
    seniorsAuthChallenge: {
      async findFirst({ where, orderBy }) {
        let rows = state.authChallenges.filter((c) => matchWhere(c, where));
        if (orderBy?.createdAt === "desc") rows.sort((a, b) => b.createdAt - a.createdAt);
        return rows[0] ? { ...rows[0] } : null;
      },
      async findUnique({ where }) {
        const row = state.authChallenges.find((c) => matchWhere(c, where));
        return row ? { ...row } : null;
      },
      async count({ where }) {
        return state.authChallenges.filter((c) => matchWhere(c, where)).length;
      },
      async create({ data }) {
        const now = new Date();
        const row = {
          id: nextId("chg"),
          createdAt: now,
          updatedAt: now,
          consumedAt: null,
          supersededAt: null,
          ...data,
        };
        state.authChallenges.push(row);
        return { ...row };
      },
      async updateMany({ where, data }) {
        let count = 0;
        state.authChallenges = state.authChallenges.map((c) => {
          if (matchWhere(c, where)) {
            count += 1;
            return applyData(c, data);
          }
          return c;
        });
        return { count };
      },
    },
    seniorsSessionVersion: {
      async findUnique({ where }) {
        const version = state.sessionVersions.get(where.subjectKey);
        return version === undefined ? null : { subjectKey: where.subjectKey, version };
      },
      async upsert({ where, create, update }) {
        const current = state.sessionVersions.get(where.subjectKey);
        if (current === undefined) {
          state.sessionVersions.set(where.subjectKey, create.version);
          return { subjectKey: where.subjectKey, version: create.version };
        }
        const inc = update?.version?.increment ?? 0;
        const next = current + inc;
        state.sessionVersions.set(where.subjectKey, next);
        return { subjectKey: where.subjectKey, version: next };
      },
    },
    platformSuperAdmin: {
      async findUnique({ where }) {
        return state.superAdmins.find((a) => matchWhere(a, where)) ?? null;
      },
      async count() {
        return state.superAdmins.length;
      },
      async create({ data }) {
        const row = { id: nextId("sa"), isActive: true, createdAt: new Date(), updatedAt: new Date(), ...data };
        state.superAdmins.push(row);
        return { ...row };
      },
      async update({ where, data }) {
        const idx = state.superAdmins.findIndex((a) => matchWhere(a, where));
        if (idx === -1) throw new Error("SuperAdmin not found");
        state.superAdmins[idx] = applyData(state.superAdmins[idx], data);
        return { ...state.superAdmins[idx] };
      },
    },
    async $transaction(fn) {
      const snap = {
        users: state.users.map((x) => ({ ...x })),
        joinRequests: state.joinRequests.map((x) => ({ ...x })),
        parentChildren: state.parentChildren.map((x) => ({ ...x })),
        authChallenges: state.authChallenges.map((x) => ({ ...x })),
        studentProfiles: state.studentProfiles.map((x) => ({ ...x })),
        teacherAssignments: state.teacherAssignments.map((x) => ({ ...x })),
      };
      try {
        return await fn(prisma);
      } catch (err) {
        state.users = snap.users;
        state.joinRequests = snap.joinRequests;
        state.parentChildren = snap.parentChildren;
        state.authChallenges = snap.authChallenges;
        state.studentProfiles = snap.studentProfiles;
        state.teacherAssignments = snap.teacherAssignments;
        throw err;
      }
    },
  };

  return { state, prisma };
}

function makeNextServerMock() {
  class MockNextResponse {
    constructor(body, init = {}) {
      this.status = init.status ?? 200;
      this.body = body;
      this.headers = new Headers(init.headers ?? {});
      this._cookies = new Map();
      const self = this;
      this.cookies = {
        set(name, value, opts = {}) {
          self._cookies.set(name, { value, opts });
        },
        delete(name) {
          self._cookies.delete(name);
        },
        get(name) {
          return self._cookies.get(name);
        },
      };
    }
    async json() {
      return this.body;
    }
    static json(body, init = {}) {
      return new MockNextResponse(body, init);
    }
    static redirect(url) {
      return new MockNextResponse(null, { status: 307, headers: { location: String(url) } });
    }
  }
  return { NextResponse: MockNextResponse };
}

function makeMockRequest(bodyObj, cookieMap = {}, headersObj = {}) {
  const headers = new Headers(headersObj);
  return {
    headers,
    cookies: {
      get(name) {
        return cookieMap[name] !== undefined ? { value: cookieMap[name] } : undefined;
      },
    },
    async json() {
      return bodyObj;
    },
    nextUrl: new URL("http://127.0.0.1:3000/api/test"),
  };
}

function loadTsModuleFactory(mocks = {}, cache = new Map()) {
  function load(relPath) {
    const absPath = path.resolve(ROOT, relPath);
    if (cache.has(absPath)) return cache.get(absPath);
    const src = fs.readFileSync(absPath, "utf8");
    const transpiled = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;

    const mod = { exports: {} };
    cache.set(absPath, mod.exports);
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
            return load(path.relative(ROOT, candidate));
          }
        }
        return localRequire(mapped);
      }
      return localRequire(id);
    };

    const fn = new Function("exports", "require", "module", "__filename", "__dirname", transpiled);
    fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    Object.defineProperties(
      cache.get(absPath),
      Object.getOwnPropertyDescriptors(mod.exports),
    );
    return mod.exports;
  }
  return load;
}

console.log("Starting Seniors Phase 1B Security & Auth Regression Suite...\n");

// ---------------------------------------------------------------------------
// 1. Setup isolated harness
// ---------------------------------------------------------------------------
process.env.AUTH_SECRET = "phase1b-isolated-test-secret-0123456789abcdef";
process.env.SUPER_ADMIN_EMAIL = "root@seniors.test";
process.env.SUPER_ADMIN_PASSWORD = "BootstrapStrongPassword#2026";
delete process.env.SENIORS_EXPOSE_DEV_OTP;

const { state, prisma } = createIsolatedDbState();
const sentEmails = [];
let mockCookiesStore = {};
let failNextDistribution = false;

const distributedRateStore = {
  async readFixedWindow(key) {
    if (failNextDistribution) throw new Error("Simulated PG connection timeout");
    return state.rateBuckets.get(key) ?? null;
  },
  async incrementFixedWindow(key, windowMs, now) {
    if (failNextDistribution) {
      throw new Error("Simulated PG connection timeout");
    }
    const cur = state.rateBuckets.get(key);
    if (!cur || cur.resetAt <= now) {
      const entry = { count: 1, resetAt: new Date(now.getTime() + windowMs) };
      state.rateBuckets.set(key, entry);
      return { ...entry };
    }
    cur.count += 1;
    return { ...cur };
  },
};

const mocks = {
  "next/server": makeNextServerMock(),
  "next/headers": {
    async cookies() {
      return {
        get(name) {
          return mockCookiesStore[name] !== undefined
            ? { value: mockCookiesStore[name] }
            : undefined;
        },
      };
    },
  },
  "next/cache": {
    revalidateTag() {},
    unstable_cache(fn) {
      return fn;
    },
  },
  "react": {
    cache(fn) {
      return fn;
    },
  },
  "@/infrastructure/database/prisma": {
    getPrismaClient: () => prisma,
    isDatabaseConfigured: () => true,
  },
  "@/infrastructure/database/tenant-repository": {
    async findTenantBySlug(slug) {
      return state.tenants.find((t) => t.slug === slug) ?? null;
    },
  },
  "@/infrastructure/notifications/email-service": {
    async sendPlatformEmail(payload) {
      sentEmails.push(payload);
      return { status: "queued_dev" };
    },
  },
  "@/infrastructure/notifications/msg91-otp-service": {
    isDevOtpExposed: () => false,
  },
  "@/infrastructure/seniors/seniors-repository": {
    async trackSeniorsEvent() {},
  },
  "@/infrastructure/seniors/seniors-dashboard-cache": {
    revalidateSeniorsDashboards() {},
  },
  "@/infrastructure/seniors/platform-audit": {
    async logPlatformAction(actor, action, meta) {
      state.auditLogs.push({ actor, action, meta });
    },
  },
};

const load = loadTsModuleFactory(mocks);

const rateLimitMod = load("src/infrastructure/seniors/rate-limit.ts");
rateLimitMod.setDistributedRateLimitStoreForTests(distributedRateStore);

const passwordMod = load("src/infrastructure/auth/password.ts");
const challengeMod = load("src/infrastructure/auth/seniors-auth-challenges.ts");
const authSessionMod = load("src/infrastructure/auth/seniors-auth-session.ts");
const sessionMod = load("src/infrastructure/auth/session.ts");
const apiAuthMod = load("src/infrastructure/seniors/seniors-api-auth.ts");
const joinReqMod = load("src/infrastructure/seniors/seniors-join-requests.ts");
const userStatusMod = load("src/infrastructure/seniors/seniors-user-status.ts");
const userGuardMod = load("src/infrastructure/seniors/seniors-user-guard.ts");
const mutationsMod = load("src/infrastructure/seniors/seniors-mutations.ts");
const superAdminGuardMod = load("src/infrastructure/auth/super-admin-guard.ts");

const reqEmailOtpRoute = load("src/app/api/auth/seniors/request-email-otp/route.ts");
const verifyEmailOtpRoute = load("src/app/api/auth/seniors/verify-email-otp/route.ts");
const forgotReqRoute = load("src/app/api/auth/seniors/forgot-password/request-otp/route.ts");
const forgotVerifyRoute = load("src/app/api/auth/seniors/forgot-password/verify-otp/route.ts");
const forgotResetRoute = load("src/app/api/auth/seniors/forgot-password/reset/route.ts");
const completeRoute = load("src/app/api/auth/seniors/complete/route.ts");
const activateApprovedRoute = load("src/app/api/auth/seniors/activate-approved/route.ts");
const loginRoute = load("src/app/api/auth/seniors/login/route.ts");
const logoutRoute = load("src/app/api/auth/seniors/logout/route.ts");
const adminRoute = load("src/app/api/tenants/[slug]/seniors/admin/route.ts");
const superLoginRoute = load("src/app/api/auth/super-admin/login/route.ts");
const superPwdRoute = load("src/app/api/seniors/super-admin/account/password/route.ts");
const impersonateRoute = load("src/app/api/seniors/super-admin/schools/[id]/impersonate/route.ts");

// Seed students and admins in two separate tenants
const pwdHash = await passwordMod.hashPassword("InitialPass#123");

async function seedUser(data) {
  return prisma.platformUser.create({ data });
}

const sAlpha1 = await seedUser({
  id: "stu_alpha_1",
  tenantId: "ten_alpha",
  fullName: "Aarav Sharma",
  email: "aarav@alpha.edu",
  passwordHash: pwdHash,
  userType: "student",
  emailVerified: true,
});
const sAlpha2 = await seedUser({
  id: "stu_alpha_2",
  tenantId: "ten_alpha",
  fullName: "Diya Verma",
  email: "diya@alpha.edu",
  passwordHash: pwdHash,
  userType: "student",
  emailVerified: true,
});
const sBeta1 = await seedUser({
  id: "stu_beta_1",
  tenantId: "ten_beta",
  fullName: "Rohan Mehta",
  email: "rohan@beta.edu",
  passwordHash: pwdHash,
  userType: "student",
  emailVerified: true,
});
const adminAlpha = await seedUser({
  id: "adm_alpha_1",
  tenantId: "ten_alpha",
  fullName: "Alpha Principal",
  email: "principal@alpha.edu",
  passwordHash: pwdHash,
  userType: "school-admin",
  emailVerified: true,
});
const teacherAlpha = await seedUser({
  id: "tch_alpha_1",
  tenantId: "ten_alpha",
  fullName: "Alpha Teacher",
  email: "teacher@alpha.edu",
  passwordHash: pwdHash,
  userType: "teacher",
  emailVerified: true,
});

// ---------------------------------------------------------------------------
// 2. Distributed rate limiting + fail-closed + proxy header tests
// ---------------------------------------------------------------------------
{
  rateLimitMod.resetRateLimitBucketsForTests();
  state.rateBuckets.clear();

  // In-memory bounds and invalid inputs
  assert.equal(rateLimitMod.checkRateLimit("mem:nan", Number.NaN, 1000), false);
  assert.equal(rateLimitMod.checkRateLimit("mem:inf", Number.POSITIVE_INFINITY, 1000), false);
  assert.equal(rateLimitMod.checkRateLimit("mem:neg", 5, -1), false);
  for (let i = 0; i < 5200; i += 1) {
    rateLimitMod.checkRateLimit(`flood:${i}`, 1, 60_000);
  }
  assert.equal(rateLimitMod.checkRateLimit("flood:fresh", 1, 60_000), true);

  // Proxy header sanitization
  assert.equal(
    rateLimitMod.clientIpFromRequest({
      headers: new Headers({
        "x-vercel-forwarded-for": "198.51.100.44",
        "x-forwarded-for": "203.0.113.99",
      }),
    }),
    "198.51.100.44",
    "Platform header must take precedence over user-spoofable x-forwarded-for",
  );
  assert.equal(
    rateLimitMod.clientIpFromRequest({
      headers: { get: (k) => (k.toLowerCase() === "x-forwarded-for" ? "bad;header:value" : null) },
    }),
    "unknown",
  );

  // Concurrent distributed increments -> atomic serialized count
  const concurrencyResults = await Promise.all(
    Array.from({ length: 12 }, () =>
      rateLimitMod.checkDistributedRateLimit("conc:key", 5, 60_000),
    ),
  );
  assert.equal(concurrencyResults.filter(Boolean).length, 5, "Only 5 of 12 parallel requests allowed");
  assert.equal(concurrencyResults.filter((x) => !x).length, 7, "7 of 12 blocked");

  // Fail closed when distributed store fails
  failNextDistribution = true;
  await assert.rejects(
    () => rateLimitMod.checkDistributedRateLimit("down:key", 5, 60_000),
    /Distributed rate limit|PG connection/,
  );
  const blockedRes = await rateLimitMod.enforceDistributedRateLimit([
    { key: "down:key2", maxRequests: 5, windowMs: 60_000 },
  ]);
  assert.equal(blockedRes?.status, 503, "Must fail closed with 503 instead of in-memory downgrade");
  failNextDistribution = false;
  console.log("✔ Suite 1: Distributed rate limiting, memory caps, concurrency & fail-closed passed");
}

// ---------------------------------------------------------------------------
// 3. P0-1: Server-side OTP, opaque cookies, attempts, cooldown, supersede,
//    atomic single-use, session revocation on reset, anti-enumeration
// ---------------------------------------------------------------------------
{
  state.rateBuckets.clear();
  state.authChallenges.length = 0;
  sentEmails.length = 0;

  let fakeNow = Date.now();
  challengeMod.setAuthChallengeClockForTests(() => new Date(fakeNow));

  // Issue forgot-password OTP for unknown email (anti-enumeration)
  const unknownRes = await forgotReqRoute.POST(
    makeMockRequest({ email: "nobody@unknown.edu" }, {}, { "x-vercel-forwarded-for": "10.1.0.1" }),
  );
  assert.equal(unknownRes.status, 200);
  assert.equal(unknownRes.body.devOtp, undefined, "Never return devOtp for unknown email");
  assert.equal(sentEmails.length, 0, "Never email unknown accounts");
  // Same cooldown applies to unknown email
  const unknownCooldown = await forgotReqRoute.POST(
    makeMockRequest({ email: "nobody@unknown.edu" }, {}, { "x-vercel-forwarded-for": "10.1.0.1" }),
  );
  assert.equal(unknownCooldown.status, 429, "Cooldown must apply uniformly to prevent enumeration");

  // Existing student requests password reset OTP
  const req1 = await forgotReqRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu" }, {}, { "x-vercel-forwarded-for": "10.1.0.2" }),
  );
  assert.equal(req1.status, 200);
  assert.equal(sentEmails.length, 1);
  const otp1 = req1.body.devOtp;
  assert.match(otp1, /^\d{6}$/);
  const otpCookie1 = req1.cookies.get("th_seniors_otp")?.value;
  assert.ok(otpCookie1 && !otpCookie1.includes(".") && !otpCookie1.includes(otp1), "Cookie must be opaque, not JWT or raw OTP");

  const storedChallenge = state.authChallenges.find((c) => c.email === "aarav@alpha.edu");
  assert.ok(storedChallenge);
  assert.notEqual(storedChallenge.otpDigest, otp1, "DB must store HMAC digest, not raw OTP");

  // Production check: devOtp never returned when NODE_ENV=production
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  fakeNow += 65_000;
  const reqProd = await forgotReqRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu" }, {}, { "x-vercel-forwarded-for": "10.1.0.2" }),
  );
  assert.equal(reqProd.status, 200);
  assert.equal(reqProd.body.devOtp, undefined, "Never expose devOtp in production");
  process.env.NODE_ENV = prevEnv;
  const otp2 = sentEmails.at(-1).subject.match(/\d{6}/)[0];
  const otpCookie2 = reqProd.cookies.get("th_seniors_otp")?.value;

  // Older OTP is superseded and rejected
  const oldVerify = await forgotVerifyRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu", otp: otp1 }, { th_seniors_otp: otpCookie1 }, { "x-vercel-forwarded-for": "10.1.0.3" }),
  );
  assert.equal(oldVerify.status, 400, "Superseded OTP must fail");

  // Cross-mode / cross-email rejection
  const crossEmail = await forgotVerifyRoute.POST(
    makeMockRequest({ email: "diya@alpha.edu", otp: otp2 }, { th_seniors_otp: otpCookie2 }, { "x-vercel-forwarded-for": "10.1.0.4" }),
  );
  assert.equal(crossEmail.status, 400);
  const crossEndpoint = await verifyEmailOtpRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu", otp: otp2 }, { th_seniors_otp: otpCookie2 }, { "x-vercel-forwarded-for": "10.1.0.5" }),
  );
  assert.equal(crossEndpoint.status, 400, "Forgot-OTP cannot verify on email-OTP endpoint");

  // 5 wrong attempts lock the challenge
  for (let i = 0; i < 4; i += 1) {
    const bad = await forgotVerifyRoute.POST(
      makeMockRequest({ email: "aarav@alpha.edu", otp: "000000" }, { th_seniors_otp: otpCookie2 }, { "x-vercel-forwarded-for": `10.1.1.${i}` }),
    );
    assert.equal(bad.status, 400);
  }
  const locked = await forgotVerifyRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu", otp: "000000" }, { th_seniors_otp: otpCookie2 }, { "x-vercel-forwarded-for": "10.1.1.9" }),
  );
  assert.equal(locked.status, 429, "5th failed OTP locks challenge");
  const afterLock = await forgotVerifyRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu", otp: otp2 }, { th_seniors_otp: otpCookie2 }, { "x-vercel-forwarded-for": "10.1.1.10" }),
  );
  assert.equal(afterLock.status, 400, "Locked challenge rejects even valid OTP");

  // Issue fresh OTP, verify concurrently -> exactly 1 succeeds
  fakeNow += 65_000;
  const req3 = await forgotReqRoute.POST(
    makeMockRequest({ email: "aarav@alpha.edu" }, {}, { "x-vercel-forwarded-for": "10.1.2.1" }),
  );
  const otp3 = req3.body.devOtp;
  const otpCookie3 = req3.cookies.get("th_seniors_otp")?.value;

  // Sign student in BEFORE reset so we verify session revocation afterwards
  const preLoginRes = await loginRoute.POST(
    makeMockRequest(
      { tenant: "alpha-high", email: "aarav@alpha.edu", password: "InitialPass#123", role: "student" },
      {},
      { "x-vercel-forwarded-for": "10.1.2.2" },
    ),
  );
  assert.equal(preLoginRes.status, 200);
  const oldStudentJwt = preLoginRes.cookies.get("th_student_session")?.value;
  assert.ok(oldStudentJwt);
  const preSessionAuth = await apiAuthMod.requireStudentApi(
    makeMockRequest({}, { th_student_session: oldStudentJwt }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(preSessionAuth), false, "Pre-reset session valid");

  // Concurrent verify race test
  const [v1, v2] = await Promise.all([
    forgotVerifyRoute.POST(makeMockRequest({ email: "aarav@alpha.edu", otp: otp3 }, { th_seniors_otp: otpCookie3 }, { "x-vercel-forwarded-for": "10.1.2.3" })),
    forgotVerifyRoute.POST(makeMockRequest({ email: "aarav@alpha.edu", otp: otp3 }, { th_seniors_otp: otpCookie3 }, { "x-vercel-forwarded-for": "10.1.2.4" })),
  ]);
  const vStatuses = [v1.status, v2.status].sort();
  assert.deepEqual(vStatuses, [200, 400], "Concurrent OTP verify must allow strictly once");
  const winnerVerify = v1.status === 200 ? v1 : v2;
  const resetTicket = winnerVerify.cookies.get("th_seniors_auth_ticket")?.value;
  assert.ok(resetTicket && !resetTicket.includes("."));

  // Concurrent reset race test
  const [r1, r2] = await Promise.all([
    forgotResetRoute.POST(makeMockRequest({ newPassword: "NewStrongPassword#99" }, { th_seniors_auth_ticket: resetTicket }, { "x-vercel-forwarded-for": "10.1.2.5" })),
    forgotResetRoute.POST(makeMockRequest({ newPassword: "OtherPassword#88" }, { th_seniors_auth_ticket: resetTicket }, { "x-vercel-forwarded-for": "10.1.2.6" })),
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 401], "Reset ticket is strictly single-use");

  // Old JWT MUST now be rejected immediately!
  const postResetAuth = await apiAuthMod.requireStudentApi(
    makeMockRequest({}, { th_student_session: oldStudentJwt }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(postResetAuth), true);
  assert.equal(postResetAuth.status, 401, "Old JWT revoked immediately upon password reset");

  challengeMod.setAuthChallengeClockForTests(null);
  console.log("✔ Suite 2: P0-1 Server-side OTP, HMAC digests, attempt lock, single-use, session revocation & anti-enumeration passed");
}

// ---------------------------------------------------------------------------
// 4. P0-5: Parent registration, non-enumeration, admin-only linking, multi-child & multi-guardian
// ---------------------------------------------------------------------------
{
  state.rateBuckets.clear();
  state.authChallenges.length = 0;

  // Parent requests email signup OTP -> password NEVER stored plaintext in DB/cookie
  const otpReq = await reqEmailOtpRoute.POST(
    makeMockRequest(
      { email: "parent.new@alpha.edu", password: "ParentPass#123", mode: "signup" },
      {},
      { "x-vercel-forwarded-for": "10.2.0.1" },
    ),
  );
  assert.equal(otpReq.status, 200);
  const otp = otpReq.body.devOtp;
  const otpCookie = otpReq.cookies.get("th_seniors_otp")?.value;
  const ch = state.authChallenges.at(-1);
  assert.notEqual(ch.passwordHash, "ParentPass#123", "Signup password must be bcrypt-hashed immediately");
  assert.ok(ch.passwordHash.startsWith("$2"));

  const verRes = await verifyEmailOtpRoute.POST(
    makeMockRequest(
      { email: "parent.new@alpha.edu", otp },
      { th_seniors_otp: otpCookie },
      { "x-vercel-forwarded-for": "10.2.0.1" },
    ),
  );
  assert.equal(verRes.status, 200);
  const authTicket = verRes.cookies.get("th_seniors_auth_ticket")?.value;

  // Complete parent signup referencing a real student name -> MUST NOT auto-link or leak existence!
  const completeParent = await completeRoute.POST(
    makeMockRequest(
      {
        role: "parent",
        schoolCode: "alpha-high",
        fullName: "Meera Sharma",
        phone: "9999988888",
        childQuery: "Aarav Sharma",
      },
      { th_seniors_auth_ticket: authTicket },
    ),
  );
  assert.equal(completeParent.status, 200);
  assert.equal(completeParent.body.pendingApproval, true, "Parent signup must require approval");
  assert.equal(completeParent.body.redirectTo, "/seniors/request-status");
  assert.equal(completeParent.cookies.get("th_parent_session"), undefined, "Pending parent must receive NO active parent cookie");
  assert.equal(
    state.users.some((u) => u.email === "parent.new@alpha.edu"),
    false,
    "No active PlatformUser created before admin approval",
  );
  assert.equal(state.parentChildren.length, 0, "Zero parent-child links created during signup");

  const joinSessionJwt = completeParent.cookies.get("th_seniors_join_request")?.value;
  assert.ok(joinSessionJwt);

  // Pending parent cannot activate before admin approval
  const earlyActivate = await activateApprovedRoute.POST(
    makeMockRequest({}, { th_seniors_join_request: joinSessionJwt }),
  );
  assert.equal(earlyActivate.status, 403);

  // Also test fake student query gives indistinguishable response (anti-enumeration)
  const otpReq2 = await reqEmailOtpRoute.POST(
    makeMockRequest(
      { email: "parent2@alpha.edu", password: "ParentPass#123", mode: "signup" },
      {},
      { "x-vercel-forwarded-for": "10.2.0.2" },
    ),
  );
  const verRes2 = await verifyEmailOtpRoute.POST(
    makeMockRequest(
      { email: "parent2@alpha.edu", otp: otpReq2.body.devOtp },
      { th_seniors_otp: otpReq2.cookies.get("th_seniors_otp")?.value },
      { "x-vercel-forwarded-for": "10.2.0.2" },
    ),
  );
  const completeFakeChild = await completeRoute.POST(
    makeMockRequest(
      {
        role: "parent",
        schoolCode: "alpha-high",
        fullName: "Guardian Two",
        childQuery: "DefinitelyNonExistentStudent999",
      },
      { th_seniors_auth_ticket: verRes2.cookies.get("th_seniors_auth_ticket")?.value },
    ),
  );
  assert.equal(completeFakeChild.status, 200);
  assert.equal(completeFakeChild.body.pendingApproval, true);
  assert.equal(completeFakeChild.body.redirectTo, completeParent.body.redirectTo);

  // School admin logs in and tests approval rules
  const admLogin = await loginRoute.POST(
    makeMockRequest(
      { tenant: "alpha-high", email: "principal@alpha.edu", password: "InitialPass#123", role: "school-admin" },
      {},
      { "x-vercel-forwarded-for": "10.2.0.3" },
    ),
  );
  assert.equal(admLogin.status, 200);
  const admCookie = admLogin.cookies.get("th_admin_session")?.value;

  const pendingReqId = completeParent.body.request.id;

  // Reject approval with no children selected
  const noChildApprove = await adminRoute.POST(
    makeMockRequest(
      { action: "approve-join-request", requestId: pendingReqId },
      { th_admin_session: admCookie },
    ),
    { params: Promise.resolve({ slug: "alpha-high" }) },
  );
  assert.equal(noChildApprove.status, 500);
  assert.match(noChildApprove.body.error, /At least one verified student/i);

  // Reject cross-tenant child student ID (Beta student cannot be linked in Alpha!)
  const crossTenantApprove = await adminRoute.POST(
    makeMockRequest(
      {
        action: "approve-join-request",
        requestId: pendingReqId,
        childStudentIds: [sBeta1.id],
      },
      { th_admin_session: admCookie },
    ),
    { params: Promise.resolve({ slug: "alpha-high" }) },
  );
  assert.equal(crossTenantApprove.status, 500);
  assert.match(crossTenantApprove.body.error, /do not belong to this school/i);

  // Approve linking BOTH Alpha students (multi-child support)
  const okApprove = await adminRoute.POST(
    makeMockRequest(
      {
        action: "approve-join-request",
        requestId: pendingReqId,
        childStudentIds: [sAlpha1.id, sAlpha2.id, sAlpha1.id],
      },
      { th_admin_session: admCookie },
    ),
    { params: Promise.resolve({ slug: "alpha-high" }) },
  );
  assert.equal(okApprove.status, 200);
  assert.equal(okApprove.body.user.role, "parent");
  const parent1Id = okApprove.body.user.id;
  assert.equal(
    state.parentChildren.filter((l) => l.parentId === parent1Id).length,
    2,
    "Multi-child links created cleanly without duplicates",
  );

  // Approve 2nd guardian for sAlpha1 (multi-guardian support)
  const secondApprove = await adminRoute.POST(
    makeMockRequest(
      {
        action: "approve-join-request",
        requestId: completeFakeChild.body.request.id,
        childStudentIds: [sAlpha1.id],
      },
      { th_admin_session: admCookie },
    ),
    { params: Promise.resolve({ slug: "alpha-high" }) },
  );
  assert.equal(secondApprove.status, 200);
  assert.equal(
    state.parentChildren.filter((l) => l.studentId === sAlpha1.id).length,
    2,
    "Multiple guardians supported for same student",
  );

  // Now activateApproved grants parent session!
  const actRes = await activateApprovedRoute.POST(
    makeMockRequest({}, { th_seniors_join_request: joinSessionJwt }),
  );
  assert.equal(actRes.status, 200);
  assert.equal(actRes.body.redirectTo, "/alpha-high/parent/dashboard");
  const parentCookie = actRes.cookies.get("th_parent_session")?.value;
  assert.ok(parentCookie);

  // Cross-role check: parent cookie cannot hit teacher or admin routes
  const wrongRole = await apiAuthMod.requireTeacherApi(
    makeMockRequest({}, { th_parent_session: parentCookie }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(wrongRole), true);
  assert.equal(wrongRole.status, 401);

  // Cross-tenant check: parent cookie from Alpha cannot hit Beta
  const wrongTenant = await apiAuthMod.requireParentApi(
    makeMockRequest({}, { th_parent_session: parentCookie }),
    "beta-academy",
  );
  assert.equal(apiAuthMod.isApiError(wrongTenant), true);
  assert.equal(wrongTenant.status, 401);

  console.log("✔ Suite 3: P0-5 Parent approval workflow, anti-enumeration, multi-child/multi-guardian & cross-tenant blocks passed");
}

// ---------------------------------------------------------------------------
// 5. Session suspension, super-admin revocation, cookie Secure flag & logout cleanup
// ---------------------------------------------------------------------------
{
  state.rateBuckets.clear();

  // Teacher logs in cleanly -> then gets suspended -> immediate rejection (no 60s lag!)
  const tchLogin = await loginRoute.POST(
    makeMockRequest(
      { tenant: "alpha-high", email: "teacher@alpha.edu", password: "InitialPass#123", role: "teacher" },
      {},
      { "x-vercel-forwarded-for": "10.3.0.1" },
    ),
  );
  assert.equal(tchLogin.status, 200);
  const tchCookie = tchLogin.cookies.get("th_teacher_session")?.value;
  assert.ok(tchCookie);

  const okTch = await apiAuthMod.requireTeacherApi(
    makeMockRequest({}, { th_teacher_session: tchCookie }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(okTch), false);

  await userStatusMod.suspendSchoolUser(
    "ten_alpha",
    teacherAlpha.id,
    { id: adminAlpha.id, name: adminAlpha.fullName },
    "Policy violation",
  );
  const blockedTch = await apiAuthMod.requireTeacherApi(
    makeMockRequest({}, { th_teacher_session: tchCookie }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(blockedTch), true);
  assert.equal(blockedTch.status, 401, "Suspended teacher JWT rejected immediately");

  // Super-admin bootstrap login + password change revokes old JWT while rotating current cookie
  const saLogin1 = await superLoginRoute.POST(
    makeMockRequest(
      { email: "root@seniors.test", password: "BootstrapStrongPassword#2026" },
      {},
      { "x-vercel-forwarded-for": "10.3.0.2" },
    ),
  );
  assert.equal(saLogin1.status, 200);
  const saCookie1 = saLogin1.cookies.get("th_super_admin_session")?.value;
  assert.ok(saCookie1);

  mockCookiesStore = { th_super_admin_session: saCookie1 };
  const saActive = await superAdminGuardMod.requireSuperAdminApi();
  assert.equal(saActive.role, "super-admin");

  const pwdChangeRes = await superPwdRoute.POST(
    makeMockRequest(
      { currentPassword: "BootstrapStrongPassword#2026", newPassword: "NewSuperPassword#2027" },
      { th_super_admin_session: saCookie1 },
    ),
  );
  assert.equal(pwdChangeRes.status, 200);
  const saCookie2 = pwdChangeRes.cookies.get("th_super_admin_session")?.value;
  assert.ok(saCookie2 && saCookie2 !== saCookie1, "Password change rotates current super-admin cookie");

  // Old stolen cookie saCookie1 is now rejected!
  mockCookiesStore = { th_super_admin_session: saCookie1 };
  const saOldBlocked = await superAdminGuardMod.requireSuperAdminApi();
  assert.equal(saOldBlocked.status, 401, "Prior super-admin cookie revoked immediately");

  // Rotated cookie saCookie2 remains valid
  mockCookiesStore = { th_super_admin_session: saCookie2 };
  const saRotatedValid = await superAdminGuardMod.requireSuperAdminApi();
  assert.equal(saRotatedValid.role, "super-admin");

  // Production `Secure` flag check on SENIORS_SCHOOL_COOKIE & logout clears challenge cookies
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const prodLogin = await loginRoute.POST(
    makeMockRequest(
      { tenant: "alpha-high", email: "diya@alpha.edu", password: "InitialPass#123", role: "student" },
      {},
      { "x-vercel-forwarded-for": "10.3.0.3" },
    ),
  );
  assert.equal(prodLogin.status, 200);
  assert.equal(
    prodLogin.cookies.get("seniors_school")?.opts?.secure,
    true,
    "SENIORS_SCHOOL_COOKIE must carry Secure in production",
  );
  const logoutRes = await logoutRoute.POST(makeMockRequest({}, {}));
  assert.equal(logoutRes.status, 200);
  assert.equal(logoutRes.cookies.get("seniors_school")?.opts?.secure, true);
  assert.equal(logoutRes.cookies.get("th_seniors_otp")?.value, "");
  assert.equal(logoutRes.cookies.get("th_seniors_auth_ticket")?.value, "");
  assert.equal(logoutRes.cookies.get("th_seniors_join_request")?.value, "");
  process.env.NODE_ENV = prevEnv;

  console.log("✔ Suite 4: Instant suspension revocation, super-admin tokenVersion rotation, Secure flags & logout cleanup passed");
}

// ---------------------------------------------------------------------------
// 6. OTP expiry, login-mode OTP anti-enumeration, suspended tenant checks & middleware role guard
// ---------------------------------------------------------------------------
{
  state.rateBuckets.clear();
  state.authChallenges.length = 0;

  let fakeNow = Date.now();
  challengeMod.setAuthChallengeClockForTests(() => new Date(fakeNow));

  // Expired OTP rejected after > 10 minutes
  const expReq = await forgotReqRoute.POST(
    makeMockRequest({ email: "diya@alpha.edu" }, {}, { "x-vercel-forwarded-for": "10.4.0.1" }),
  );
  assert.equal(expReq.status, 200);
  const expOtp = expReq.body.devOtp;
  const expCookie = expReq.cookies.get("th_seniors_otp")?.value;
  fakeNow += 11 * 60 * 1000;
  const expVerify = await forgotVerifyRoute.POST(
    makeMockRequest({ email: "diya@alpha.edu", otp: expOtp }, { th_seniors_otp: expCookie }, { "x-vercel-forwarded-for": "10.4.0.1" }),
  );
  assert.equal(expVerify.status, 400, "Expired OTP must fail after 10 minutes");

  // Login-mode OTP does NOT leak invalid email / credentials
  const bogusLoginOtp = await reqEmailOtpRoute.POST(
    makeMockRequest(
      { email: "nonexistent@alpha.edu", password: "SomePassword#123", mode: "login" },
      {},
      { "x-vercel-forwarded-for": "10.4.0.2" },
    ),
  );
  assert.equal(bogusLoginOtp.status, 200, "Login OTP must not return 401 enumeration status");
  assert.equal(bogusLoginOtp.body.devOtp, undefined);

  // Suspended tenant blocks login & complete
  state.tenants[0].status = "suspended";
  const suspLogin = await loginRoute.POST(
    makeMockRequest(
      { tenant: "alpha-high", email: "diya@alpha.edu", password: "InitialPass#123", role: "student" },
      {},
      { "x-vercel-forwarded-for": "10.4.0.3" },
    ),
  );
  assert.equal(suspLogin.status, 403, "Suspended tenant blocked at login");
  state.tenants[0].status = "active";

  // Verify middleware rejects legacy `"admin"` role from `"school-admin"` area
  const mwSrc = fs.readFileSync(path.resolve(ROOT, "src/middleware.ts"), "utf8");
  assert.equal(
    mwSrc.includes('session.role === "admin"'),
    false,
    "Middleware school-admin gate must not accept legacy admin role",
  );

  challengeMod.setAuthChallengeClockForTests(null);
  console.log("✔ Suite 5: OTP expiry, login-mode anti-enumeration, suspended tenant block & middleware role check passed");
}

// ---------------------------------------------------------------------------
// 7. Closure hardening checks: secret scrubbing, concurrent parent approval, x-real-ip precedence
// ---------------------------------------------------------------------------
{
  state.rateBuckets.clear();
  state.authChallenges.length = 0;

  // x-real-ip takes precedence over user-spoofable x-forwarded-for
  assert.equal(
    rateLimitMod.clientIpFromRequest({
      headers: new Headers({
        "x-real-ip": "198.51.100.7",
        "x-forwarded-for": "203.0.113.200",
      }),
    }),
    "198.51.100.7",
  );

  // Consumed signup OTP & ticket immediately scrub passwordHash & otpDigest from DB
  const reqOtp = await reqEmailOtpRoute.POST(
    makeMockRequest(
      { email: "parent.scrub@alpha.edu", password: "SecretPass#777", mode: "signup" },
      {},
      { "x-vercel-forwarded-for": "10.5.0.1" },
    ),
  );
  assert.equal(reqOtp.status, 200);
  const otpRowBefore = state.authChallenges.at(-1);
  assert.ok(otpRowBefore.passwordHash.startsWith("$2"));

  const verOtp = await verifyEmailOtpRoute.POST(
    makeMockRequest(
      { email: "parent.scrub@alpha.edu", otp: reqOtp.body.devOtp },
      { th_seniors_otp: reqOtp.cookies.get("th_seniors_otp")?.value },
      { "x-vercel-forwarded-for": "10.5.0.1" },
    ),
  );
  assert.equal(verOtp.status, 200);
  const otpRowAfter = state.authChallenges.find((c) => c.id === otpRowBefore.id);
  assert.equal(otpRowAfter.passwordHash, "", "Consumed email_otp row must scrub passwordHash");
  assert.equal(otpRowAfter.otpDigest, "", "Consumed email_otp row must scrub otpDigest");

  const ticketRow = state.authChallenges.find(
    (c) => c.email === "parent.scrub@alpha.edu" && c.purpose === "auth_ticket",
  );
  assert.ok(ticketRow);

  const compRes = await completeRoute.POST(
    makeMockRequest(
      {
        role: "parent",
        schoolCode: "alpha-high",
        fullName: "Scrub Parent",
        childQuery: "Aarav",
      },
      { th_seniors_auth_ticket: verOtp.cookies.get("th_seniors_auth_ticket")?.value },
    ),
  );
  assert.equal(compRes.status, 200);
  const ticketAfter = state.authChallenges.find((c) => c.id === ticketRow.id);
  assert.equal(ticketAfter.passwordHash, "", "Consumed auth_ticket must scrub passwordHash");

  // Concurrent parent approval calls on same pending request -> strictly 1 succeeds
  const reqId = compRes.body.request.id;
  const admLog = await loginRoute.POST(
    makeMockRequest(
      { tenant: "alpha-high", email: "principal@alpha.edu", password: "InitialPass#123", role: "school-admin" },
      {},
      { "x-vercel-forwarded-for": "10.5.0.2" },
    ),
  );
  const admJwt = admLog.cookies.get("th_admin_session")?.value;
  const [ap1, ap2] = await Promise.all([
    adminRoute.POST(
      makeMockRequest(
        { action: "approve-join-request", requestId: reqId, childStudentIds: [sAlpha1.id] },
        { th_admin_session: admJwt },
      ),
      { params: Promise.resolve({ slug: "alpha-high" }) },
    ),
    adminRoute.POST(
      makeMockRequest(
        { action: "approve-join-request", requestId: reqId, childStudentIds: [sAlpha1.id] },
        { th_admin_session: admJwt },
      ),
      { params: Promise.resolve({ slug: "alpha-high" }) },
    ),
  ]);
  assert.deepEqual([ap1.status, ap2.status].sort(), [200, 500], "Concurrent join request approval must succeed only once");

  console.log("✔ Suite 6: Closure secret scrubbing, concurrent parent approval & x-real-ip precedence passed");
}

// ---------------------------------------------------------------------------
// 8. Impersonation revocation on super-admin password change, approved
//    join-request password scrub, and isolated DB Supabase abort guard
// ---------------------------------------------------------------------------
{
  // Impersonation -> valid -> super-admin changes password -> impersonated cookie revoked!
  const saLog = await superLoginRoute.POST(
    makeMockRequest(
      { email: "root@seniors.test", password: "NewSuperPassword#2027" },
      {},
      { "x-vercel-forwarded-for": "10.6.0.1" },
    ),
  );
  assert.equal(saLog.status, 200);
  const saTok1 = saLog.cookies.get("th_super_admin_session")?.value;
  mockCookiesStore = { th_super_admin_session: saTok1 };

  const impRes = await impersonateRoute.POST(
    makeMockRequest({}, { th_super_admin_session: saTok1 }),
    { params: Promise.resolve({ id: "ten_alpha" }) },
  );
  assert.equal(impRes.status, 200);
  const impCookie = impRes.cookies.get("th_admin_session")?.value;
  assert.ok(impCookie);

  const impOk = await apiAuthMod.requireSchoolAdminApi(
    makeMockRequest({}, { th_admin_session: impCookie }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(impOk), false, "Fresh impersonation cookie valid");

  // Super-admin changes password -> bumps super-admin tv -> impersonation cookie invalidates immediately
  const rotRes = await superPwdRoute.POST(
    makeMockRequest(
      { currentPassword: "NewSuperPassword#2027", newPassword: "RotatedSuperPassword#2028" },
      { th_super_admin_session: saTok1 },
    ),
  );
  assert.equal(rotRes.status, 200);

  const impRevoked = await apiAuthMod.requireSchoolAdminApi(
    makeMockRequest({}, { th_admin_session: impCookie }),
    "alpha-high",
  );
  assert.equal(apiAuthMod.isApiError(impRevoked), true);
  assert.equal(impRevoked.status, 401, "Impersonated school-admin cookie revoked upon super-admin password change");

  // Approved join-request row scrubbed passwordHash and cannot log in with old password
  const approvedJr = state.joinRequests.find((r) => r.status === "approved");
  assert.ok(approvedJr);
  assert.equal(approvedJr.passwordHash, "", "Approved join request must scrub passwordHash");
  const fallbackAttempt = await joinReqMod.findJoinRequestForLogin(
    approvedJr.email,
    "SecretPass#777",
    "parent",
    "alpha-high",
  );
  assert.equal(fallbackAttempt, null, "Approved account must not authenticate via joinRequest fallback");

  // Real prisma.ts isolated DB guard rejects Supabase URLs when SENIORS_ISOLATED_TEST_DB=1
  const prevIso = process.env.SENIORS_ISOLATED_TEST_DB;
  const prevDbUrl = process.env.DATABASE_URL;
  process.env.SENIORS_ISOLATED_TEST_DB = "1";
  process.env.DATABASE_URL = "postgresql://postgres:x@aws-0-ap-south-1.pooler.supabase.com:6543/postgres";
  const realPrismaMod = loadTsModuleFactory({})(
    "src/infrastructure/database/prisma.ts",
  );
  assert.throws(
    () => realPrismaMod.getPrismaClient(),
    /ABORT:.*Supabase/i,
    "Isolated test mode must abort on Supabase URL",
  );
  if (prevIso === undefined) delete process.env.SENIORS_ISOLATED_TEST_DB;
  else process.env.SENIORS_ISOLATED_TEST_DB = prevIso;
  if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = prevDbUrl;

  console.log("✔ Suite 7: Impersonation super-admin tv revocation, join-request scrub & isolated-DB Supabase abort passed");
}

console.log("\nAll Phase 1B Security & Auth checks passed cleanly!");
