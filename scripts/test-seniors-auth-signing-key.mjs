import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as jose from "jose";
import ts from "typescript";

function load(name, env, dependencies = {}) {
  const url = new URL(`../src/infrastructure/auth/${name}.ts`, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    TextEncoder,
    process: { env },
    require: (id) => {
      assert.ok(Object.hasOwn(dependencies, id), `Unexpected import: ${id}`);
      return dependencies[id];
    },
  });
  return exports;
}

const environment = { NODE_ENV: "production" };
const constants = load("auth-constants", environment);
const configurationError = /AUTH_SECRET must be configured/;
const dependencies = {
  jose,
  "next/headers": {},
  "@/infrastructure/auth/auth-constants": constants,
  "@/infrastructure/auth/response-cookies": {
    setCookieOnResponse: (response, _name, value) => { response.token = value; },
  },
};
dependencies["@/infrastructure/auth/edge-jwt"] = load("edge-jwt", environment, dependencies);
dependencies["@/infrastructure/auth/seniors-session-versions"] = { getUserSessionVersion: async () => 1, getSuperAdminSessionVersion: async () => 1 };
dependencies["@/shared/lib/seniors-viewer"] = {};
const user = { userId: "user", tenant: "test-school", role: "student", email: "student@example.test", fullName: "Student Example" };
const admin = { userId: "platform-admin", role: "super-admin", email: "admin@example.test", fullName: "Admin Example" };
const { createAdminSessionToken, verifyAdminToken } = load("session", environment, dependencies);
const { setSuperAdminSessionCookie, verifySuperAdminToken } = load("super-admin-session", environment, dependencies);

assert.throws(constants.getAuthSigningKey, configurationError);
await assert.rejects(createAdminSessionToken(user), configurationError);
await assert.rejects(setSuperAdminSessionCookie({}, admin), configurationError);

const local = { NODE_ENV: "development" };
const { getAuthSigningKey: localKey } = load("auth-constants", local);
const developmentSecret = new TextDecoder().decode(localKey());
assert.ok(developmentSecret, "local development retains its fallback");
for (const invalid of [developmentSecret, " ".repeat(50), "short-placeholder"]) {
  environment.AUTH_SECRET = invalid;
  assert.throws(constants.getAuthSigningKey, configurationError);
}

environment.AUTH_SECRET = randomBytes(32).toString("hex");
const token = await createAdminSessionToken(user);
assert.equal((await verifyAdminToken(token))?.userId, user.userId);
const response = {};
await setSuperAdminSessionCookie(response, admin);
assert.equal((await verifySuperAdminToken(response.token))?.userId, admin.userId);

dependencies["@/shared/lib/seniors-platform-urls"] = { SENIORS_SCHOOL_COOKIE: "test-school-cookie" };
const join = load("seniors-auth-session", environment, dependencies);
const joinResponse = {};
const joinIdentity = { purpose: "seniors-join-request", requestId: "fake-request", tenant: "test-school", role: "student" };
await join.setSeniorsJoinRequestSessionCookie(joinResponse, {
  ...joinIdentity, email: "not-needed@example.test", fullName: "Not Needed",
});
const joinClaims = jose.decodeJwt(joinResponse.token);
assert.deepEqual(Object.keys(joinClaims).sort(),
  ["purpose", "requestId", "tenant", "role", "iat", "exp"].sort(),
  "Pending join cookie only exposes claims needed for lookup");
const joinResult = await join.getSeniorsJoinRequestSessionFromRequest({
  cookies: { get: () => ({ value: joinResponse.token }) },
});
assert.equal(joinResult?.requestId, joinIdentity.requestId);

delete environment.AUTH_SECRET;
assert.equal(await verifyAdminToken(token), null);
assert.equal(await verifySuperAdminToken(response.token), null);
console.log("Auth signing key and session checks passed.");
