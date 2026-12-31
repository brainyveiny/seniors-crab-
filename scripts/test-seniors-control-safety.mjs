import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";

class Response {
  constructor(data, options = {}) { this.data = data; this.status = options.status ?? 200; }
  static json(data, opts) { return new Response(data, opts); }
}
const actor = { userId: "operator-fixture", role: "super-admin", email: "operator@example.test", fullName: "Synthetic operator" };
const fixtureSchools = [
  { id: "school-a", slug: "school-a", status: "active", activeTemplateId: "seniors-platform", seniorsSchoolSettings: {} },
  { id: "school-b", slug: "school-b", status: "active", activeTemplateId: "seniors-platform", seniorsSchoolSettings: {} },
  { id: "school-c", slug: "school-c", status: "suspended", activeTemplateId: "seniors-platform", seniorsSchoolSettings: {} },
  { id: "not-seniors", slug: "not-seniors", status: "active", activeTemplateId: "another-platform", seniorsSchoolSettings: null },
];
let announcements = [], receipts = [], deletionCalls = 0, fallbackCalls = 0, failAudit = false, failAnnouncements = false;
let auth = actor;
let stepUpError = null, stepUpCalls = [], statusCalls = [];
const reset = () => { announcements = []; receipts = []; deletionCalls = 0; fallbackCalls = 0; failAudit = false; failAnnouncements = false; auth = actor; stepUpError = null; stepUpCalls = []; statusCalls = []; };
function matchesSchool(row, where) {
  return (!where.id?.in || where.id.in.includes(row.id))
    && (!where.activeTemplateId || where.activeTemplateId === row.activeTemplateId)
    && (!where.status || where.status === row.status)
    && (!where.seniorsSchoolSettings || row.seniorsSchoolSettings !== null);
}
function store(a, r) {
  return {
    tenant: { findMany: async ({ where }) => fixtureSchools.filter(s => matchesSchool(s, where)) },
    seniorsAnnouncement: { createMany: async ({ data }) => {
      if (failAnnouncements) throw new Error("fixture insert failure");
      a.push(...data); return { count: data.length };
    } },
    platformAuditLog: {
      create: async ({ data }) => {
        if (failAudit) throw new Error("fixture audit failure");
        if (r.find(row => row.id === data.id)) throw Object.assign(new Error("unique"), { code: "P2002" });
        r.push(data); return data;
      },
      findUnique: async ({ where }) => r.find(row => row.id === where.id) ?? null,
    },
  };
}
function prisma() {
  return { ...store(announcements, receipts), $transaction: async fn => {
    const staged = [...announcements], logs = [...receipts];
    const result = await fn(store(staged, logs));
    announcements = staged; receipts = logs;
    return result;
  } };
}
const deps = {
  "node:crypto": { createHash },
  "next/server": { NextResponse: Response },
  "next/cache": { revalidateTag() {} },
  "@/application/tenant/tenant-server": {},
  "@/infrastructure/auth/password": {},
  "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards() {} },
  "@/infrastructure/seniors/seniors-mutations": {},
  "@/shared/lib/seniors-brand": {},
  "@/infrastructure/database/prisma": { getPrismaClient: prisma },
  "@/infrastructure/auth/super-admin-guard": { requireSuperAdminApi: async () => auth },
  "@/infrastructure/auth/super-admin-mfa-db": {
    requireSuperAdminStepUp: async (...args) => { stepUpCalls.push(args); return stepUpError; },
  },
  "@/application/seniors/seniors-product-admin": {
    listSeniorsSchools: async () => { fallbackCalls++; return fixtureSchools.filter(s => s.activeTemplateId === "seniors-platform"); },
    listPlatformBroadcasts: async () => receipts,
    getSeniorsSchoolDetail: async () => null,
  },
  "@/infrastructure/seniors/platform-audit": { logPlatformAction: async () => {} },
};
function load(path) {
  const output = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", output)((id) => {
    assert.ok(Object.hasOwn(deps, id), id); return deps[id];
  }, module, module.exports);
  return module.exports;
}
deps["@/infrastructure/seniors/seniors-request"] = load("src/infrastructure/seniors/seniors-request.ts");
const mutations = load("src/infrastructure/seniors/seniors-platform-mutations.ts");
deps["@/infrastructure/seniors/seniors-platform-mutations"] = {
  ...mutations,
  setSchoolStatus: async (...args) => { statusCalls.push(args); return { slug: "school-a", platformName: "Fixture" }; },
  deleteSchool: async () => { deletionCalls++; return { slug: "school-a", platformName: "Fixture" }; },
};
const api = load("src/app/api/seniors/super-admin/announcements/route.ts");
const schoolApi = load("src/app/api/seniors/super-admin/schools/[id]/route.ts");
const post = (data) => api.POST({ json: async () => data });
const base = {
  title: "Maintenance",
  body: "Classroom update",
  schools: ["school-a"],
  audienceRoles: ["teacher"],
  requestId: "11111111-1111-4111-8111-111111111111",
};
const checks = [];
async function check(name, fn) {
  reset();
  try { await fn(); console.log("PASS", name); checks.push(true); }
  catch (error) { console.error("FAIL", name, error.message); checks.push(false); }
}
await check("No omitted or malformed recipients/audiences can broaden delivery", async () => {
  for (const change of [
    { schools: undefined }, { schools: {} }, { schools: "all" }, { schools: [] }, { schools: ["school-a", 42] },
    { audienceRoles: undefined }, { audienceRoles: ["teacher", "unknown"] }, { audienceRoles: [] },
    { requestId: undefined }, { requestId: "invalid" }, { body: 5 }, { title: " " },
  ]) {
    const res = await post({ ...base, ...change });
    assert.equal(res.status, 400);
    assert.equal(announcements.length, 0);
  }
  assert.equal(fallbackCalls, 0);
});
await check("Unknown, suspended and non-Seniors recipients reject the FULL send", async () => {
  for (const bad of ["unknown", "school-c", "not-seniors"]) {
    assert.equal((await post({ ...base, schools: ["school-a", bad] })).status, 400);
    assert.equal(announcements.length, 0);
  }
});
await check("Identical retry is idempotent and mismatched reuse rejected", async () => {
  const first = await post({ ...base, schools: ["school-b", "school-a", "school-b"] });
  assert.equal(first.status, 200);
  assert.equal(announcements.length, 2);
  assert.equal(receipts.length, 1);
  assert.ok(announcements.every(a => a.audienceType === "roles" && a.audienceRoles.join() === "teacher"));
  assert.equal((await post({ ...base, schools: ["school-a", "school-b"] })).status, 200);
  assert.equal(announcements.length, 2);
  assert.equal(receipts.length, 1);
  assert.equal((await post({ ...base, body: "different" })).status, 409);
  assert.equal(announcements.length, 2);
});
await check("Audit and announcement failures roll back the entire synthetic transaction", async () => {
  failAudit = true;
  assert.equal((await post(base)).status, 500);
  assert.equal(announcements.length, 0); assert.equal(receipts.length, 0);
  failAudit = false;
  failAnnouncements = true;
  assert.equal((await post(base)).status, 500);
  assert.equal(announcements.length, 0); assert.equal(receipts.length, 0);
  failAnnouncements = false;
  assert.equal((await post(base)).status, 200);
  assert.equal(announcements.length, 1); assert.equal(receipts.length, 1);
});
await check("No unauthorized broadcast or hard-delete, including correctly typed slug", async () => {
  auth = Response.json({ error: "unauthorized" }, { status: 401 });
  assert.equal((await post(base)).status, 401);
  assert.equal((await schoolApi.DELETE({ json: async () => ({ confirmCode: "school-a" }) }, { params: Promise.resolve({ id: "school-a" }) })).status, 401);
  auth = actor;
  assert.equal((await schoolApi.DELETE({ json: async () => ({ confirmCode: "school-a" }) }, { params: Promise.resolve({ id: "school-a" }) })).status, 409);
  assert.equal(deletionCalls, 0);
});
await check("School suspension requires authenticated step-up before mutation", async () => {
  const ctx = { params: Promise.resolve({ id: "school-a" }) };
  const request = { json: async () => ({ status: "suspended", mfaCode: "synthetic-code" }) };
  auth = Response.json({ error: "unauthorized" }, { status: 401 });
  assert.equal((await schoolApi.PATCH(request, ctx)).status, 401);
  assert.equal(stepUpCalls.length, 0);
  assert.equal(statusCalls.length, 0);
  auth = actor;
  stepUpError = Response.json({ error: "Step-up required" }, { status: 403 });
  assert.equal((await schoolApi.PATCH(request, ctx)).status, 403);
  assert.equal(statusCalls.length, 0);
  assert.deepEqual(stepUpCalls[0], [actor, "synthetic-code", { action: "school.suspend", tenantId: "school-a", allowRecovery: false }]);
  stepUpError = null;
  assert.equal((await schoolApi.PATCH(request, ctx)).status, 200);
  assert.equal(stepUpCalls.length, 2);
  assert.deepEqual(statusCalls, [["school-a", "suspended", ""]]);
});
await check("Pilot requests are discoverable through the control navigation", async () => {
  assert.match(readFileSync("src/presentation/components/templates/seniors/admin/SeniorsProductAdminShell.tsx", "utf8"), /href:\s*seniorsProductAdminPath\("pilot-requests"\)/);
});
console.log(checks.filter(Boolean).length + "/" + checks.length + " control safety checks passed");
if (checks.some(v => !v)) process.exitCode = 1;
