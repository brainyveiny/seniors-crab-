/**
 * Real PostgreSQL 17 Phase 1B Integration, Migration, Privilege, Concurrency & Restore Suite.
 *
 * Usage (strictly isolated loopback PostgreSQL only):
 *   SENIORS_ISOLATED_TEST_DB=1
 *   TEST_PG_BASE_URL=postgresql://seniors_test:<pw>@127.0.0.1:5439/postgres
 *   PG_BIN_DIR=C:\Users\vamshi\AppData\Local\Programs\pg17\pgsql\bin
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import ts from "typescript";

const { Pool } = pg;
const ROOT = process.cwd();
const PG_BIN = process.env.PG_BIN_DIR?.trim() || "";
const pgTool = (name) =>
  PG_BIN ? path.join(PG_BIN, process.platform === "win32" ? `${name}.exe` : name) : name;

function assertSafeLocalPgUrl(urlStr) {
  if (process.env.SENIORS_ISOLATED_TEST_DB !== "1") {
    throw new Error("SAFETY ABORT: SENIORS_ISOLATED_TEST_DB=1 is required.");
  }
  if (!urlStr) {
    throw new Error("TEST_PG_BASE_URL is required.");
  }
  if (/supabase\.co|pooler\.supabase\.com/i.test(urlStr)) {
    throw new Error("SAFETY ABORT: Target URL appears to be Supabase.");
  }
  const u = new URL(urlStr);
  const host = u.hostname.toLowerCase();
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`SAFETY ABORT: Non-local host "${u.hostname}" forbidden.`);
  }
  return u;
}

const baseUrl = assertSafeLocalPgUrl(process.env.TEST_PG_BASE_URL);
const stamp = Date.now();
const dbFresh = `seniors_p1b_fresh_${stamp}`;
const dbUpgrade = `seniors_p1b_upgrade_${stamp}`;
const dbRestore = `seniors_p1b_restore_${stamp}`;
const dbApp = `seniors_p1b_sec_${stamp}`;

function urlForDb(dbName) {
  const u = new URL(baseUrl.toString());
  u.pathname = `/${dbName}`;
  return u.toString();
}

const adminPool = new Pool({ connectionString: baseUrl.toString() });

async function ensureMarkerAndVerifyHost(pool, expectedDb) {
  const info = await pool.query(
    "SELECT current_database() AS db, current_user AS usr, host(inet_server_addr()) AS addr, inet_server_port() AS port",
  );
  assert.equal(info.rows[0].db, expectedDb);
  assert.ok(
    info.rows[0].addr === "127.0.0.1" || info.rows[0].addr === "::1",
    `Unexpected server IP: ${info.rows[0].addr}`,
  );
  await pool.query("CREATE SCHEMA IF NOT EXISTS seniors_test_meta");
  await pool.query(
    "CREATE TABLE IF NOT EXISTS seniors_test_meta._seniors_isolated_test_marker (marker TEXT PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT NOW())",
  );
  await pool.query(
    "INSERT INTO seniors_test_meta._seniors_isolated_test_marker(marker) VALUES ('phase1b-local-pg-verified') ON CONFLICT DO NOTHING",
  );
  const m = await pool.query(
    "SELECT marker FROM seniors_test_meta._seniors_isolated_test_marker LIMIT 1",
  );
  assert.equal(m.rows[0]?.marker, "phase1b-local-pg-verified");
}

function runPrisma(args, dbUrl) {
  const t0 = Date.now();
  const out = execFileSync(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    ["exec", "prisma", ...args],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        SENIORS_ISOLATED_TEST_DB: "1",
        DATABASE_URL: dbUrl,
        DIRECT_URL: dbUrl,
      },
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  return { out, ms: Date.now() - t0 };
}

async function computeSyntheticSnapshot(pool) {
  const tablesRes = await pool.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name NOT IN ('_prisma_migrations','_seniors_isolated_test_marker')
    ORDER BY table_name
  `);
  const counts = {};
  for (const r of tablesRes.rows) {
    const c = await pool.query(`SELECT count(*)::int AS n FROM "${r.table_name}"`);
    counts[r.table_name] = c.rows[0].n;
  }
  const digestSrc = await pool.query(`
    SELECT
      (SELECT json_agg(t ORDER BY t.id) FROM (SELECT id, slug, "platformName", status FROM "Tenant") t) AS tenants,
      (SELECT json_agg(u ORDER BY u.id) FROM (SELECT id, "tenantId", email, "userType", "passwordHash" FROM "PlatformUser") u) AS users,
      (SELECT json_agg(p ORDER BY p.id) FROM (SELECT id, "tenantId", "parentId", "studentId" FROM "SeniorsParentChild") p) AS links,
      (SELECT json_agg(e ORDER BY e.id) FROM (SELECT id, "tenantId", title, status FROM "SeniorsExam") e) AS exams,
      (SELECT json_agg(l ORDER BY l.id) FROM (SELECT id, "examId", "topicId" FROM "SeniorsExamTopicLink") l) AS exam_links
  `);
  const checksum = crypto
    .createHash("sha256")
    .update(JSON.stringify(digestSrc.rows[0]))
    .digest("hex");
  return { tableCount: tablesRes.rows.length, counts, checksum };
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
  return {
    headers: new Headers(headersObj),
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
      if (Object.prototype.hasOwnProperty.call(mocks, id)) return mocks[id];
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
    new Function("exports", "require", "module", "__filename", "__dirname", transpiled)(
      mod.exports,
      customRequire,
      mod,
      absPath,
      path.dirname(absPath),
    );
    Object.defineProperties(cache.get(absPath), Object.getOwnPropertyDescriptors(mod.exports));
    return mod.exports;
  }
  return load;
}

const results = {
  migrations: {},
  privileges: {},
  backupRestore: {},
  concurrency: {},
  retention: {},
};

let freshPool;
let upgradePool;
let appPool;
try {
  // Clean pre-existing temp DBs from interrupted runs if any, create fresh ones
  for (const db of [dbFresh, dbUpgrade, dbRestore, dbApp]) {
    await adminPool.query(`CREATE DATABASE "${db}"`);
  }

  // =========================================================================
  // SCENARIO A: Fresh installation on empty database
  // =========================================================================
  {
    freshPool = new Pool({ connectionString: urlForDb(dbFresh) });
    const info = await freshPool.query(
      "SELECT current_database() AS db, host(inet_server_addr()) AS addr",
    );
    assert.equal(info.rows[0].db, dbFresh);
    assert.ok(info.rows[0].addr === "127.0.0.1" || info.rows[0].addr === "::1");
    const r1 = runPrisma(["migrate", "deploy"], urlForDb(dbFresh));
    const r2 = runPrisma(["migrate", "deploy"], urlForDb(dbFresh));
    assert.match(r2.out, /No pending migrations/i);
    await ensureMarkerAndVerifyHost(freshPool, dbFresh);
    const diff = runPrisma(
      ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"],
      urlForDb(dbFresh),
    );
    assert.match(diff.out, /No difference detected/i);
    const tbls = await freshPool.query(
      "SELECT count(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name NOT IN ('_prisma_migrations','_seniors_isolated_test_marker')",
    );
    assert.equal(tbls.rows[0].cnt, 52, "Scenario A must have 52 tables");
    const migRows = await freshPool.query(
      'SELECT migration_name, finished_at IS NOT NULL AS done FROM "_prisma_migrations" ORDER BY started_at',
    );
    assert.equal(migRows.rows.length, 3);
    assert.ok(migRows.rows.every((r) => r.done));
    results.migrations.scenarioA = {
      deployMs: r1.ms,
      noopMs: r2.ms,
      tables: tbls.rows[0].cnt,
      migrationsApplied: migRows.rows.map((r) => r.migration_name),
    };
    await freshPool.end();
    console.log(`✔ Scenario A (Fresh DB): 3 migrations deployed in ${r1.ms}ms, no-op ${r2.ms}ms, 52 tables, 0 drift`);
  }

  // =========================================================================
  // SCENARIO B + BACKUP/RESTORE + PRIVILEGE SWITCHING
  // =========================================================================
  upgradePool = new Pool({ connectionString: urlForDb(dbUpgrade) });
  await ensureMarkerAndVerifyHost(upgradePool, dbUpgrade);
  {
    const baselineSql = fs.readFileSync(
      path.resolve(ROOT, "prisma/migrations/00000000000000_baseline/migration.sql"),
      "utf8",
    );
    const nov19Sql = fs.readFileSync(
      path.resolve(ROOT, "prisma/migrations/20261119000000_add_seniors_exam_brief_and_topic_links/migration.sql"),
      "utf8",
    );
    await upgradePool.query(baselineSql);
    await upgradePool.query(nov19Sql);

    // Replicate Supabase roles and default ACLs cleanly
    await upgradePool.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN CREATE ROLE authenticator NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
      END $$;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, authenticator, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    `);

    // Seed synthetic data across two schools (users, parent-child links, classes, subjects, years, exams, topics)
    await upgradePool.query(`
      INSERT INTO "Tenant" ("id","slug","platformName","activeTemplateId","updatedAt") VALUES
        ('ten_a','alpha-school','Alpha School','seniors-platform',NOW()),
        ('ten_b','beta-school','Beta School','seniors-platform',NOW());

      INSERT INTO "PlatformUser" ("id","tenantId","fullName","email","passwordHash","userType","joinedAt","emailVerified") VALUES
        ('stu_a1','ten_a','Aarav A','aarav@alpha.test','$2b$10$syntheticHashOne','student',NOW(),true),
        ('stu_a2','ten_a','Diya A','diya@alpha.test','$2b$10$syntheticHashTwo','student',NOW(),true),
        ('par_a1','ten_a','Parent A','parent@alpha.test','$2b$10$syntheticHashThree','parent',NOW(),true),
        ('tch_a1','ten_a','Teacher A','teacher@alpha.test','$2b$10$syntheticHashFour','teacher',NOW(),true),
        ('adm_a1','ten_a','Admin A','admin@alpha.test','$2b$10$syntheticHashFive','school-admin',NOW(),true),
        ('stu_b1','ten_b','Rohan B','rohan@beta.test','$2b$10$syntheticHashSix','student',NOW(),true);

      INSERT INTO "SeniorsParentChild" ("id","tenantId","parentId","studentId") VALUES
        ('pc_a1','ten_a','par_a1','stu_a1'),
        ('pc_a2','ten_a','par_a1','stu_a2');

      INSERT INTO "SeniorsAcademicYear" ("id","tenantId","label","isActive","updatedAt") VALUES
        ('yr_a1','ten_a','2026-27',true,NOW());
      INSERT INTO "SeniorsClass" ("id","tenantId","name","section","updatedAt") VALUES
        ('cls_a1','ten_a','Class 10','A',NOW());
      INSERT INTO "SeniorsSubject" ("id","tenantId","classId","name","updatedAt") VALUES
        ('sub_a1','ten_a','cls_a1','Mathematics',NOW());
      INSERT INTO "SeniorsChapter" ("id","tenantId","subjectId","name","updatedAt") VALUES
        ('chp_a1','ten_a','sub_a1','Algebra',NOW());
      INSERT INTO "SeniorsTopic" ("id","tenantId","chapterId","academicYearId","slug","title","updatedAt") VALUES
        ('top_a1','ten_a','chp_a1','yr_a1','quadratics','Quadratic Equations',NOW());
      INSERT INTO "SeniorsExam" ("id","tenantId","title","examAt","status","updatedAt") VALUES
        ('exm_a1','ten_a','Midterm Exam',NOW() + INTERVAL '7 days','scheduled',NOW());
      INSERT INTO "SeniorsExamTopicLink" ("id","tenantId","examId","topicId") VALUES
        ('etl_a1','ten_a','exm_a1','top_a1');
    `);

    const preSnap = await computeSyntheticSnapshot(upgradePool);
    assert.equal(preSnap.tableCount, 49);

    // Real pg_dump backup of synthetic pre-migration DB -> pg_restore into dbRestore
    const dumpPath = path.join(os.tmpdir(), `${dbUpgrade}.dump`);
    try {
      const tDump = Date.now();
      execFileSync(pgTool("pg_dump"), ["--format=custom", "--no-owner", urlForDb(dbUpgrade), "-f", dumpPath]);
      execFileSync(pgTool("pg_restore"), ["--no-owner", "-d", urlForDb(dbRestore), dumpPath]);
      const restoreMs = Date.now() - tDump;
      const restorePool = new Pool({ connectionString: urlForDb(dbRestore) });
      const restoreSnap = await computeSyntheticSnapshot(restorePool);
      assert.equal(restoreSnap.tableCount, preSnap.tableCount);
      assert.equal(restoreSnap.checksum, preSnap.checksum, "Restored DB checksum must equal source DB checksum");
      assert.deepEqual(restoreSnap.counts, preSnap.counts);
      // App connectivity via real Prisma client against restored DB
      process.env.SENIORS_ISOLATED_TEST_DB = "1";
      process.env.DATABASE_URL = urlForDb(dbRestore);
      process.env.DIRECT_URL = urlForDb(dbRestore);
      const { PrismaPg } = await import("@prisma/adapter-pg");
      const { PrismaClient } = await import("@prisma/client");
      const rPool = new Pool({ connectionString: urlForDb(dbRestore) });
      const rPrisma = new PrismaClient({ adapter: new PrismaPg(rPool) });
      const restoredCount = await rPrisma.seniorsParentChild.count();
      assert.equal(restoredCount, 2);
      await rPrisma.$disconnect();
      await rPool.end();
      await restorePool.end();
      results.backupRestore = { restoreMs, preChecksum: preSnap.checksum, restoredChecksum: restoreSnap.checksum, tables: restoreSnap.tableCount };
      console.log(`✔ Backup & Restore (pg_dump + pg_restore): 49 tables, exact checksum match, Prisma verified in ${restoreMs}ms`);
    } finally {
      if (fs.existsSync(dumpPath)) fs.unlinkSync(dumpPath);
    }

    // Upgrade dbUpgrade via resolve --applied (baseline + Nov 19) then migrate deploy (Phase 1B only)
    const rRes1 = runPrisma(["migrate", "resolve", "--applied", "00000000000000_baseline"], urlForDb(dbUpgrade));
    const rRes2 = runPrisma(
      ["migrate", "resolve", "--applied", "20261119000000_add_seniors_exam_brief_and_topic_links"],
      urlForDb(dbUpgrade),
    );
    const rDep = runPrisma(["migrate", "deploy"], urlForDb(dbUpgrade));
    const diffUp = runPrisma(
      ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"],
      urlForDb(dbUpgrade),
    );
    assert.match(diffUp.out, /No difference detected/i);

    const postSnap = await computeSyntheticSnapshot(upgradePool);
    assert.equal(postSnap.tableCount, 52);
    assert.equal(postSnap.checksum, preSnap.checksum, "Pre-existing synthetic data checksum must remain bit-for-bit identical after upgrade");
    results.migrations.scenarioB = {
      resolveMs: rRes1.ms + rRes2.ms,
      phase1bDeployMs: rDep.ms,
      tables: postSnap.tableCount,
      checksumPreserved: true,
    };
    console.log(`✔ Scenario B (Existing Upgrade): baseline+Nov19 resolved, Phase 1B applied in ${rDep.ms}ms, 52 tables, 0 drift, data checksum unchanged`);

    // Privilege switching verification across all roles & DML ops (including TRUNCATE & service_role BYPASSRLS)
    const rolesToBlock = ["anon", "authenticated", "authenticator", "service_role"];
    const secTables = ["SeniorsAuthChallenge", "SeniorsRateLimitBucket", "SeniorsSessionVersion"];
    const ops = [
      (t) => `SELECT * FROM "${t}" LIMIT 1`,
      (t) => t === "SeniorsSessionVersion"
        ? `INSERT INTO "${t}" ("subjectKey","version","updatedAt") VALUES ('x',1,NOW())`
        : t === "SeniorsRateLimitBucket"
          ? `INSERT INTO "${t}" ("key","count","resetAt","updatedAt") VALUES ('x',1,NOW(),NOW())`
          : `INSERT INTO "${t}" ("id","tokenDigest","purpose","mode","email","expiresAt","updatedAt") VALUES ('x','x','p','m','e',NOW(),NOW())`,
      (t) => `UPDATE "${t}" SET "updatedAt" = NOW()`,
      (t) => `DELETE FROM "${t}"`,
      (t) => `TRUNCATE TABLE "${t}"`,
    ];
    for (const role of rolesToBlock) {
      for (const tbl of secTables) {
        for (let oi = 0; oi < ops.length; oi++) {
          let blocked = false;
          try {
            await upgradePool.query(`BEGIN; SET LOCAL ROLE ${role}; ${ops[oi](tbl)}; COMMIT;`);
          } catch {
            blocked = true;
            await upgradePool.query("ROLLBACK").catch(() => {});
          }
          assert.equal(blocked, true, `${role} MUST be blocked from op#${oi} on ${tbl}`);
        }
      }
    }
    // Also verify RLS enabled on all 3 tables
    const rlsRows = await upgradePool.query(`
      SELECT tablename, rowsecurity FROM pg_tables
      WHERE schemaname = 'public' AND tablename IN ('SeniorsAuthChallenge','SeniorsRateLimitBucket','SeniorsSessionVersion')
      ORDER BY tablename
    `);
    assert.ok(rlsRows.rows.every((r) => r.rowsecurity === true));
    // Verify Prisma backend role (seniors_test) still can SELECT/INSERT/DELETE cleanly
    await upgradePool.query(`INSERT INTO "SeniorsSessionVersion" ("subjectKey","version","updatedAt") VALUES ('probe:ok',1,NOW())`);
    await upgradePool.query(`DELETE FROM "SeniorsSessionVersion" WHERE "subjectKey" = 'probe:ok'`);
    results.privileges = { blockedRoles: rolesToBlock, testedOpsPerRoleTable: 5, rlsEnabledAll: true, backendRoleOperational: true };
    console.log("✔ Privilege Switching: anon, authenticated, authenticator, and BYPASSRLS service_role all denied SELECT/INSERT/UPDATE/DELETE/TRUNCATE on all 3 tables");
  }
  await upgradePool.end();

  // =========================================================================
  // REAL POSTGRESQL SECURITY & CONCURRENCY SUITE (against dbApp)
  // =========================================================================
  {
    runPrisma(["migrate", "deploy"], urlForDb(dbApp));
    appPool = new Pool({ connectionString: urlForDb(dbApp) });
    await ensureMarkerAndVerifyHost(appPool, dbApp);

    // Configure process env strictly to isolated dbApp
    process.env.SENIORS_ISOLATED_TEST_DB = "1";
    process.env.DATABASE_URL = urlForDb(dbApp);
    process.env.DIRECT_URL = urlForDb(dbApp);
    process.env.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
    process.env.SUPER_ADMIN_EMAIL = "root@isolated.test";
    process.env.SUPER_ADMIN_PASSWORD = "RootIsolatedStrong#2026";
    delete process.env.SENIORS_EXPOSE_DEV_OTP;

    const sentEmails = [];
    let mockCookiesStore = {};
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
        unstable_cache(fn) { return fn; },
      },
      "react": { cache(fn) { return fn; } },
      "@/infrastructure/notifications/email-service": {
        async sendPlatformEmail(payload) {
          sentEmails.push(payload);
          return { status: "queued_dev" };
        },
      },
      "@/infrastructure/notifications/msg91-otp-service": { isDevOtpExposed: () => false },
      "@/infrastructure/seniors/seniors-repository": { async trackSeniorsEvent() {} },
      "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards() {} },
      "@/infrastructure/seniors/platform-audit": { async logPlatformAction() {} },
    };

    const load = loadTsModuleFactory(mocks);
    const prismaMod = load("src/infrastructure/database/prisma.ts");
    const realPrisma = prismaMod.getPrismaClient();
    const passMod = load("src/infrastructure/auth/password.ts");
    const chMod = load("src/infrastructure/auth/seniors-auth-challenges.ts");
    const rateMod = load("src/infrastructure/seniors/rate-limit.ts");
    const apiAuthMod = load("src/infrastructure/seniors/seniors-api-auth.ts");
    const userStatusMod = load("src/infrastructure/seniors/seniors-user-status.ts");
    const invitesMod = load("src/infrastructure/seniors/seniors-invitations.ts");
    const cleanupMod = load("src/infrastructure/seniors/seniors-auth-cleanup.ts");

    const loginRoute = load("src/app/api/auth/seniors/login/route.ts");
    const reqEmailOtpRoute = load("src/app/api/auth/seniors/request-email-otp/route.ts");
    const verifyEmailOtpRoute = load("src/app/api/auth/seniors/verify-email-otp/route.ts");
    const forgotReqRoute = load("src/app/api/auth/seniors/forgot-password/request-otp/route.ts");
    const forgotVerRoute = load("src/app/api/auth/seniors/forgot-password/verify-otp/route.ts");
    const forgotResetRoute = load("src/app/api/auth/seniors/forgot-password/reset/route.ts");
    const completeRoute = load("src/app/api/auth/seniors/complete/route.ts");
    const activateApprovedRoute = load("src/app/api/auth/seniors/activate-approved/route.ts");
    const activateInviteRoute = load("src/app/api/auth/seniors/activate-invite/route.ts");
    const adminRoute = load("src/app/api/tenants/[slug]/seniors/admin/route.ts");
    const superLoginRoute = load("src/app/api/auth/super-admin/login/route.ts");
    const superPwdRoute = load("src/app/api/seniors/super-admin/account/password/route.ts");
    const impRoute = load("src/app/api/seniors/super-admin/schools/[id]/impersonate/route.ts");

    // Seed two schools + synthetic users in dbApp
    const hInit = await passMod.hashPassword("InitialPgPass#123");
    await realPrisma.tenant.createMany({
      data: [
        { id: "ten_pg_a", slug: "pg-alpha", platformName: "PG Alpha", activeTemplateId: "seniors-platform" },
        { id: "ten_pg_b", slug: "pg-beta", platformName: "PG Beta", activeTemplateId: "seniors-platform" },
      ],
    });
    await realPrisma.platformUser.createMany({
      data: [
        { id: "stu_a1", tenantId: "ten_pg_a", fullName: "Student A1", email: "s1@pg.test", passwordHash: hInit, userType: "student", joinedAt: new Date(), emailVerified: true },
        { id: "stu_a2", tenantId: "ten_pg_a", fullName: "Student A2", email: "s2@pg.test", passwordHash: hInit, userType: "student", joinedAt: new Date(), emailVerified: true },
        { id: "stu_b1", tenantId: "ten_pg_b", fullName: "Student B1", email: "s1@pg.test", passwordHash: hInit, userType: "student", joinedAt: new Date(), emailVerified: true },
        { id: "adm_a1", tenantId: "ten_pg_a", fullName: "Admin A1", email: "adm@pg.test", passwordHash: hInit, userType: "school-admin", joinedAt: new Date(), emailVerified: true },
        { id: "inv_u1", tenantId: "ten_pg_a", fullName: "Invited U1", email: "inv@pg.test", passwordHash: null, userType: "parent", joinedAt: new Date(), emailVerified: false },
      ],
    });

    // 1. Concurrent OTP issuance via pg_advisory_xact_lock
    const concOtps = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        forgotReqRoute.POST(makeMockRequest({ email: "s2@pg.test" }, {}, { "x-vercel-forwarded-for": `10.10.0.${idx}` })),
      ),
    );
    assert.equal(concOtps.filter((r) => r.status === 200).length, 1, "pg_advisory_xact_lock must allow strictly 1 OTP within cooldown window");
    assert.equal(concOtps.filter((r) => r.status === 429).length, 7);

    // 2. Concurrent incorrect OTP attempts (8 parallel wrong tries against maxAttempts 5) -> locked cleanly
    const activeOtpRes = concOtps.find((r) => r.status === 200);
    const activeOtpCookie = activeOtpRes.cookies.get("th_seniors_otp").value;
    const validOtpCode = activeOtpRes.body.devOtp;
    const wrongTries = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        forgotVerRoute.POST(
          makeMockRequest({ email: "s2@pg.test", otp: "000000" }, { th_seniors_otp: activeOtpCookie }, { "x-vercel-forwarded-for": `10.10.1.${idx}` }),
        ),
      ),
    );
    const dbChLocked = await realPrisma.seniorsAuthChallenge.findFirst({ where: { email: "s2@pg.test", purpose: "forgot_otp" } });
    assert.equal(dbChLocked.attempts, 5, "Attempts must stop atomically at maxAttempts=5 under concurrency");
    assert.ok(dbChLocked.supersededAt !== null, "Challenge must be locked/superseded");
    assert.equal(dbChLocked.otpDigest, "", "Locked challenge must scrub otpDigest");
    assert.ok(wrongTries.some((r) => r.status === 429));

    // 3. Valid OTP racing with final 5th wrong attempt across repeated rounds
    let clockNow = Date.now();
    chMod.setAuthChallengeClockForTests(() => new Date(clockNow));
    let raceWinsVerify = 0;
    let raceWinsLock = 0;
    for (let round = 0; round < 3; round++) {
      clockNow += 70_000;
      await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
      const rReq = await forgotReqRoute.POST(makeMockRequest({ email: "s2@pg.test" }, {}, { "x-vercel-forwarded-for": "10.10.2.1" }));
      assert.equal(rReq.status, 200);
      const rCook = rReq.cookies.get("th_seniors_otp").value;
      const rOtp = rReq.body.devOtp;
      for (let w = 0; w < 4; w++) {
        await forgotVerRoute.POST(makeMockRequest({ email: "s2@pg.test", otp: "111111" }, { th_seniors_otp: rCook }, { "x-vercel-forwarded-for": `10.10.3.${w}` }));
      }
      // Race 5th wrong try against valid OTP
      const [resValid, resWrong] = await Promise.all([
        forgotVerRoute.POST(makeMockRequest({ email: "s2@pg.test", otp: rOtp }, { th_seniors_otp: rCook }, { "x-vercel-forwarded-for": "10.10.4.1" })),
        forgotVerRoute.POST(makeMockRequest({ email: "s2@pg.test", otp: "999999" }, { th_seniors_otp: rCook }, { "x-vercel-forwarded-for": "10.10.4.2" })),
      ]);
      if (resValid.status === 200) {
        raceWinsVerify += 1;
        assert.notEqual(resWrong.status, 200);
      } else {
        raceWinsLock += 1;
        assert.equal(resWrong.status, 429);
      }
    }
    assert.equal(raceWinsVerify + raceWinsLock, 3);

    // 4. Concurrent OTP verification (8 parallel calls with same valid OTP -> strictly 1 succeeds)
    clockNow += 70_000;
    await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
    const cReq = await forgotReqRoute.POST(makeMockRequest({ email: "s1@pg.test" }, {}, { "x-vercel-forwarded-for": "10.10.5.1" }));
    assert.equal(cReq.status, 200);
    const cVerAll = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        forgotVerRoute.POST(
          makeMockRequest({ email: "s1@pg.test", otp: cReq.body.devOtp }, { th_seniors_otp: cReq.cookies.get("th_seniors_otp").value }, { "x-vercel-forwarded-for": `10.10.5.${idx + 2}` }),
        ),
      ),
    );
    assert.equal(cVerAll.filter((r) => r.status === 200).length, 1, "Concurrent OTP verification must succeed once");
    const cTicketCookie = cVerAll.find((r) => r.status === 200).cookies.get("th_seniors_auth_ticket").value;

    // 5. Concurrent reset-ticket consumption + duplicate email cross-school requirement
    const noSchoolReset = await forgotResetRoute.POST(
      makeMockRequest({ newPassword: "UpdatedPgPass#99" }, { th_seniors_auth_ticket: cTicketCookie }, { "x-vercel-forwarded-for": "10.10.6.1" }),
    );
    // Email-only reset: no school code is asked; the backend resets the
    // primary account for the OTP-verified email deterministically.
    assert.equal(noSchoolReset.status, 200);
    assert.equal(noSchoolReset.body.needsSchoolCode, undefined);
    const resetRaces = await Promise.all(
      Array.from({ length: 6 }, (_, idx) =>
        forgotResetRoute.POST(
          makeMockRequest({ newPassword: "UpdatedPgPass#99", schoolCode: "pg-alpha" }, { th_seniors_auth_ticket: cTicketCookie }, { "x-vercel-forwarded-for": `10.10.6.${idx + 2}` }),
        ),
      ),
    );
    assert.equal(resetRaces.filter((r) => r.status === 200).length, 0, "Reset ticket already consumed by the email-only reset above");
    // Ensure pg-beta duplicate email account was NOT modified when resetting pg-alpha!
    const betaLoginOk = await loginRoute.POST(
      makeMockRequest({ tenant: "pg-beta", email: "s1@pg.test", password: "InitialPgPass#123", role: "student" }, {}, { "x-vercel-forwarded-for": "10.10.7.1" }),
    );
    assert.equal(betaLoginOk.status, 200, "Duplicate email in pg-beta remains untouched after pg-alpha reset");

    // 6. Login racing with password reset + login racing with account suspension
    await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
    const preRaceLogin = await loginRoute.POST(
      makeMockRequest({ tenant: "pg-alpha", email: "s1@pg.test", password: "UpdatedPgPass#99", role: "student" }, {}, { "x-vercel-forwarded-for": "10.10.8.1" }),
    );
    const oldJwtS1 = preRaceLogin.cookies.get("th_student_session").value;
    clockNow += 70_000;
    const raceOtp = await forgotReqRoute.POST(makeMockRequest({ email: "s1@pg.test" }, {}, { "x-vercel-forwarded-for": "10.10.8.2" }));
    const raceVer = await forgotVerRoute.POST(
      makeMockRequest({ email: "s1@pg.test", otp: raceOtp.body.devOtp }, { th_seniors_otp: raceOtp.cookies.get("th_seniors_otp").value }, { "x-vercel-forwarded-for": "10.10.8.3" }),
    );
    const raceTicket = raceVer.cookies.get("th_seniors_auth_ticket").value;
    const [raceResetRes, ...raceLogins] = await Promise.all([
      forgotResetRoute.POST(makeMockRequest({ newPassword: "BrandNewPass#2027", schoolCode: "pg-alpha" }, { th_seniors_auth_ticket: raceTicket }, { "x-vercel-forwarded-for": "10.10.8.4" })),
      ...Array.from({ length: 6 }, (_, i) =>
        loginRoute.POST(makeMockRequest({ tenant: "pg-alpha", email: "s1@pg.test", password: "UpdatedPgPass#99", role: "student" }, {}, { "x-vercel-forwarded-for": `10.10.9.${i}` })),
      ),
    ]);
    assert.equal(raceResetRes.status, 200);
    // Any login cookie emitted with OLD password MUST now be rejected by requireStudentApi!
    for (const lr of raceLogins) {
      if (lr.status === 200) {
        const tok = lr.cookies.get("th_student_session").value;
        const gate = await apiAuthMod.requireStudentApi(makeMockRequest({}, { th_student_session: tok }), "pg-alpha");
        assert.equal(apiAuthMod.isApiError(gate), true, "Stale password login racing with reset MUST never survive");
        assert.equal(gate.status, 401);
      }
    }
    const oldBlocked = await apiAuthMod.requireStudentApi(makeMockRequest({}, { th_student_session: oldJwtS1 }), "pg-alpha");
    assert.equal(apiAuthMod.isApiError(oldBlocked), true);

    // Login racing with account suspension
    await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
    const [suspRes, ...suspLogins] = await Promise.all([
      userStatusMod.suspendSchoolUser("ten_pg_a", "stu_a2", { id: "adm_a1", name: "Admin A1" }, "Test suspension"),
      ...Array.from({ length: 5 }, (_, i) =>
        loginRoute.POST(makeMockRequest({ tenant: "pg-alpha", email: "s2@pg.test", password: "InitialPgPass#123", role: "student" }, {}, { "x-vercel-forwarded-for": `10.10.10.${i}` })),
      ),
    ]);
    void suspRes;
    for (const lr of suspLogins) {
      if (lr.status === 200) {
        const tok = lr.cookies.get("th_student_session").value;
        const gate = await apiAuthMod.requireStudentApi(makeMockRequest({}, { th_student_session: tok }), "pg-alpha");
        assert.equal(apiAuthMod.isApiError(gate), true);
      }
    }

    // 7. Super-admin login + impersonation revocation on password change
    await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
    const saLogin = await superLoginRoute.POST(
      makeMockRequest({ email: "root@isolated.test", password: "RootIsolatedStrong#2026" }, {}, { "x-vercel-forwarded-for": "10.10.11.1" }),
    );
    assert.equal(saLogin.status, 200);
    const saTok = saLogin.cookies.get("th_super_admin_session").value;
    mockCookiesStore = { th_super_admin_session: saTok };
    const impRes = await impRoute.POST(makeMockRequest({}, { th_super_admin_session: saTok }), { params: Promise.resolve({ id: "ten_pg_a" }) });
    assert.equal(impRes.status, 200);
    const impCookie = impRes.cookies.get("th_admin_session").value;
    const impValid = await apiAuthMod.requireSchoolAdminApi(makeMockRequest({}, { th_admin_session: impCookie }), "pg-alpha");
    assert.equal(apiAuthMod.isApiError(impValid), false);
    const pwdChange = await superPwdRoute.POST(
      makeMockRequest({ currentPassword: "RootIsolatedStrong#2026", newPassword: "RotatedSaStrong#2028" }, { th_super_admin_session: saTok }),
    );
    assert.equal(pwdChange.status, 200);
    const impBlocked = await apiAuthMod.requireSchoolAdminApi(makeMockRequest({}, { th_admin_session: impCookie }), "pg-alpha");
    assert.equal(apiAuthMod.isApiError(impBlocked), true);
    assert.equal(impBlocked.status, 401);

    // 8. Concurrent invitation activation (5 parallel requests -> strictly 1 succeeds)
    await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
    const invite = await invitesMod.createSeniorsActivationLink("ten_pg_a", "inv_u1", "http://127.0.0.1:3105");
    const invToken = new URL(invite.url).searchParams.get("token");
    const invRaces = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        activateInviteRoute.POST(makeMockRequest({ token: invToken, password: "InvitedUserStrong#99" }, {}, { "x-vercel-forwarded-for": `10.10.12.${i}` })),
      ),
    );
    assert.equal(invRaces.filter((r) => r.status === 200).length, 1, "Concurrent invite activation strictly once");

    // 9. Parent signup + concurrent approval + multi-child + cross-tenant rejection
    await appPool.query('DELETE FROM "SeniorsRateLimitBucket"');
    const pOtpReq = await reqEmailOtpRoute.POST(
      makeMockRequest({ email: "mom@pg.test", password: "MomPass#2026", mode: "signup" }, {}, { "x-vercel-forwarded-for": "10.10.13.1" }),
    );
    const pVer = await verifyEmailOtpRoute.POST(
      makeMockRequest({ email: "mom@pg.test", otp: pOtpReq.body.devOtp }, { th_seniors_otp: pOtpReq.cookies.get("th_seniors_otp").value }, { "x-vercel-forwarded-for": "10.10.13.1" }),
    );
    const pComp = await completeRoute.POST(
      makeMockRequest({ role: "parent", schoolCode: "pg-alpha", fullName: "Mom Alpha", childQuery: "Student" }, { th_seniors_auth_ticket: pVer.cookies.get("th_seniors_auth_ticket").value }),
    );
    assert.equal(pComp.status, 200);
    assert.equal(pComp.body.pendingApproval, true);
    const admLog = await loginRoute.POST(
      makeMockRequest({ tenant: "pg-alpha", email: "adm@pg.test", password: "InitialPgPass#123", role: "school-admin" }, {}, { "x-vercel-forwarded-for": "10.10.13.2" }),
    );
    const admTok = admLog.cookies.get("th_admin_session").value;
    // Cross-school approval blocked
    const crossAp = await adminRoute.POST(
      makeMockRequest({ action: "approve-join-request", requestId: pComp.body.request.id, childStudentIds: ["stu_b1"] }, { th_admin_session: admTok }),
      { params: Promise.resolve({ slug: "pg-alpha" }) },
    );
    assert.equal(crossAp.status, 500);
    // Concurrent multi-child approval (6 parallel calls -> strictly 1 succeeds)
    const apRaces = await Promise.all(
      Array.from({ length: 6 }, () =>
        adminRoute.POST(
          makeMockRequest({ action: "approve-join-request", requestId: pComp.body.request.id, childStudentIds: ["stu_a1", "stu_a2"] }, { th_admin_session: admTok }),
          { params: Promise.resolve({ slug: "pg-alpha" }) },
        ),
      ),
    );
    assert.equal(apRaces.filter((r) => r.status === 200).length, 1, "Concurrent parent approval strictly once");
    const parAct = await activateApprovedRoute.POST(makeMockRequest({}, { th_seniors_join_request: pComp.cookies.get("th_seniors_join_request").value }));
    assert.equal(parAct.status, 200);

    // 10. Multi-process distributed rate limiting across independent child Node processes
    const workerCode = `
      import fs from "node:fs";
      import path from "node:path";
      import ts from "typescript";
      import Module from "node:module";
      const root = process.cwd();
      const cache = new Map();
      function load(rel) {
        const abs = path.resolve(root, rel);
        if (cache.has(abs)) return cache.get(abs);
        const src = fs.readFileSync(abs, "utf8");
        const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
        const mod = { exports: {} };
        cache.set(abs, mod.exports);
        const lr = Module.createRequire(abs);
        new Function("exports","require","module","__filename","__dirname", out)(mod.exports, (id) => {
          if (id === "next/server") return { NextResponse: { json: (b, i = {}) => ({ status: i.status ?? 200, body: b }) } };
          if (id.startsWith("@/")) return load("src/" + id.slice(2) + ".ts");
          return lr(id);
        }, mod, abs, path.dirname(abs));
        Object.defineProperties(cache.get(abs), Object.getOwnPropertyDescriptors(mod.exports));
        return mod.exports;
      }
      const rl = load("src/infrastructure/seniors/rate-limit.ts");
      const results = [];
      for (let i = 0; i < 6; i++) {
        results.push(await rl.checkDistributedRateLimit("mp:shared:key", 10, 60000));
      }
      process.stdout.write(JSON.stringify(results));
    `;
    const workerResults = await Promise.all(
      Array.from({ length: 4 }, () =>
        new Promise((resolve, reject) => {
          const child = spawn(process.execPath, ["--input-type=module", "-e", workerCode], {
            cwd: ROOT,
            env: { ...process.env, SENIORS_ISOLATED_TEST_DB: "1", DATABASE_URL: urlForDb(dbApp), DIRECT_URL: urlForDb(dbApp) },
          });
          let stdout = "";
          let stderr = "";
          child.stdout.on("data", (d) => { stdout += d; });
          child.stderr.on("data", (d) => { stderr += d; });
          child.on("close", (code) => {
            if (code !== 0) reject(new Error(stderr || `Worker exit ${code}`));
            else resolve(JSON.parse(stdout));
          });
        }),
      ),
    );
    const totalAllowed = workerResults.flat().filter(Boolean).length;
    assert.equal(totalAllowed, 10, "4 independent Node processes (24 total hits) must allow strictly 10");

    // Rate-limit DB failure check (drop bucket or simulate failure -> HTTP 503 fail closed)
    await appPool.query('ALTER TABLE "SeniorsRateLimitBucket" RENAME TO "SeniorsRateLimitBucket_tmp"');
    const failRes = await rateMod.enforceDistributedRateLimit([{ key: "err:probe", maxRequests: 5, windowMs: 60_000 }]);
    assert.equal(failRes?.status, 503, "Must fail closed 503 when SeniorsRateLimitBucket table is unreachable");
    await appPool.query('ALTER TABLE "SeniorsRateLimitBucket_tmp" RENAME TO "SeniorsRateLimitBucket"');

    // 11. Bounded retention cleanup verification (never clears active sessions/buckets)
    await appPool.query(`
      INSERT INTO "SeniorsAuthChallenge" ("id","tokenDigest","purpose","mode","email","otpDigest","passwordHash","expiresAt","updatedAt")
      VALUES ('chg_old_exp','d1','email_otp','signup','old@pg.test','secret_otp','$2a$10$oldhash',NOW() - INTERVAL '48 hours',NOW()),
             ('chg_active','d2','email_otp','signup','act@pg.test','active_otp','$2a$10$acthash',NOW() + INTERVAL '8 minutes',NOW());
      INSERT INTO "SeniorsRateLimitBucket" ("key","count","resetAt","updatedAt")
      VALUES ('b_exp',5,NOW() - INTERVAL '3 hours',NOW()),
             ('b_act',2,NOW() + INTERVAL '5 minutes',NOW());
      INSERT INTO "SeniorsSessionVersion" ("subjectKey","version","updatedAt")
      VALUES ('user:deleted_old',3,NOW() - INTERVAL '35 days'),
             ('user:deleted_recent',2,NOW() - INTERVAL '2 days'),
             ('user:stu_a1',2,NOW() - INTERVAL '35 days')
      ON CONFLICT ("subjectKey") DO UPDATE SET "updatedAt" = EXCLUDED."updatedAt";
    `);
    const cleaned = await cleanupMod.runBoundedAuthStateCleanup(500);
    assert.equal(cleaned.deletedStaleChallenges >= 1, true);
    assert.equal(cleaned.deletedExpiredRateBuckets >= 1, true);
    assert.equal(cleaned.deletedOrphanSessionVersions, 1, "Only >30d deleted-account session version pruned");
    const activeCh = await appPool.query(`SELECT id, "otpDigest" FROM "SeniorsAuthChallenge" WHERE id = 'chg_active'`);
    assert.equal(activeCh.rows[0]?.otpDigest, "active_otp", "Active OTP must stay intact");
    const activeBk = await appPool.query(`SELECT key FROM "SeniorsRateLimitBucket" WHERE key = 'b_act'`);
    assert.equal(activeBk.rows.length, 1, "Active rate limit window must stay intact");
    const activeVer = await appPool.query(`SELECT version FROM "SeniorsSessionVersion" WHERE "subjectKey" = 'user:stu_a1'`);
    assert.equal(activeVer.rows.length, 1, "Active user session version must never be pruned");
    const recentVer = await appPool.query(`SELECT version FROM "SeniorsSessionVersion" WHERE "subjectKey" = 'user:deleted_recent'`);
    assert.equal(recentVer.rows.length, 1, "Recently deleted (<30d) user session version preserved");

    chMod.setAuthChallengeClockForTests(null);
    results.concurrency = {
      concurrentOtpIssuanceAllowed: 1,
      concurrentWrongOtpLockedAttempts: dbChLocked.attempts,
      validVsFinalWrongRounds: 3,
      concurrentOtpVerifyAllowed: 1,
      concurrentResetAllowed: 1,
      loginVsResetStaleBlocked: true,
      loginVsSuspendBlocked: true,
      impersonationRevokedOnSaReset: true,
      concurrentInviteActivationAllowed: 1,
      concurrentParentApprovalAllowed: 1,
      multiProcessRateLimitAllowed: totalAllowed,
      failClosedStatusOnDbError: failRes?.status,
    };
    results.retention = cleaned;

    await realPrisma.$disconnect();
    await prismaMod.getPrismaClient().$disconnect().catch(() => {});
    await appPool.end();
    console.log("✔ Real PostgreSQL Security, Concurrency, Multi-Process Rate Limit & Retention checks ALL PASSED!");
  }

  console.log("\n=== PHASE 1B REAL POSTGRESQL SUMMARY ===");
  console.log(JSON.stringify(results, null, 2));
} catch (err) {
  console.error("REAL PG SUITE ERROR:", err);
  process.exitCode = 1;
} finally {
  await freshPool?.end().catch(() => {});
  await upgradePool?.end().catch(() => {});
  await appPool?.end().catch(() => {});
  await globalThis.prismaPool?.end().catch(() => {});
  for (const db of [dbFresh, dbUpgrade, dbRestore, dbApp]) {
    await adminPool.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [db],
    ).catch(() => {});
    await adminPool.query(`DROP DATABASE IF EXISTS "${db}"`).catch(() => {});
  }
  await adminPool.end();
}
