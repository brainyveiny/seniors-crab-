/**
 * Phase 1C Security & Isolation Regression Suite against Real Isolated PostgreSQL 17.
 *
 * Strictly uses SENIORS_ISOLATED_TEST_DB=1 and 127.0.0.1:5439 with synthetic
 * multi-tenant test data. Loads actual `Seniors/src/` TypeScript modules and
 * App Router handlers directly via lightweight syntactic transpilation against
 * real PostgreSQL 17.12 (never touches live Supabase).
 *
 * Verifies:
 *   1. P0-6: Cross-tenant IDOR prevention & ownership validation in parent services
 *   2. P0-7: Authoritative catalog pricing & positive integer quantity checks
 *   3. P1-1: State-machine XSS sanitization, unsafe URL rejection, write guards & CSP
 *   4. P1-2/P1-4: Teacher subject/class scope, labs/grading/wellbeing-triage,
 *                 class-gated homework & published-only previous paper detail
 *   5. Student media privacy (magic bytes, 404 on /api/public/seniors-media, owner/teacher/parent auth)
 *   6. Cross-account browser cache isolation (`seniors_viewer` cookie set/clear,
 *      private Cache-Control config, and viewer-scoped client cache purge logic)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import bcrypt from "bcryptjs";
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

const dbName = `seniors_p1c_${Date.now()}`;
const liveDbUrl = (() => {
  const x = new URL(basePg);
  x.pathname = `/${dbName}`;
  return x.toString();
})();

process.env.DATABASE_URL = liveDbUrl;
process.env.DIRECT_URL = liveDbUrl;
process.env.AUTH_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString("hex");
process.env.RESEND_API_KEY = "";
process.env.SENIORS_EXPOSE_DEV_OTP = "false";

const cacheTagsInvalidated = [];
const moduleCache = new Map();

function loadTsModule(relPath, customMocks = {}) {
  const absPath = path.resolve(ROOT, relPath);
  if (moduleCache.has(absPath)) return moduleCache.get(absPath).exports;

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
  moduleCache.set(absPath, mod);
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
          return loadTsModule(path.relative(ROOT, candidate), customMocks);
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

const sharedMocks = {
  "next/cache": {
    revalidateTag: (tag) => {
      cacheTagsInvalidated.push(tag);
    },
    unstable_cache: (fn) => fn,
  },
  "next/headers": {
    cookies: async () => new Map(),
  },
  "react": {
    ...Module.createRequire(import.meta.url)("react"),
    cache: (fn) => fn,
  },
};

function makeJsonReq(urlPath, { method = "GET", body, cookieHeader = "", ip = "10.30.0.1" } = {}) {
  const headers = new Headers({ "x-vercel-forwarded-for": ip });
  if (cookieHeader) headers.set("cookie", cookieHeader);
  if (body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`http://127.0.0.1:3106${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function makeFormReq(urlPath, formData, cookieHeader = "", ip = "10.30.0.1") {
  const headers = new Headers({ "x-vercel-forwarded-for": ip });
  if (cookieHeader) headers.set("cookie", cookieHeader);
  return new NextRequest(`http://127.0.0.1:3106${urlPath}`, {
    method: "POST",
    headers,
    body: formData,
  });
}

function cookiePairHeader(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const pairs = [];
  for (const item of raw) {
    const [nv, ...attrs] = item.split(";").map((s) => s.trim());
    const eq = nv.indexOf("=");
    if (eq === -1) continue;
    const val = nv.slice(eq + 1);
    const expired =
      !val || attrs.some((a) => /^max-age=0$/i.test(a) || /^expires=Thu, 01 Jan 1970/i.test(a));
    if (!expired) pairs.push(nv);
  }
  return pairs.join("; ");
}

function cookieValue(res, cookieName) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const item of raw) {
    const [nv] = item.split(";").map((s) => s.trim());
    const eq = nv.indexOf("=");
    if (eq !== -1 && nv.slice(0, eq) === cookieName) {
      return { value: nv.slice(eq + 1), raw: item };
    }
  }
  return null;
}

const adminPool = new Pool({ connectionString: basePg });
let db = null;

try {
  await adminPool.query(`CREATE DATABASE "${dbName}"`);
  execFileSync(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    ["exec", "prisma", "migrate", "deploy"],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        SENIORS_ISOLATED_TEST_DB: "1",
        DATABASE_URL: liveDbUrl,
        DIRECT_URL: liveDbUrl,
      },
      shell: process.platform === "win32",
      stdio: "pipe",
    },
  );

  db = new Pool({ connectionString: liveDbUrl });
  const pwHash = await bcrypt.hash("Phase1cTest#123", 10);

  await db.query(`
    INSERT INTO "Tenant" ("id","slug","platformName","activeTemplateId","initialized","isPublished","status","updatedAt") VALUES
      ('t_a','p1c-alpha','P1C Alpha','seniors-platform',true,true,'active',NOW()),
      ('t_b','p1c-beta','P1C Beta','seniors-platform',true,true,'active',NOW());
    INSERT INTO "SeniorsSchoolSettings" ("tenantId","schoolName","updatedAt") VALUES
      ('t_a','P1C Alpha School',NOW()),
      ('t_b','P1C Beta School',NOW());
    INSERT INTO "SeniorsAcademicYear" ("id","tenantId","label","isActive","updatedAt") VALUES
      ('ay_a','t_a','2026-27',true,NOW()),
      ('ay_b','t_b','2026-27',true,NOW());
    INSERT INTO "SeniorsClass" ("id","tenantId","name","section","updatedAt") VALUES
      ('cl_a10','t_a','Class 10','A',NOW()),
      ('cl_a11','t_a','Class 11','A',NOW()),
      ('cl_b10','t_b','Class 10','B',NOW());
  `);

  await db.query(
    `INSERT INTO "PlatformUser" ("id","tenantId","fullName","email","passwordHash","userType","joinedAt","emailVerified") VALUES
      ('u_a_adm','t_a','Alpha Admin','admin@a.test',$1,'school-admin',NOW(),true),
      ('u_b_adm','t_b','Beta Admin','admin@b.test',$1,'school-admin',NOW(),true),
      ('u_a_tch_phys','t_a','Physics Teacher','phys@a.test',$1,'teacher',NOW(),true),
      ('u_a_tch_chem','t_a','Chem Teacher','chem@a.test',$1,'teacher',NOW(),true),
      ('u_a_stu1','t_a','Student 10A','stu1@a.test',$1,'student',NOW(),true),
      ('u_a_stu2','t_a','Student 11A','stu2@a.test',$1,'student',NOW(),true),
      ('u_a_par','t_a','Parent Alpha','par@a.test',$1,'parent',NOW(),true),
      ('u_b_stu','t_b','Beta Student','stu@b.test',$1,'student',NOW(),true)`,
    [pwHash],
  );

  await db.query(`
    INSERT INTO "SeniorsStudentProfile" ("id","tenantId","classId","studentId","rollNumber") VALUES
      ('sp_1','t_a','cl_a10','u_a_stu1','1'),
      ('sp_2','t_a','cl_a11','u_a_stu2','2'),
      ('sp_b','t_b','cl_b10','u_b_stu','1');
    INSERT INTO "SeniorsParentChild" ("id","tenantId","parentId","studentId") VALUES
      ('pc_a','t_a','u_a_par','u_a_stu1');
    INSERT INTO "SeniorsSubject" ("id","tenantId","classId","name","updatedAt") VALUES
      ('sub_phys','t_a','cl_a10','Physics',NOW()),
      ('sub_chem','t_a','cl_a11','Chemistry',NOW());
    INSERT INTO "SeniorsTeacherAssignment" ("id","tenantId","teacherId","classId","subjectId") VALUES
      ('ta_phys','t_a','u_a_tch_phys','cl_a10','sub_phys'),
      ('ta_chem','t_a','u_a_tch_chem','cl_a11','sub_chem');
    INSERT INTO "SeniorsChapter" ("id","tenantId","subjectId","number","name","sortOrder","updatedAt") VALUES
      ('ch_phys','t_a','sub_phys',1,'Optics',1,NOW()),
      ('ch_chem','t_a','sub_chem',1,'Polymers',1,NOW());
    INSERT INTO "SeniorsTopic" ("id","tenantId","academicYearId","chapterId","slug","number","title","updatedAt") VALUES
      ('top_phys','t_a','ay_a','ch_phys','optics-intro','1.1','Optics Intro',NOW()),
      ('top_chem','t_a','ay_a','ch_chem','polymers-intro','1.1','Polymers Intro',NOW());
    INSERT INTO "SeniorsTopicContent" ("id","tenantId","topicId","academicYearId","contentType","title","body","status","updatedAt") VALUES
      ('cnt_chem','t_a','top_chem','ay_a','notes','Chem Notes','Safe chem body','draft',NOW()),
      ('cnt_paper_draft','t_a','top_phys','ay_a','previous_paper','Draft Paper 2026','Secret draft','draft',NOW()),
      ('cnt_paper_pub','t_a','top_phys','ay_a','previous_paper','Published Paper 2025','Public exam','published',NOW());
    INSERT INTO "SeniorsQuiz" ("id","tenantId","topicId","title","questions","draftTitle","draftQuestions","status","updatedAt") VALUES
      ('qz_chem','t_a','top_chem','Chem Quiz','[]','Chem Quiz','[]','draft',NOW());
    INSERT INTO "SeniorsAssignment" ("id","tenantId","academicYearId","title","subjectName","targetClassId","dueAt","attachmentUrls","createdById","updatedAt") VALUES
      ('asg_10','t_a','ay_a','Class 10 Optics HW','Physics','cl_a10',NOW() + INTERVAL '2 days',ARRAY['https://example.com/hw.pdf'],'u_a_tch_phys',NOW()),
      ('asg_11','t_a','ay_a','Class 11 Chem HW','Chemistry','cl_a11',NOW() + INTERVAL '2 days',ARRAY['https://example.com/chem.pdf'],'u_a_tch_chem',NOW());
    INSERT INTO "SeniorsAnalyticsEvent" ("id","tenantId","eventType","userId","role","metadata") VALUES
      ('ev_wb_10','t_a','wellbeing_pulse','u_a_stu1','student','{"mood":"stressed","note":"Exam stress in 10A"}'),
      ('ev_wb_11','t_a','wellbeing_pulse','u_a_stu2','student','{"mood":"stressed","note":"Private crisis note in 11A"}'),
      ('ev_lab_b','t_b','lab_rubric_defined','u_b_adm','teacher','{"title":"Beta Lab","subject":"Physics"}');
    INSERT INTO "SeniorsLeaveRequest" ("id","tenantId","studentId","parentId","fromDate","toDate","reason","status","updatedAt") VALUES
      ('lr_b','t_b','u_b_stu','u_b_adm',NOW(),NOW() + INTERVAL '1 day','Beta leave','pending',NOW());
    INSERT INTO "SeniorsServiceCatalog" ("id","tenantId","type","title","items","isOpen","updatedAt") VALUES
      ('cat_a','t_a','uniform','School Uniform','[{"id":"shirt","name":"Uniform Shirt","price":1200,"sizes":["M","L"]}]',true,NOW()),
      ('cat_b','t_b','uniform','Beta Uniform','[{"id":"b1","name":"Beta Blazer","price":2500}]',true,NOW());
    INSERT INTO "SeniorsServiceSelection" ("id","tenantId","catalogId","parentId","studentId","type","selections","totalAmount","status","updatedAt") VALUES
      ('sel_b','t_b','cat_b','u_b_adm','u_b_stu','uniform','[{"itemId":"b1","name":"Beta Blazer","qty":1,"price":2500}]',2500,'submitted',NOW());
    INSERT INTO "SeniorsFeeRecord" ("id","tenantId","studentId","title","category","amount","status","updatedAt") VALUES
      ('fee_b','t_b','u_b_stu','Beta Tuition','tuition',5000,'due',NOW());
    INSERT INTO "SeniorsTransportRoute" ("id","tenantId","name","stops","isActive","updatedAt") VALUES
      ('rt_b','t_b','Beta Route 1','[]',true,NOW());
  `);

  // Load real modules & route handlers
  const htmlSan = loadTsModule("src/shared/lib/html-sanitize.ts", sharedMocks);
  const loginRoute = loadTsModule("src/app/api/auth/seniors/login/route.ts", sharedMocks);
  const logoutRoute = loadTsModule("src/app/api/auth/seniors/logout/route.ts", sharedMocks);
  const admServicesRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/school-admin/parent-services/route.ts", sharedMocks);
  const parServicesRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/parent/services/route.ts", sharedMocks);
  const topicRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/topics/[topicId]/route.ts", sharedMocks);
  const topicPublishRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/topics/[topicId]/publish/route.ts", sharedMocks);
  const topicPreviewRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/topics/[topicId]/preview/route.ts", sharedMocks);
  const contentRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/content/route.ts", sharedMocks);
  const quizzesRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/quizzes/route.ts", sharedMocks);
  const assignmentsRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/assignments/route.ts", sharedMocks);
  const labsRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/labs/route.ts", sharedMocks);
  const gradingRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/grading/route.ts", sharedMocks);
  const triageRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/wellbeing-triage/route.ts", sharedMocks);
  const homeworkRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/homework/route.ts", sharedMocks);
  const repoMod = loadTsModule("src/infrastructure/seniors/seniors-repository.ts", sharedMocks);
  const uploadRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/media/upload/route.ts", sharedMocks);
  const publicMediaRoute = loadTsModule("src/app/api/public/seniors-media/[id]/route.ts", sharedMocks);
  const privateMediaRoute = loadTsModule("src/app/api/tenants/[slug]/seniors/media/[id]/route.ts", sharedMocks);
  const nextConfigSrc = fs.readFileSync(path.resolve(ROOT, "next.config.ts"), "utf8");

  // --- TEST 1: P1-1 Stored XSS & Unsafe URLs + CSP/Cache-Control ---
  assert.equal(htmlSan.sanitizeHrefUrl("javascript:alert(1)"), "");
  assert.equal(htmlSan.sanitizeHrefUrl("&#x6A;avascript:alert(1)"), "");
  assert.equal(htmlSan.sanitizeHrefUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(htmlSan.sanitizeHrefUrl("//evil.com/phish"), "");
  assert.equal(htmlSan.sanitizeHrefUrl("https://payments.example.com/pay?id=1"), "https://payments.example.com/pay?id=1");
  assert.equal(htmlSan.sanitizeHrefUrl("/api/tenants/p1c-alpha/seniors/media/123.pdf"), "/api/tenants/p1c-alpha/seniors/media/123.pdf");

  const xssMixed = `<p onclick="alert(1)">Hello <strong>world</strong></p>` +
    `<svg/onload=alert(1)><script>alert(2)</script></svg>` +
    `<scr<script></script>ipt>alert(3)</scr</script>ipt>` +
    `<a href="&#106;avascript:alert(4)" target="_blank">Click</a>` +
    `<iframe srcdoc="<script>alert(5)</script>"></iframe>` +
    `<img src="data:image/svg+xml;base64,PHN2Zz4=">` +
    `<iframe src="https://www.youtube.com/embed/abc123" width="560"></iframe>`;
  const cleanHtml = htmlSan.sanitizeRichHtml(xssMixed);
  assert.equal(/onload|javascript:|<script|<svg|srcdoc|image\/svg\+xml|<img|alert\(1\)|alert\(2\)|alert\(4\)|alert\(5\)/i.test(cleanHtml), false, `Sanitized HTML still dangerous: ${cleanHtml}`);
  assert.equal(cleanHtml.includes('<a target="_blank" rel="noopener noreferrer">Click</a>'), true);
  assert.match(cleanHtml, /<strong>world<\/strong>/);
  assert.match(cleanHtml, /https:\/\/www\.youtube\.com\/embed\/abc123/);
  assert.match(cleanHtml, /sandbox="allow-scripts allow-same-origin allow-presentation"/);
  assert.match(nextConfigSrc, /Content-Security-Policy/);
  assert.match(nextConfigSrc, /private, no-store, max-age=0/);
  console.log("✔ P1-1 XSS state-machine sanitizer, URL filter & security headers passed");

  // --- Sign in test actors against real PostgreSQL ---
  async function loginAs(tenant, email, role, ip) {
    const res = await loginRoute.POST(
      makeJsonReq("/api/auth/seniors/login", {
        method: "POST",
        body: { tenant, email, password: "Phase1cTest#123", role },
        ip,
      }),
    );
    assert.equal(res.status, 200, `Login failed for ${email}`);
    return { cookie: cookiePairHeader(res), viewer: cookieValue(res, "seniors_viewer")?.value ?? "" };
  }

  const admA = await loginAs("p1c-alpha", "admin@a.test", "school-admin", "10.30.0.1");
  const tchPhys = await loginAs("p1c-alpha", "phys@a.test", "teacher", "10.30.0.2");
  const parA = await loginAs("p1c-alpha", "par@a.test", "parent", "10.30.0.3");
  const stu1 = await loginAs("p1c-alpha", "stu1@a.test", "student", "10.30.0.4");
  const stu2 = await loginAs("p1c-alpha", "stu2@a.test", "student", "10.30.0.5");

  // --- TEST 2: Cross-account viewer cookie & client cache isolation ---
  assert.ok(stu1.viewer.length >= 16 && stu2.viewer.length >= 16);
  assert.notEqual(stu1.viewer, stu2.viewer, "Distinct user logins must rotate seniors_viewer cookie");
  const logoutRes = await logoutRoute.POST(
    makeJsonReq("/api/auth/seniors/logout", {
      method: "POST",
      body: { role: "student" },
      cookieHeader: stu1.cookie,
    }),
  );
  const clearedViewer = cookieValue(logoutRes, "seniors_viewer");
  assert.equal(clearedViewer?.value, "", "Logout must clear seniors_viewer cookie");

  // Test browser-mode client cache isolation helper under simulated window/document
  const store = new Map();
  let fakeCookie = `seniors_viewer=${stu1.viewer}`;
  globalThis.window = {
    localStorage: {
      get length() { return store.size; },
      key(i) { return [...store.keys()][i] ?? null; },
      getItem(k) { return store.has(k) ? store.get(k) : null; },
      setItem(k, v) { store.set(k, String(v)); },
      removeItem(k) { store.delete(k); },
    },
    sessionStorage: { removeItem() {} },
  };
  globalThis.document = {
    get cookie() { return fakeCookie; },
  };
  const cachePurgeMod = loadTsModule("src/shared/lib/seniors-client-cache-purge.ts", sharedMocks);
  assert.equal(cachePurgeMod.ensureActiveViewerScope(), stu1.viewer);
  store.set(`seniors-wellbeing-threads:p1c-alpha:${stu1.viewer}`, "secret");
  store.set("seniors-teacher-portal-v2", "teacher-pii");
  fakeCookie = `seniors_viewer=${stu2.viewer}`;
  assert.equal(cachePurgeMod.ensureActiveViewerScope(), stu2.viewer);
  cachePurgeMod.clearAllSeniorsClientCaches();
  assert.equal(store.size, 0, "Client caches & wellbeing transcripts must purge on logout/switch");
  delete globalThis.window;
  delete globalThis.document;
  console.log("✔ Viewer cookie rotation & client cache purge checks passed");

  // --- TEST 3: P0-6 Cross-tenant parent-services IDOR + URL write checks ---
  const ctxA = { params: Promise.resolve({ slug: "p1c-alpha" }) };
  for (const payload of [
    { action: "review_leave", id: "lr_b", status: "approved", adminNote: "hi" },
    { action: "review_order", id: "sel_b", status: "confirmed", adminNote: "hi" },
    { action: "create_fee", id: "fee_b", studentId: "u_b_stu", title: "Hack", amount: 1 },
    { action: "create_fee", studentId: "u_b_stu", title: "Cross tenant student", amount: 100 },
    { action: "create_route", id: "rt_b", name: "Hijacked route" },
    { action: "create_catalog", id: "cat_b", type: "uniform", title: "Hijacked catalog" },
    { action: "create_fee", studentId: "u_a_stu1", title: "Bad link fee", amount: 100, paymentLink: "javascript:alert(1)" },
  ]) {
    const res = await admServicesRoute.POST(
      makeJsonReq("/api/tenants/p1c-alpha/seniors/school-admin/parent-services", {
        method: "POST",
        body: payload,
        cookieHeader: admA.cookie,
      }),
      ctxA,
    );
    assert.ok(res.status === 400 || res.status === 404, `Expected 400/404 for ${payload.action}, got ${res.status}`);
  }
  const lrRow = await db.query(`SELECT "status" FROM "SeniorsLeaveRequest" WHERE "id" = 'lr_b'`);
  assert.equal(lrRow.rows[0].status, "pending");
  const feeCountB = await db.query(`SELECT count(*)::int AS cnt FROM "SeniorsFeeRecord" WHERE "studentId" = 'u_b_stu'`);
  assert.equal(feeCountB.rows[0].cnt, 1);
  console.log("✔ P0-6 Cross-tenant parent-services IDOR & student ownership checks passed");

  // --- TEST 4: P0-7 Authoritative pricing & quantity validation ---
  const priceRes = await parServicesRoute.POST(
    makeJsonReq("/api/tenants/p1c-alpha/seniors/parent/services", {
      method: "POST",
      body: {
        action: "catalog_selection",
        childId: "u_a_stu1",
        catalogId: "cat_a",
        catalogType: "uniform",
        selections: [{ itemId: "shirt", name: "Tampered", qty: 2, size: "M", price: 0.01 }],
      },
      cookieHeader: parA.cookie,
    }),
    ctxA,
  );
  assert.equal(priceRes.status, 200);
  const priceJson = await priceRes.json();
  const selRow = await db.query(`SELECT "totalAmount" FROM "SeniorsServiceSelection" WHERE "id" = $1`, [priceJson.id]);
  assert.equal(selRow.rows[0].totalAmount, 2400);

  for (const badQty of [-2, 0, 1.5, 99]) {
    const r = await parServicesRoute.POST(
      makeJsonReq("/api/tenants/p1c-alpha/seniors/parent/services", {
        method: "POST",
        body: {
          action: "catalog_selection",
          childId: "u_a_stu1",
          catalogId: "cat_a",
          catalogType: "uniform",
          selections: [{ itemId: "shirt", qty: badQty, size: "M", price: 1200 }],
        },
        cookieHeader: parA.cookie,
      }),
      ctxA,
    );
    assert.equal(r.status, 400, `Expected 400 for qty=${badQty}`);
  }
  console.log("✔ P0-7 Authoritative pricing & positive integer quantity checks passed");

  // --- TEST 5: P1-2 Teacher Scope, Labs, Grading Rate Limit & Wellbeing Triage ---
  const chemTopicCtx = { params: Promise.resolve({ slug: "p1c-alpha", topicId: "top_chem" }) };
  assert.equal((await topicRoute.GET(makeJsonReq("/t", { cookieHeader: tchPhys.cookie }), chemTopicCtx)).status, 403);
  assert.equal((await topicRoute.PATCH(makeJsonReq("/t", { method: "PATCH", body: { learningObjective: "X" }, cookieHeader: tchPhys.cookie }), chemTopicCtx)).status, 403);
  assert.equal((await topicPublishRoute.POST(makeJsonReq("/t", { method: "POST", cookieHeader: tchPhys.cookie }), chemTopicCtx)).status, 403);
  assert.equal((await topicPreviewRoute.GET(makeJsonReq("/t", { cookieHeader: tchPhys.cookie }), chemTopicCtx)).status, 403);
  assert.equal((await contentRoute.POST(makeJsonReq("/c", { method: "POST", body: { topicId: "top_chem", contentType: "notes", title: "X" }, cookieHeader: tchPhys.cookie }), ctxA)).status, 403);
  assert.equal((await contentRoute.PATCH(makeJsonReq("/c", { method: "PATCH", body: { contentId: "cnt_chem", title: "X" }, cookieHeader: tchPhys.cookie }), ctxA)).status, 403);
  assert.equal((await quizzesRoute.PATCH(makeJsonReq("/q", { method: "PATCH", body: { quizId: "qz_chem", title: "X", questions: [{ prompt: "?", options: ["a"], correctIndex: 0 }] }, cookieHeader: tchPhys.cookie }), ctxA)).status, 403);
  assert.equal((await quizzesRoute.DELETE(makeJsonReq("/q?quizId=qz_chem", { method: "DELETE", cookieHeader: tchPhys.cookie }), ctxA)).status, 403);

  const asgListRes = await assignmentsRoute.GET(makeJsonReq("/a", { cookieHeader: tchPhys.cookie }), ctxA);
  assert.equal(asgListRes.status, 200);
  const asgListJson = await asgListRes.json();
  assert.equal(asgListJson.assignments.some((a) => a.id === "asg_11"), false);
  assert.equal(
    (await assignmentsRoute.POST(
      makeJsonReq("/a", {
        method: "POST",
        body: { title: "Cross Class", dueAt: new Date(Date.now() + 86400000).toISOString(), targetClassId: "cl_a11" },
        cookieHeader: tchPhys.cookie,
      }),
      ctxA,
    )).status,
    403,
  );

  // Cross-tenant lab submission rejected
  assert.equal(
    (await labsRoute.POST(
      makeJsonReq("/labs", {
        method: "POST",
        body: { action: "submit_lab", labId: "ev_lab_b", observations: "x" },
        cookieHeader: stu1.cookie,
      }),
      ctxA,
    )).status,
    404,
  );

  // Student grading is rate-limited at 15 / 15 min
  for (let i = 0; i < 15; i += 1) {
    const gr = await gradingRoute.POST(
      makeJsonReq("/grading", {
        method: "POST",
        body: { question: "Q", markingScheme: "Chlorophyll absorbs light", studentAnswer: "Chlorophyll absorbs light", maxMarks: 5 },
        cookieHeader: stu1.cookie,
      }),
      ctxA,
    );
    assert.equal(gr.status, 200);
  }
  const grLimited = await gradingRoute.POST(
    makeJsonReq("/grading", {
      method: "POST",
      body: { question: "Q", markingScheme: "Chlorophyll", studentAnswer: "Chlorophyll", maxMarks: 5 },
      cookieHeader: stu1.cookie,
    }),
    ctxA,
  );
  assert.equal(grLimited.status, 429, "Student grading POST must enforce distributed rate limit");

  // Wellbeing triage scoped to teacher's assigned classes + eventId validated on POST
  const wbGet = await triageRoute.GET(makeJsonReq("/wb", { cookieHeader: tchPhys.cookie }), ctxA);
  assert.equal(wbGet.status, 200);
  const wbJson = await wbGet.json();
  assert.equal(wbJson.alerts.some((a) => a.id === "ev_wb_10"), true);
  assert.equal(wbJson.alerts.some((a) => a.id === "ev_wb_11"), false);
  assert.equal(
    (await triageRoute.POST(
      makeJsonReq("/wb", { method: "POST", body: { eventId: "ev_wb_11" }, cookieHeader: tchPhys.cookie }),
      ctxA,
    )).status,
    403,
  );
  console.log("✔ P1-2 Teacher scope, grading rate limit & wellbeing triage privacy passed");

  // --- TEST 6: P1-4 Student homework class-gating & published-only previous paper ---
  const stu1HwRes = await homeworkRoute.GET(makeJsonReq("/api/tenants/p1c-alpha/seniors/homework", { cookieHeader: stu1.cookie }), ctxA);
  const stu1HwJson = await stu1HwRes.json();
  assert.equal(stu1HwJson.assignments.some((a) => a.id === "asg_10"), true);
  assert.equal(stu1HwJson.assignments.some((a) => a.id === "asg_11"), false);
  assert.equal(
    (await homeworkRoute.GET(makeJsonReq("/api/tenants/p1c-alpha/seniors/homework?id=asg_11", { cookieHeader: stu1.cookie }), ctxA)).status,
    404,
  );
  assert.equal(await repoMod.loadHomeworkDetail("t_a", "asg_11", "u_a_stu1"), null);
  assert.equal(await repoMod.loadStudentPreviousPaperDetail("t_a", "u_a_stu1", "cnt_paper_draft"), null);
  assert.ok(await repoMod.loadStudentPreviousPaperDetail("t_a", "u_a_stu1", "cnt_paper_pub"));
  console.log("✔ P1-4 Class-gated homework & published-only previous paper checks passed");

  // --- TEST 7: Student media privacy & magic-byte validation ---
  const badForm = new FormData();
  badForm.append("file", new Blob(["<html><script>alert(1)</script></html>"], { type: "application/pdf" }), "evil.pdf");
  const badUpload = await uploadRoute.POST(
    makeFormReq("/api/tenants/p1c-alpha/seniors/media/upload", badForm, stu1.cookie, "10.30.0.44"),
    ctxA,
  );
  assert.equal(badUpload.status, 400);

  const goodForm = new FormData();
  goodForm.append("file", new Blob([Buffer.from("%PDF-1.4\n%%EOF")], { type: "application/pdf" }), "work.pdf");
  const goodUpload = await uploadRoute.POST(
    makeFormReq("/api/tenants/p1c-alpha/seniors/media/upload", goodForm, stu1.cookie, "10.30.0.44"),
    ctxA,
  );
  assert.equal(goodUpload.status, 200);
  const upJson = await goodUpload.json();
  assert.ok(upJson.url.startsWith("/api/tenants/p1c-alpha/seniors/media/"));
  const fileSeg = upJson.url.split("/").pop();

  assert.equal((await publicMediaRoute.GET(makeJsonReq(`/api/public/seniors-media/${fileSeg}`), { params: Promise.resolve({ id: fileSeg }) })).status, 404);
  assert.equal((await privateMediaRoute.GET(makeJsonReq(upJson.url), { params: Promise.resolve({ slug: "p1c-alpha", id: fileSeg }) })).status, 401);
  assert.equal((await privateMediaRoute.GET(makeJsonReq(upJson.url, { cookieHeader: stu2.cookie }), { params: Promise.resolve({ slug: "p1c-alpha", id: fileSeg }) })).status, 403);
  const stu1Media = await privateMediaRoute.GET(makeJsonReq(upJson.url, { cookieHeader: stu1.cookie }), { params: Promise.resolve({ slug: "p1c-alpha", id: fileSeg }) });
  assert.equal(stu1Media.status, 200);
  assert.match(stu1Media.headers.get("cache-control") ?? "", /private.*no-store/i);
  assert.equal((await privateMediaRoute.GET(makeJsonReq(upJson.url, { cookieHeader: parA.cookie }), { params: Promise.resolve({ slug: "p1c-alpha", id: fileSeg }) })).status, 200);
  assert.equal((await privateMediaRoute.GET(makeJsonReq(upJson.url, { cookieHeader: tchPhys.cookie }), { params: Promise.resolve({ slug: "p1c-alpha", id: fileSeg }) })).status, 200);
  console.log("✔ Student media privacy, magic bytes & tenant/owner isolation passed");

  await db.end();
  db = null;
  await globalThis.prisma?.$disconnect?.().catch(() => {});
  await globalThis.prismaPool?.end?.().catch(() => {});
  console.log("\nALL PHASE 1C REAL POSTGRESQL + HANDLER SECURITY TESTS PASSED!");
} catch (err) {
  console.error("PHASE 1C TEST ERROR:", err);
  process.exitCode = 1;
} finally {
  if (db) await db.end().catch(() => {});
  await globalThis.prisma?.$disconnect?.().catch(() => {});
  await globalThis.prismaPool?.end?.().catch(() => {});
  await adminPool.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [dbName],
  ).catch(() => {});
  await adminPool.query(`DROP DATABASE IF EXISTS "${dbName}"`).catch(() => {});
  await adminPool.end();
}
