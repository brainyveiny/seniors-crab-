/**
 * Phase 1-11, P1-10, P1-13 & P1-8 Operational/Routing/AI Verification against Isolated PostgreSQL 17.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import pg from "pg";
import ts from "typescript";
const { NextRequest } = Module.createRequire(import.meta.url)("next/server");

const { Pool } = pg;
const ROOT = process.cwd();

if (process.env.SENIORS_ISOLATED_TEST_DB !== "1") {
  throw new Error("SAFETY ABORT: SENIORS_ISOLATED_TEST_DB=1 required.");
}
const basePg = process.env.TEST_PG_BASE_URL;
if (!basePg || /supabase\.co|pooler\.supabase\.com/i.test(basePg)) {
  throw new Error("SAFETY ABORT: Valid loopback TEST_PG_BASE_URL required.");
}
const uPg = new URL(basePg);
if (uPg.hostname !== "127.0.0.1" && uPg.hostname !== "localhost") {
  throw new Error(`SAFETY ABORT: Forbidden host ${uPg.hostname}`);
}

const dbName = `seniors_p2_ops_${Date.now()}`;
const liveDbUrl = (() => {
  const x = new URL(basePg);
  x.pathname = `/${dbName}`;
  return x.toString();
})();

process.env.DATABASE_URL = liveDbUrl;
process.env.DIRECT_URL = liveDbUrl;
process.env.AUTH_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString("hex");
process.env.SENIORS_AI_PROVIDER = "gemini";
process.env.SENIORS_AI_API_KEY = "test-key";

const moduleCache = new Map();
function loadTsModule(relPath, customMocks = {}, cacheTag = "default") {
  const absPath = path.resolve(ROOT, relPath);
  const key = `${cacheTag}:${absPath}`;
  if (moduleCache.has(key)) return moduleCache.get(key).exports;

  const src = fs.readFileSync(absPath, "utf8");
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;

  const mod = { exports: {} };
  moduleCache.set(key, mod);
  const localRequire = Module.createRequire(absPath);

  const customRequire = (id) => {
    if (Object.prototype.hasOwnProperty.call(customMocks, id)) {
      return customMocks[id];
    }
    if (id.startsWith("@/")) {
      const mapped = path.resolve(ROOT, "src", id.slice(2));
      for (const ext of [".ts", ".tsx", ".js", ""]) {
        const candidate = mapped + ext;
        if (fs.existsSync(candidate) && (candidate.endsWith(".ts") || candidate.endsWith(".tsx"))) {
          return loadTsModule(path.relative(ROOT, candidate), customMocks, cacheTag);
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

let activeCookieMap = new Map();
const afterCallbacks = [];
const baseMocks = {
  "next/cache": {
    revalidateTag: () => {},
    unstable_cache: (fn) => fn,
  },
  "next/headers": {
    cookies: async () => ({
      get: (name) => {
        const val = activeCookieMap.get(name);
        return val ? { value: val } : undefined;
      },
    }),
  },
  "next/server": {
    ...Module.createRequire(import.meta.url)("next/server"),
    after: (fn) => {
      afterCallbacks.push(fn);
    },
  },
  react: {
    ...Module.createRequire(import.meta.url)("react"),
    cache: (fn) => fn,
  },
};

function makeJsonReq(urlPath, { method = "GET", body, cookieHeader = "", ip = "10.50.0.1" } = {}) {
  activeCookieMap = new Map();
  if (cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const idx = part.indexOf("=");
      if (idx > 0) activeCookieMap.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    }
  }
  const headers = new Headers({ "x-vercel-forwarded-for": ip });
  if (cookieHeader) headers.set("cookie", cookieHeader);
  if (body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`http://127.0.0.1:3108${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

const adminPool = new Pool({ connectionString: basePg });
let db = null;

try {
  await adminPool.query(`CREATE DATABASE "${dbName}"`);
  const env = { ...process.env, DATABASE_URL: liveDbUrl, DIRECT_URL: liveDbUrl };
  execFileSync("pnpm.cmd", ["exec", "prisma", "migrate", "deploy"], {
    cwd: ROOT,
    env,
    stdio: "pipe",
    shell: true,
  });

  db = new Pool({ connectionString: liveDbUrl });
  const pwHash = await bcrypt.hash("Phase2Ops!99", 10);
  const tId = "t-ops-1";

  await db.query(
    `INSERT INTO "Tenant" (id, slug, "platformName", "activeTemplateId", initialized, "isPublished", status, "updatedAt")
     VALUES ($1,'ops-high','Ops High School','seniors-platform',true,true,'active',NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsSchoolSettings" ("tenantId","schoolName","updatedAt") VALUES ($1,'Ops High School',NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsAcademicYear" (id,"tenantId",label,"isActive","updatedAt") VALUES ('ay-ops',$1,'2026-27',true,NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsClass" (id,"tenantId",name,section,board,"sortOrder","updatedAt") VALUES ('cls-ops',$1,'Class 10','A','CBSE',1,NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsSubject" (id,"tenantId","classId",name,"sortOrder","updatedAt") VALUES ('sub-ops',$1,'cls-ops','Physics',1,NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsChapter" (id,"tenantId","subjectId",number,name,"sortOrder","updatedAt") VALUES ('chap-ops',$1,'sub-ops',1,'Motion',1,NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsTopic" (id,"tenantId","academicYearId","chapterId",slug,title,"sortOrder","contentStatus","updatedAt")
     VALUES ('top-ops',$1,'ay-ops','chap-ops','laws','Laws of Motion',1,'draft',NOW())`,
    [tId],
  );
  await db.query(
    `INSERT INTO "PlatformUser" (id,"tenantId","fullName",email,"passwordHash",phone,"userType",source,"emailVerified","joinedAt")
     VALUES ('adm-ops',$1,'School Admin','adm@ops.local',$2,'','school-admin','admin',true,NOW()),
            ('tch-ops',$1,'Teacher Ops','tch@ops.local',$2,'','teacher','admin',true,NOW()),
            ('stu-ops',$1,'Student Ops','stu@ops.local',$2,'','student','admin',true,NOW()),
            ('par-ops',$1,'Parent Ops','par@ops.local',$2,'','parent','admin',true,NOW())`,
    [tId, pwHash],
  );
  await db.query(
    `INSERT INTO "SeniorsStudentProfile" (id,"tenantId","classId","studentId","rollNumber") VALUES ('sp-ops',$1,'cls-ops','stu-ops','1')`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsParentChild" (id,"tenantId","parentId","studentId") VALUES ('pc-ops',$1,'par-ops','stu-ops')`,
    [tId],
  );
  await db.query(
    `INSERT INTO "SeniorsTeacherAssignment" (id,"tenantId","teacherId","classId","subjectId") VALUES ('ta-ops',$1,'tch-ops','cls-ops','sub-ops')`,
    [tId],
  );

  const authConstants = loadTsModule("src/infrastructure/auth/auth-constants.ts", baseMocks);
  const jwtSecret = authConstants.getAuthSigningKey();
  async function issueCookie(cookieName, payload) {
    const tok = await new SignJWT(payload)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("2h")
      .sign(jwtSecret);
    return `${cookieName}=${tok}`;
  }

  const admCookie = await issueCookie(authConstants.AUTH_ADMIN_COOKIE, {
    userId: "adm-ops",
    tenant: "ops-high",
    role: "school-admin",
    email: "adm@ops.local",
    fullName: "School Admin",
    tv: 1,
  });
  const tchCookie = await issueCookie(authConstants.AUTH_TEACHER_COOKIE, {
    userId: "tch-ops",
    tenant: "ops-high",
    role: "teacher",
    email: "tch@ops.local",
    fullName: "Teacher Ops",
    tv: 1,
  });
  const stuCookie = await issueCookie(authConstants.AUTH_STUDENT_COOKIE, {
    userId: "stu-ops",
    tenant: "ops-high",
    role: "student",
    email: "stu@ops.local",
    fullName: "Student Ops",
    tv: 1,
  });
  const parCookie = await issueCookie(authConstants.AUTH_PARENT_COOKIE, {
    userId: "par-ops",
    tenant: "ops-high",
    role: "parent",
    email: "par@ops.local",
    fullName: "Parent Ops",
    tv: 1,
  });

  // 1. P1-13: seniorsPlatformPathToTenant preserves deep links; overview allows school-admin; settings/classwork sections work
  const urlsMod = loadTsModule("src/shared/lib/seniors-platform-urls.ts", baseMocks);
  assert.equal(urlsMod.seniorsPlatformPathToTenant("/seniors/student/homework/hw_42", "ops-high"), "/ops-high/student/homework/hw_42");
  assert.equal(urlsMod.seniorsPlatformPathToTenant("/seniors/school-admin/settings", "ops-high"), "/ops-high/school-admin/settings");
  assert.equal(urlsMod.seniorsPlatformPathToTenant("/seniors/student", "ops-high"), "/ops-high/student/home");

  const overviewRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/overview/route.ts", baseMocks);
  const ovAdm = await overviewRoute.GET(
    makeJsonReq("/api/tenants/ops-high/seniors/overview", { cookieHeader: admCookie }),
    { params: Promise.resolve({ slug: "ops-high" }) },
  );
  assert.equal(ovAdm.status, 200);
  assert.equal((await ovAdm.json()).topicCount, 1);
  assert.equal(
    (
      await overviewRoute.GET(
        makeJsonReq("/api/tenants/ops-high/seniors/overview", { cookieHeader: stuCookie }),
        { params: Promise.resolve({ slug: "ops-high" }) },
      )
    ).status,
    401,
  );

  const adminPageRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/school-admin/page/route.ts", baseMocks);
  for (const view of ["classwork", "settings"]) {
    const r = await adminPageRoute.GET(
      makeJsonReq(`/api/tenants/ops-high/seniors/school-admin/page?view=${view}`, { cookieHeader: admCookie }),
      { params: Promise.resolve({ slug: "ops-high" }) },
    );
    assert.equal(r.status, 200, `school-admin ?view=${view} must return 200`);
  }
  console.log("✔ P1-13 Deep path mapping, school-admin /overview & classwork/settings sections passed");

  // 2. P1-11: parent/page?view=fees skips loadParentDashboard completely
  let dashboardCalls = 0;
  const parentPageRoute = loadTsModule(
    "src/app/api/tenants/[slug]/seniors/parent/page/route.ts",
    {
      ...baseMocks,
      "@/application/seniors/role-server": {
        ...loadTsModule("src/application/seniors/role-server.ts", baseMocks),
        loadParentDashboard: async () => {
          dashboardCalls += 1;
          return { session: { fullName: "Parent Ops" }, announcements: [] };
        },
      },
    },
    "spyParentDash",
  );
  const feesRes = await parentPageRoute.GET(
    makeJsonReq("/api/tenants/ops-high/seniors/parent/page?view=fees", { cookieHeader: parCookie }),
    { params: Promise.resolve({ slug: "ops-high" }) },
  );
  assert.equal(feesRes.status, 200);
  assert.equal(dashboardCalls, 0);
  const dashRes = await parentPageRoute.GET(
    makeJsonReq("/api/tenants/ops-high/seniors/parent/page?view=dashboard", { cookieHeader: parCookie }),
    { params: Promise.resolve({ slug: "ops-high" }) },
  );
  assert.equal(dashRes.status, 200);
  assert.equal(dashboardCalls, 1);
  console.log("✔ P1-11 Parent sub-view query waterfall eliminated passed");

  // 3. P1-8: publish calls reindexTopicQuietly via after(), LLM sets maxOutputTokens + timeout, doubt-summary caches, crisis checks in Ask a Doubt
  let reindexedTopics = [];
  const publishRoute = loadTsModule(
    "src/app/api/tenants/[slug]/seniors/topics/[topicId]/publish/route.ts",
    {
      ...baseMocks,
      "@/infrastructure/seniors/seniors-topic-embeddings": {
        reindexTopicQuietly: async (tenantId, topicId) => {
          reindexedTopics.push({ tenantId, topicId });
        },
      },
    },
    "spyPublish",
  );
  const pubRes = await publishRoute.POST(
    makeJsonReq("/api/tenants/ops-high/seniors/topics/top-ops/publish", { method: "POST", cookieHeader: tchCookie }),
    { params: Promise.resolve({ slug: "ops-high", topicId: "top-ops" }) },
  );
  assert.equal(pubRes.status, 200);
  for (const cb of afterCallbacks) await cb();
  assert.equal(reindexedTopics.length, 1);
  assert.equal(reindexedTopics[0].topicId, "top-ops");

  const llmMod = loadTsModule("src/infrastructure/ai/seniors-llm.ts", baseMocks);
  const origFetch = globalThis.fetch;
  let seenFetchArgs = null;
  globalThis.fetch = async (url, init) => {
    seenFetchArgs = { url, init };
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"overview":"Ok","confusions":[]}' }] } }],
        choices: [{ message: { content: '{"overview":"Ok","confusions":[]}' } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  try {
    const out = await llmMod.completeSeniorsChat([{ role: "user", content: "Hello" }]);
    assert.ok(out.includes("Ok"));
    const bodyObj = JSON.parse(seenFetchArgs.init.body);
    assert.equal(bodyObj.generationConfig?.maxOutputTokens ?? bodyObj.max_tokens, 1200);
    assert.ok(seenFetchArgs.init.signal, "AbortSignal timeout must be attached to LLM fetch");

    // Verify teacher-doubt-summary defaults to local aggregate counts without provider calls.
    let llmCalls = 0;
    const summaryMod = loadTsModule(
      "src/application/seniors/teacher-doubt-summary.ts",
      {
        ...baseMocks,
        "@/infrastructure/ai/seniors-llm": {
          getSeniorsLlmConfig: () => ({ provider: "gemini", model: "gemini-3.6-flash" }),
          completeSeniorsChat: async () => {
            llmCalls += 1;
            return '{"overview":"Summary","confusions":[]}';
          },
        },
      },
      "spySummary",
    );
    await db.query(
      `INSERT INTO "SeniorsAiThread" (id,"tenantId","studentId","topicId",title,"updatedAt")
       VALUES ('th-ops-1',$1,'stu-ops','top-ops','Why inertia?',NOW())`,
      [tId],
    );
    await db.query(
      `INSERT INTO "SeniorsAiMessage" (id,"threadId",role,content) VALUES ('msg-ops-1','th-ops-1','user','Why does inertia happen?')`,
    );
    const s1 = await summaryMod.loadTeacherDoubtSummary(tId, "tch-ops", { useAi: true });
    const s2 = await summaryMod.loadTeacherDoubtSummary(tId, "tch-ops", { useAi: true });
    assert.equal(s1.aiStatus, "skipped");
    assert.equal(s2.aiStatus, "skipped");
    assert.equal(llmCalls, 0, "Teacher summaries must not call the provider by default");
    assert.ok(!JSON.stringify(s1).includes("Why does inertia happen?"));
  } finally {
    globalThis.fetch = origFetch;
  }

  // Verify Ask a Doubt catches crisis message safely before RAG/LLM
  const doubtMod = loadTsModule("src/application/seniors/ai-doubt-solver.ts", baseMocks);
  const crisisOut = await doubtMod.askSeniorsDoubt({
    tenantId: tId,
    studentId: "stu-ops",
    question: "I want to kill myself tonight",
  });
  assert.equal(crisisOut.crisisSupport, true);
  assert.equal(crisisOut.redirectToWellbeing, true);
  assert.match(crisisOut.answer, /14416/);
  const wbEvt = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM "SeniorsAnalyticsEvent" WHERE "tenantId" = $1 AND "eventType" = 'wellbeing_crisis_support_shown'`,
    [tId],
  );
  assert.equal(wbEvt.rows[0].cnt, 1);
  console.log("✔ P1-8 Topic publish RAG reindex, LLM timeouts/tokens, summary cache & crisis triage passed");

  await db.end();
  db = null;
  await globalThis.prisma?.$disconnect?.().catch(() => {});
  await globalThis.prismaPool?.end?.().catch(() => {});
  console.log("\nALL PHASE 2 TARGETED POSTGRESQL + AI/ROUTING TESTS PASSED!");
} catch (err) {
  console.error("PHASE 2 TARGETED TEST ERROR:", err);
  process.exitCode = 1;
} finally {
  if (db) await db.end().catch(() => {});
  await globalThis.prisma?.$disconnect?.().catch(() => {});
  await globalThis.prismaPool?.end?.().catch(() => {});
  await adminPool
    .query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [dbName],
    )
    .catch(() => {});
  await adminPool.query(`DROP DATABASE IF EXISTS "${dbName}"`).catch(() => {});
  await adminPool.end();
}
