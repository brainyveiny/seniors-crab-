import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";
function load(path, deps = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", code)(id => {
    assert.ok(Object.hasOwn(deps, id), id);
    return deps[id];
  }, mod, mod.exports);
  return mod.exports;
}
const clock = load("src/domain/seniors/student-home-calendar.ts");
const midnight = "2026-12-27T18:30:00.000Z";
assert.deepEqual(clock.homeCalendar(midnight), { day: Date.UTC(2026, 11, 28), weekday: 1, hour: 0, minute: 0 });
assert.equal(clock.homeDaysUntil("2026-12-28T18:29:00.000Z", midnight), 0);
assert.equal(clock.homeDaysUntil("2026-12-28T18:30:00.000Z", midnight), 1);
assert.equal(clock.homeDaysUntil("2026-12-27T18:29:00.000Z", midnight), -1);
assert.equal(clock.homeExamDate(midnight), "28 Dec 2026");
const source = readFileSync(new URL("../src/domain/seniors/student-home-calendar.ts", import.meta.url),"utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS });
const probe = compiled + '\nconsole.log(JSON.stringify([exports.homeCalendar("2026-12-27T18:30:00.000Z"),exports.homeExamDate("2026-12-27T18:30:00.000Z")]))';
const renderUtc = execFileSync(process.execPath, ["-e", probe], { env: { ...process.env, TZ: "UTC" }, encoding: "utf8" });
for (const timezone of ["Asia/Kolkata", "America/Los_Angeles"]) {
  assert.equal(execFileSync(process.execPath, ["-e", probe], { env: { ...process.env, TZ: timezone }, encoding: "utf8" }), renderUtc);
}

const tenant = { id: "school-a", slug: "school-a" };
let access = { ok: true, tenant };
let session = { tenant: "school-a", role: "student", userId: "student-a", fullName: "Fake Student", tv: 1 };
let configured = true;
let calls = 0;
const deps = {
  react: { cache: x => x },
  "next/navigation": { redirect: path => { throw new Error("REDIRECT " + path); } },
  "@/infrastructure/auth/session": { getStudentSessionFromCookies: async () => session },
  "@/infrastructure/database/prisma": { isDatabaseConfigured: () => configured },
  "@/shared/lib/seniors-platform-urls": { seniorsTenantLoginRedirect: tenant => "/" + tenant + "/login/student" },
  "@/infrastructure/seniors/seniors-repository": { loadStudentHomeEssentials: async () => { calls++; return { studentName: "Fake Student" }; } },
  "@/infrastructure/seniors/seniors-timetable": {},
  "@/domain/seniors/student-progress": {},
  "@/domain/seniors/topic-diagrams": {},
  "@/infrastructure/seniors/seniors-user-guard": { resolveRolePortalAccessCached: async () => access },
};
const server = load("src/application/seniors/student-server.ts", deps);
assert.equal((await server.loadStudentHomeEssentialsData("school-a")).data.studentName, "Fake Student");
assert.equal(calls, 1);
for (const reason of ["school_suspended", "account_removed", "tenant_not_found"]) {
  access = { ok: false, reason, tenant };
  await assert.rejects(server.loadStudentHomeEssentialsData("school-a"), /REDIRECT/);
  assert.equal(calls, 1, "Denied school/account must not load student data");
}
access = { ok: true, tenant };
session = { ...session, tenant: "school-b" };
await assert.rejects(server.loadStudentHomeEssentialsData("school-a"), /REDIRECT/);
session = { ...session, tenant: "school-a" };
configured = false;
await assert.rejects(server.loadStudentHomeEssentialsData("school-a"), /REDIRECT/);
assert.equal(calls, 1);

// Defer fetch responses and prove a stale student profile cannot cross an account change.
let viewer = "viewer-a";
let reset;
const pending = [];
const oldFetch = globalThis.fetch;
globalThis.fetch = () => new Promise(resolve => pending.push(resolve));
try {
  const profiles = load("src/presentation/components/templates/seniors/shared/seniors-profile-cache.ts", {
    "@/shared/lib/seniors-client-cache-purge": {
      ensureActiveViewerScope: () => viewer,
      registerSeniorsCacheReset: cb => { reset = cb; },
    },
  });
  const requestA = profiles.loadProfile("school-a", "student");
  viewer = "viewer-b"; reset();
  const requestB = profiles.loadProfile("school-a", "student");
  pending[0](Response.json({ profile: { fullName: "Student A" } }));
  await assert.rejects(requestA, /no longer current/);
  pending[1](Response.json({ profile: { fullName: "Student B" } }));
  assert.equal((await requestB).fullName, "Student B");
  assert.equal(profiles.getCachedProfile("school-a", "student").fullName, "Student B");
  const stale = profiles.loadProfile("school-a", "student", true);
  reset();
  const current = profiles.loadProfile("school-a", "student", true);
  pending[2](Response.json({ profile: { fullName: "Old profile" } }));
  await assert.rejects(stale, /no longer current/);
  pending[3](Response.json({ profile: { fullName: "Current profile" } }));
  assert.equal((await current).fullName, "Current profile");
} finally { globalThis.fetch = oldFetch; }
console.log("PASS: school clock across timezones, student SSR denial before data reads, stale-profile isolation");
