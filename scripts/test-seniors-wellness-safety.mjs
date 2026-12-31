import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
function load(file, deps = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (name) => { assert.ok(Object.hasOwn(deps, name), "Unexpected dependency: " + name); return deps[name]; },
    result, result.exports,
  );
  return result.exports;
}
const base = "src/app/api/tenants/[slug]/seniors/";
const request = load("src/infrastructure/seniors/seniors-request.ts");
const safety = load("src/shared/lib/wellbeing-safety.ts");
const common = { "next/server": { NextResponse: Response } };
const resources = load(base + "student/wellbeing/support/route.ts", {
  ...common, "@/shared/lib/wellbeing-safety": safety,
});
const post = (body) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });
const ctx = { params: Promise.resolve({ slug: "demo-school" }) };
const offline = resources.GET();
assert.equal(offline.status, 200);
assert.equal(offline.headers.get("cache-control"), "no-store");
assert.equal((await offline.json()).monitored, false);
const urgent = await (await resources.POST(post({ message: "I am worried I might hurt myself." }))).json();
assert.equal(urgent.crisisSupport, true);
assert.match(urgent.reply, /not monitored/);
assert.doesNotMatch(urgent.reply, /Kiran/i);
assert.equal((await (await resources.POST(post({ message: "I am nervous about an exam." }))).json()).mode, "resources");
assert.equal((await (await resources.POST(post({ message: "x".repeat(12000) }))).json()).mode, "resources");

const writes = [];
let consentGranted = false;
let consentUnavailable = false;
let consentChecks = 0;
const pulse = load(base + "student/wellbeing/route.ts", {
  ...common,
  "@/infrastructure/seniors/seniors-api-auth": {
    isApiError: () => false,
    requireStudentApi: async () => ({ session: { userId: "fake-student" }, tenantId: "fake-school" }),
  },
  "@/infrastructure/database/prisma": { getPrismaClient: () => ({ seniorsAnalyticsEvent: {
    create: async ({ data }) => { writes.push(data); return { id: "fake-checkin", createdAt: new Date() }; },
  } }) },
  "@/infrastructure/seniors/rate-limit": { enforceDistributedRateLimit: async () => null },
  "@/infrastructure/seniors/guardian-consent": {
    requireGuardianConsent: async (tenantId, studentId, feature) => {
      assert.equal(tenantId, "fake-school");
      assert.equal(studentId, "fake-student");
      assert.equal(feature, "wellbeing_sharing");
      consentChecks++;
      if (consentUnavailable) throw new Error("Synthetic consent dependency unavailable");
      return consentGranted;
    },
  },
  "@/infrastructure/seniors/seniors-request": request,
});
assert.equal((await pulse.POST(post({ mood: "stressed", note: "not stored" }), ctx)).status, 200);
assert.deepEqual(writes[0].metadata, { mood: "stressed", shareWithSchool: false });
assert.equal(consentChecks, 0, "Private check-ins do not need sharing consent");
const rejectedShare = await pulse.POST(post({ mood: "stressed", shareWithSchool: true }), ctx);
assert.equal(rejectedShare.status, 403);
assert.equal((await rejectedShare.json()).consentRequired, "wellbeing_sharing");
assert.equal(writes.length, 1, "No write when guardian consent is absent");
assert.equal(consentChecks, 1);
consentUnavailable = true;
assert.equal((await pulse.POST(post({ mood: "stressed", shareWithSchool: true }), ctx)).status, 503);
assert.equal(writes.length, 1, "No write when consent dependency fails");
consentUnavailable = false;
consentGranted = true;
assert.equal((await pulse.POST(post({ mood: "stressed", shareWithSchool: true }), ctx)).status, 200);
assert.deepEqual(writes[1].metadata, { mood: "stressed", shareWithSchool: true });
assert.equal(consentChecks, 3);
assert.equal(writes.length, 2);

let classes = [];
let pulseReads = 0;
let followups = 0;
const database = {
  platformUser: { findMany: async ({ where }) => {
    assert.equal(where.tenantId, "fake-school");
    assert.deepEqual(where.seniorsStudentProfile.classId, { in: ["assigned-class"] });
    return [{ id: "fake-student", fullName: "Test Student", seniorsStudentProfile: { class: { name: "Test Class" } } }];
  } },
  seniorsAnalyticsEvent: { findMany: async ({ where }) => {
    if (where.eventType === "wellbeing_followup") return [];
    pulseReads++;
    assert.equal(where.tenantId, "fake-school");
    assert.deepEqual(where.userId, { in: ["fake-student"] });
    assert.deepEqual(where.metadata, { path: ["shareWithSchool"], equals: true });
    return [{ id: "fake-checkin", userId: "fake-student", createdAt: new Date(), metadata: {
      mood: "stressed", shareWithSchool: true, note: "never return check-in notes",
    } }];
  } },
  $transaction: async (fn) => fn({
    platformUser: { findFirst: async ({ where }) => {
      assert.equal(where.id, "fake-student");
      assert.deepEqual(where.seniorsStudentProfile.classId, { in: ["assigned-class"] });
      return { id: "fake-student" };
    } },
    seniorsAnalyticsEvent: {
      findFirst: async ({ where }) => {
        if (where.eventType === "wellbeing_followup") return null;
        assert.deepEqual(where.AND, [
          { metadata: { path: ["shareWithSchool"], equals: true } },
          { metadata: { path: ["mood"], equals: "stressed" } },
        ]);
        return { userId: "fake-student" };
      },
      create: async ({ data }) => { assert.deepEqual(data.metadata, { eventId: "fake-checkin" }); followups++; },
    },
  }),
};
const triage = load(base + "wellbeing-triage/route.ts", {
  ...common,
  "@/infrastructure/seniors/seniors-api-auth": {
    isApiError: (value) => value instanceof Response,
    requireSchoolAdminApi: async () => new Response(null, { status: 401 }),
    requireTeacherApi: async () => ({ session: { userId: "fake-teacher" }, tenantId: "fake-school" }),
    getFreshTeacherAssignmentScope: async () => ({ classIds: classes }),
  },
  "@/infrastructure/database/prisma": { getPrismaClient: () => database },
  "@/infrastructure/seniors/seniors-request": request,
});
assert.deepEqual((await (await triage.GET(new Request("http://localhost/"), ctx)).json()).alerts, []);
assert.equal((await triage.POST(post({ eventId: "fake-checkin" }), ctx)).status, 404);
assert.equal(pulseReads, 0);
classes = ["assigned-class"];
const scoped = await triage.GET(new Request("http://localhost/"), ctx);
assert.equal(scoped.headers.get("cache-control"), "private, no-store");
const output = await scoped.text();
assert.match(output, /Test Student/);
assert.doesNotMatch(output, /never return check-in notes/);
assert.equal((await triage.POST(post({ eventId: "fake-checkin" }), ctx)).status, 200);
assert.equal(followups, 1);
console.log("Wellness offline resources, private check-ins, and opt-in class-scoped staff views passed.");
