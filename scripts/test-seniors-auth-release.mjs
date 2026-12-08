import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import ts from "typescript";

function load(path, deps = {}) {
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

const api = "src/app/api/auth/seniors/";
const auth = "@/infrastructure/auth/";
const db = "@/infrastructure/database/prisma";
const common = "@/infrastructure/seniors/";
const roles = ["student", "teacher", "parent", "school-admin"];
const events = [];
const deferred = [];
let exists = false;
const platform = { platformUser: { findMany: async () => exists ? [{
  id: "demo-user", email: "pupil@example.test", tenantId: "demo-school", userType: "student",
  passwordHash: "fake-password-hash", tenant: { slug: "demo-school" },
}] : [] } };
const store = {
  ChallengeCooldownError: class extends Error {},
  ChallengeStoreUnavailableError: class extends Error {},
  issueOtpChallenge: async () => ({ rawToken: randomBytes(24).toString("base64url") }),
};
const deps = {
  "node:crypto": { randomBytes },
  "next/server": { NextResponse: Response, after: (work) => deferred.push(work) },
  [auth + "auth-constants"]: { SENIORS_ROLES: roles },
  [auth + "phone"]: { generateOtp: () => "test-code" },
  [auth + "password"]: { verifyPassword: async (_password, hash) => hash === "fake-password-hash" },
  [auth + "seniors-auth-challenges"]: store,
  [auth + "seniors-auth-session"]: {
    setSeniorsOtpChallengeCookie: (res, token) => res.headers.set("set-cookie", "test-otp=" + token + "; HttpOnly"),
  },
  [db]: { getPrismaClient: () => platform, isDatabaseConfigured: () => true },
  "@/infrastructure/notifications/email-service": { sendPlatformEmail: async () => {
    events.push("attempted offline fixture email");
    return { status: "failed" };
  } },
  "@/infrastructure/notifications/msg91-otp-service": { isDevOtpExposed: () => false },
  [common + "rate-limit"]: { clientIpFromRequest: () => "test", enforceDistributedRateLimit: async () => null },
};
const request = (body) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });
const originalEnv = process.env.NODE_ENV;
process.env.NODE_ENV = "production";
const oldError = console.error;
console.error = () => {};
try {
  for (const [route, input] of [
    ["forgot-password/request-otp/route.ts", { email: "pupil@example.test" }],
    ["request-email-otp/route.ts", { email: "pupil@example.test", password: "FixturePass12", mode: "login" }],
  ]) {
    const endpoint = load(api + route, deps);
    exists = false;
    const noAccount = await endpoint.POST(request(input));
    exists = true;
    const match = await endpoint.POST(request(input));
    assert.equal(noAccount.status, 200);
    assert.equal(match.status, 200);
    assert.deepEqual(await noAccount.json(), await match.json());
    assert.match(noAccount.headers.get("set-cookie"), /^test-otp=[A-Za-z0-9_-]{32}; HttpOnly$/);
    assert.match(match.headers.get("set-cookie"), /^test-otp=[A-Za-z0-9_-]{32}; HttpOnly$/);
    assert.equal(match.headers.get("cache-control"), "no-store");
  }
  assert.equal(events.length, 0, "No mail provider should be awaited before the public response");
  assert.equal(deferred.length, 2, "Only legitimate fixtures schedule delivery");
  for (const work of deferred) await work();
  assert.equal(events.length, 2);
} finally {
  if (originalEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnv;
  console.error = oldError;
}
for (const route of ["verify-email-otp/route.ts", "forgot-password/verify-otp/route.ts"]) {
  let reason = "invalid";
  const endpoint = load(api + route, {
    ...deps,
    [auth + "seniors-auth-challenges"]: { ...store, verifyOtpAndIssueTicket: async () => ({ ok: false, reason }) },
    [auth + "seniors-auth-session"]: {
      getSeniorsOtpTokenFromRequest: () => "fixture-opaque-token",
      clearSeniorsOtpChallengeCookie: () => { throw new Error("failed verification mutated a cookie"); },
    },
  });
  const form = { email: "pupil@example.test", otp: "fixture-code" };
  const invalid = await endpoint.POST(request(form));
  reason = "locked";
  const locked = await endpoint.POST(request(form));
  assert.equal(invalid.status, 400);
  assert.equal(locked.status, invalid.status);
  assert.deepEqual(await locked.json(), await invalid.json());
}
console.log("OTP issue and verify response envelopes match; no email was sent.");
