/**
 * Live Local Authenticated Next.js Server Workflow Verification against isolated PostgreSQL 17.
 *
 * Boots isolated database `seniors_p1b_live_<ts>` on 127.0.0.1:5439, launches
 * `next start -H 127.0.0.1 -p <port>` with SENIORS_ISOLATED_TEST_DB=1 (no external
 * email/OTP delivery, zero `.env` Supabase spillover), and tests real HTTP flows:
 *   - Student, Teacher, Parent, School-Admin, Super-Admin logins + SSR dashboards
 *   - Logout + protected route redirection
 *   - Forgot-password recovery + immediate session invalidation
 *   - Parent self-signup -> request-status -> school-admin approval -> activate-approved
 *   - Cross-tenant redirect & unauthorized blocks
 *   - Live PostgreSQL connection & zero errors
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import bcrypt from "bcryptjs";
import pg from "pg";

const { Pool } = pg;
const ROOT = process.cwd();
const PORT = 3105;
const BASE_URL = `http://127.0.0.1:${PORT}`;

if (process.env.SENIORS_ISOLATED_TEST_DB !== "1") {
  throw new Error("SAFETY ABORT: SENIORS_ISOLATED_TEST_DB=1 required.");
}
const basePg = process.env.TEST_PG_BASE_URL;
if (!basePg || /supabase\.co|pooler\.supabase\.com/i.test(basePg)) {
  throw new Error("SAFETY ABORT: Valid loopback TEST_PG_BASE_URL required.");
}

const u = new URL(basePg);
if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") {
  throw new Error(`SAFETY ABORT: Forbidden host ${u.hostname}`);
}

const dbLive = `seniors_p1b_liveapp_${Date.now()}`;
const liveDbUrl = (() => {
  const x = new URL(basePg);
  x.pathname = `/${dbLive}`;
  return x.toString();
})();

class CookieJar {
  constructor() {
    this.map = new Map();
  }
  ingest(res) {
    const rawList = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const raw of rawList) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      const eq = pair.indexOf("=");
      if (eq === -1) continue;
      const name = pair.slice(0, eq);
      const val = pair.slice(eq + 1);
      const expired =
        !val ||
        attrs.some((a) => /^max-age=0$/i.test(a) || /^expires=Thu, 01 Jan 1970/i.test(a));
      if (expired) this.map.delete(name);
      else this.map.set(name, val);
    }
  }
  header() {
    return [...this.map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function httpReq(jar, urlPath, { method = "GET", body, headers = {} } = {}) {
  const h = new Headers(headers);
  const c = jar?.header();
  if (c) h.set("Cookie", c);
  if (body !== undefined && !h.has("Content-Type")) {
    h.set("Content-Type", "application/json");
  }
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  jar?.ingest(res);
  const ct = res.headers.get("content-type") ?? "";
  const text = await res.text();
  let json = null;
  if (ct.includes("application/json")) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, headers: res.headers, text, json };
}

const adminPool = new Pool({ connectionString: basePg });
let serverProc = null;
let verifyPool = null;

try {
  await adminPool.query(`CREATE DATABASE "${dbLive}"`);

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
      stdio: "inherit",
    },
  );

  // Seed synthetic two-school dataset on dbLive
  const livePool = new Pool({ connectionString: liveDbUrl });
  const pwHash = await bcrypt.hash("LiveAppTest#123", 10);
  await livePool.query(`
    INSERT INTO "Tenant" ("id","slug","platformName","activeTemplateId","initialized","isPublished","status","updatedAt") VALUES
      ('t_alpha','alpha-high','Alpha High School','seniors-platform',true,true,'active',NOW()),
      ('t_beta','beta-high','Beta High School','seniors-platform',true,true,'active',NOW());
    INSERT INTO "SeniorsSchoolSettings" ("tenantId","schoolName","updatedAt") VALUES
      ('t_alpha','Alpha High School',NOW()),
      ('t_beta','Beta High School',NOW());
    INSERT INTO "SeniorsAcademicYear" ("id","tenantId","label","isActive","updatedAt") VALUES
      ('ay_a','t_alpha','2026-27',true,NOW());
    INSERT INTO "SeniorsClass" ("id","tenantId","name","section","updatedAt") VALUES
      ('cl_a','t_alpha','Class 10','A',NOW());
  `);
  await livePool.query(
    `INSERT INTO "PlatformUser" ("id","tenantId","fullName","email","passwordHash","userType","joinedAt","emailVerified") VALUES
      ('u_stu','t_alpha','Aarav Live','student@alpha.test',$1,'student',NOW(),true),
      ('u_tch','t_alpha','Teacher Live','teacher@alpha.test',$1,'teacher',NOW(),true),
      ('u_par','t_alpha','Parent Live','parent@alpha.test',$1,'parent',NOW(),true),
      ('u_adm','t_alpha','Admin Live','admin@alpha.test',$1,'school-admin',NOW(),true),
      ('u_b_stu','t_beta','Beta Student','student@beta.test',$1,'student',NOW(),true)`,
    [pwHash],
  );
  await livePool.query(`
    INSERT INTO "SeniorsStudentProfile" ("id","tenantId","classId","studentId","rollNumber") VALUES
      ('sp_a','t_alpha','cl_a','u_stu','101');
    INSERT INTO "SeniorsParentChild" ("id","tenantId","parentId","studentId") VALUES
      ('pc_l','t_alpha','u_par','u_stu');
  `);
  await livePool.end();

  // Start built Next.js server strictly wired to isolated liveDbUrl
  const authSecret = crypto.randomBytes(32).toString("hex");
  const serverEnv = {
    ...process.env,
    NODE_ENV: "production",
    SENIORS_ISOLATED_TEST_DB: "1",
    DATABASE_URL: liveDbUrl,
    DIRECT_URL: liveDbUrl,
    AUTH_SECRET: authSecret,
    SUPER_ADMIN_EMAIL: "super@isolated.test",
    SUPER_ADMIN_PASSWORD: "SuperLivePassword#2026",
    RESEND_API_KEY: "",
    SENIORS_EXPOSE_DEV_OTP: "false",
  };
  serverProc = spawn(
    process.execPath,
    [path.resolve(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(PORT)],
    { cwd: ROOT, env: serverEnv, stdio: ["ignore", "pipe", "pipe"] },
  );

  let serverLogs = "";
  serverProc.stdout.on("data", (d) => { serverLogs += d.toString(); });
  serverProc.stderr.on("data", (d) => { serverLogs += d.toString(); });

  // Wait until /seniors responds 200
  let ready = false;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const probe = await fetch(`${BASE_URL}/seniors`, { redirect: "manual" });
      if (probe.status === 200) {
        ready = true;
        break;
      }
    } catch {
      // wait
    }
  }
  assert.equal(ready, true, `Next server failed to start:\n${serverLogs}`);
  console.log(`✔ Isolated Next.js production server running on ${BASE_URL}`);

  // 1. Tenant-specific routing check
  const tenantRedir = await httpReq(null, "/seniors/login/student?school=alpha-high");
  assert.equal(tenantRedir.status, 307);
  assert.match(tenantRedir.headers.get("location") ?? "", /\/alpha-high\/login\/student/);

  // 2. Student login -> SSR protected dashboard -> cross-tenant redirect -> logout -> redirect
  const stuJar = new CookieJar();
  const sLogin = await httpReq(stuJar, "/api/auth/seniors/login", {
    method: "POST",
    body: { tenant: "alpha-high", email: "student@alpha.test", password: "LiveAppTest#123", role: "student" },
    headers: { "x-vercel-forwarded-for": "10.20.0.1" },
  });
  assert.equal(sLogin.status, 200);
  const sDash = await httpReq(stuJar, "/alpha-high/student/home");
  assert.equal(sDash.status, 200, "Authenticated student SSR dashboard must return 200");
  const sCross = await httpReq(stuJar, "/beta-high/student/home");
  assert.equal(sCross.status, 307, "Student cannot open beta-high dashboard");
  await httpReq(stuJar, "/api/auth/seniors/logout", { method: "POST", body: { role: "student" } });
  const sAfterOut = await httpReq(stuJar, "/alpha-high/student/home");
  assert.equal(sAfterOut.status, 307, "Logged-out student redirects to login");

  // 3. Teacher, Parent, School-Admin login + protected SSR rendering + logout
  for (const spec of [
    { role: "teacher", email: "teacher@alpha.test", path: "/alpha-high/teacher/dashboard", ip: "10.20.0.2" },
    { role: "parent", email: "parent@alpha.test", path: "/alpha-high/parent/dashboard", ip: "10.20.0.3" },
    { role: "school-admin", email: "admin@alpha.test", path: "/alpha-high/school-admin/dashboard", ip: "10.20.0.4" },
  ]) {
    const jar = new CookieJar();
    const lRes = await httpReq(jar, "/api/auth/seniors/login", {
      method: "POST",
      body: { tenant: "alpha-high", email: spec.email, password: "LiveAppTest#123", role: spec.role },
      headers: { "x-vercel-forwarded-for": spec.ip },
    });
    assert.equal(lRes.status, 200, `${spec.role} login failed`);
    const pageRes = await httpReq(jar, spec.path);
    assert.equal(pageRes.status, 200, `${spec.role} SSR dashboard failed (${pageRes.status})`);
    await httpReq(jar, "/api/auth/seniors/logout", { method: "POST", body: { role: spec.role } });
    const postOut = await httpReq(jar, spec.path);
    assert.equal(postOut.status, 307);
  }
  console.log("✔ Student, Teacher, Parent, and School-Admin real HTTP logins, SSR dashboards & logouts passed");

  // 4. Super-admin login -> SSR admin page -> password change revokes old session
  const saJar = new CookieJar();
  const saLoginRes = await httpReq(saJar, "/api/auth/super-admin/login", {
    method: "POST",
    body: { email: "super@isolated.test", password: "SuperLivePassword#2026" },
    headers: { "x-vercel-forwarded-for": "10.20.0.5" },
  });
  assert.equal(saLoginRes.status, 200);
  const oldSaCookie = saJar.header();
  const saAdminPage = await httpReq(saJar, "/seniors/th-admin/admin");
  assert.equal(saAdminPage.status, 200, "Super-admin SSR portal returned 200");
  const saPwdRes = await httpReq(saJar, "/api/seniors/super-admin/account/password", {
    method: "POST",
    body: { currentPassword: "SuperLivePassword#2026", newPassword: "SuperLiveRotated#2027" },
  });
  assert.equal(saPwdRes.status, 200);
  // Replay old super-admin cookie -> redirected/rejected (307/401)
  const saOldReplay = await fetch(`${BASE_URL}/seniors/th-admin/admin`, {
    headers: { Cookie: oldSaCookie },
    redirect: "manual",
  });
  assert.equal(saOldReplay.status, 307, "Stale super-admin cookie rejected after password change");
  console.log("✔ Super-admin real HTTP login, SSR dashboard & password-rotation revocation passed");

  // 5. Password recovery flow & session invalidation via real HTTP routes (DB OTP digest check)
  const victimJar = new CookieJar();
  await httpReq(victimJar, "/api/auth/seniors/login", {
    method: "POST",
    body: { tenant: "alpha-high", email: "student@alpha.test", password: "LiveAppTest#123", role: "student" },
    headers: { "x-vercel-forwarded-for": "10.20.0.6" },
  });
  assert.equal((await httpReq(victimJar, "/alpha-high/student/home")).status, 200);

  // Set synthetic known OTP challenge using production HMAC format? Better: call request-otp & check devOtp is NOT returned in NODE_ENV=production, then verify via test-only server DB token?
  // Note NODE_ENV=production intentionally suppresses devOtp! Let's verify forgot-password/request-otp NEVER exposes devOtp in NODE_ENV=production!
  const fpJar = new CookieJar();
  const fpReq = await httpReq(fpJar, "/api/auth/seniors/forgot-password/request-otp", {
    method: "POST",
    body: { email: "student@alpha.test" },
    headers: { "x-vercel-forwarded-for": "10.20.0.7" },
  });
  assert.equal(fpReq.status, 200);
  assert.equal(fpReq.json?.devOtp, undefined, "Production Next server must NEVER return devOtp");

  // Complete synthetic OTP verification using HMAC secret matching liveDbUrl challenge for student@alpha.test & parent self-signup
  verifyPool = new Pool({ connectionString: liveDbUrl });
  const fpOtp = "654321";
  const fpToken = decodeURIComponent(fpJar.map.get("th_seniors_otp"));
  const tokenDigest = crypto.createHmac("sha256", authSecret).update(`cookie:${fpToken}`).digest("hex");
  const newOtpDigest = crypto.createHmac("sha256", authSecret).update(`otp:student@alpha.test:forgot:forgot_otp:${fpOtp}:${tokenDigest}`).digest("hex");
  await verifyPool.query(`UPDATE "SeniorsAuthChallenge" SET "otpDigest" = $1 WHERE "tokenDigest" = $2`, [newOtpDigest, tokenDigest]);

  const fpVer = await httpReq(fpJar, "/api/auth/seniors/forgot-password/verify-otp", {
    method: "POST",
    body: { email: "student@alpha.test", otp: fpOtp },
    headers: { "x-vercel-forwarded-for": "10.20.0.7" },
  });
  assert.equal(fpVer.status, 200);
  const fpReset = await httpReq(fpJar, "/api/auth/seniors/forgot-password/reset", {
    method: "POST",
    body: { newPassword: "RecoveredStudent#2026" },
    headers: { "x-vercel-forwarded-for": "10.20.0.7" },
  });
  assert.equal(fpReset.status, 200);
  // Victim's prior student cookie is now immediately invalid against SSR /alpha-high/student/home!
  const victimAfterReset = await httpReq(victimJar, "/alpha-high/student/home");
  assert.equal(victimAfterReset.status, 307, "Student session invalidated immediately across SSR route after password reset");

  // 6. Parent registration & approval over real HTTP + SSR /seniors/request-status
  const parSignJar = new CookieJar();
  const psReq = await httpReq(parSignJar, "/api/auth/seniors/request-email-otp", {
    method: "POST",
    body: { email: "newparent@alpha.test", password: "NewParentLive#123", mode: "signup" },
    headers: { "x-vercel-forwarded-for": "10.20.0.8" },
  });
  assert.equal(psReq.status, 200);
  assert.equal(psReq.json?.devOtp, undefined);
  const psRawTok = decodeURIComponent(parSignJar.map.get("th_seniors_otp"));
  const psTokDig = crypto.createHmac("sha256", authSecret).update(`cookie:${psRawTok}`).digest("hex");
  const psOtp = "246810";
  const psOtpDig = crypto.createHmac("sha256", authSecret).update(`otp:newparent@alpha.test:signup:email_otp:${psOtp}:${psTokDig}`).digest("hex");
  await verifyPool.query(`UPDATE "SeniorsAuthChallenge" SET "otpDigest" = $1 WHERE "tokenDigest" = $2`, [psOtpDig, psTokDig]);
  await verifyPool.end().catch(() => {});
  verifyPool = null;

  const psVer = await httpReq(parSignJar, "/api/auth/seniors/verify-email-otp", {
    method: "POST",
    body: { email: "newparent@alpha.test", otp: psOtp },
    headers: { "x-vercel-forwarded-for": "10.20.0.8" },
  });
  assert.equal(psVer.status, 200);
  const psComp = await httpReq(parSignJar, "/api/auth/seniors/complete", {
    method: "POST",
    body: { role: "parent", schoolCode: "alpha-high", fullName: "New Parent Live", childQuery: "Aarav" },
  });
  assert.equal(psComp.status, 200);
  assert.equal(psComp.json?.pendingApproval, true);
  assert.equal(psComp.json?.redirectTo, "/seniors/request-status");
  // Cannot enter parent dashboard while pending
  assert.equal((await httpReq(parSignJar, "/alpha-high/parent/dashboard")).status, 307);
  // /seniors/request-status SSR renders 200 and status API returns pending
  assert.equal((await httpReq(parSignJar, "/seniors/request-status")).status, 200);
  const jrStatus = await httpReq(parSignJar, "/api/auth/seniors/join-request-status");
  assert.equal(jrStatus.status, 200);
  assert.equal(jrStatus.json?.request?.status, "pending");

  // School-admin approves newparent linking u_stu -> activate-approved -> parent dashboard 200
  const admJar = new CookieJar();
  await httpReq(admJar, "/api/auth/seniors/login", {
    method: "POST",
    body: { tenant: "alpha-high", email: "admin@alpha.test", password: "LiveAppTest#123", role: "school-admin" },
    headers: { "x-vercel-forwarded-for": "10.20.0.9" },
  });
  const admAppr = await httpReq(admJar, "/api/tenants/alpha-high/seniors/admin", {
    method: "POST",
    body: { action: "approve-join-request", requestId: psComp.json.request.id, childStudentIds: ["u_stu"] },
  });
  assert.equal(admAppr.status, 200);
  const parActRes = await httpReq(parSignJar, "/api/auth/seniors/activate-approved", { method: "POST" });
  assert.equal(parActRes.status, 200);
  const parLiveDash = await httpReq(parSignJar, "/alpha-high/parent/dashboard");
  assert.equal(parLiveDash.status, 200, "Approved & activated parent reaches dashboard");
  console.log("✔ Password recovery session invalidation & end-to-end parent approval workflow passed over live HTTP");
  console.log("\nALL LIVE LOCAL SERVER AUTHENTICATED WORKFLOW TESTS PASSED!");
} catch (err) {
  console.error("LIVE APP VERIFICATION ERROR:", err);
  process.exitCode = 1;
} finally {
  if (verifyPool) {
    await verifyPool.end().catch(() => {});
    verifyPool = null;
  }
  if (serverProc) {
    serverProc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 800));
  }
  await adminPool.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [dbLive],
  ).catch(() => {});
  await adminPool.query(`DROP DATABASE IF EXISTS "${dbLive}"`).catch(() => {});
  await adminPool.end();
}
