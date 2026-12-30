import assert from "node:assert/strict";
import { createHash, randomBytes, webcrypto } from "node:crypto";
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
    crypto: webcrypto,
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
    setCookieOnResponse: (response, name, value, options) => {
      (response.cookies ??= {})[name] = {value, options};
      if (name !== "seniors_control_viewer") response.token = value;
    },
  },
};
dependencies["@/infrastructure/auth/edge-jwt"] = load("edge-jwt", environment, dependencies);
dependencies["@/infrastructure/auth/seniors-session-versions"] = { getUserSessionVersion: async () => 1, getSuperAdminSessionVersion: async () => 1 };
dependencies["@/shared/lib/seniors-viewer"] = { SENIORS_CONTROL_VIEWER_COOKIE: "seniors_control_viewer" };
let databaseConfigured = true;
let failRevocationRead = false;
const revokedDigests = new Set();
const revocation = load("student-session-revocation", environment, {
  "node:crypto": { createHash },
  jose,
  "./auth-constants": constants,
  "./edge-jwt": dependencies["@/infrastructure/auth/edge-jwt"],
  "@/infrastructure/database/prisma": {
    isDatabaseConfigured: () => databaseConfigured,
    getPrismaClient: () => ({
      seniorsRevokedStudentSession: {
        findUnique: async ({ where }) => {
          if (failRevocationRead) throw new Error("Synthetic database unavailable");
          return revokedDigests.has(where.tokenDigest) ? { tokenDigest: where.tokenDigest } : null;
        },
        upsert: async ({ where }) => revokedDigests.add(where.tokenDigest),
        deleteMany: async () => ({ count: 0 }),
      },
      $transaction: async (operations) => Promise.all(operations),
    }),
  },
});
dependencies["@/infrastructure/auth/student-session-revocation"] = revocation;
const user = { userId: "user", tenant: "test-school", role: "student", email: "student@example.test", fullName: "Student Example" };
const admin = { userId: "platform-admin", role: "super-admin", email: "admin@example.test", fullName: "Admin Example" };
const { createAdminSessionToken, verifyAdminToken, getStudentSessionFromRequest } = load("session", environment, dependencies);
const { setSuperAdminSessionCookie, clearSuperAdminSessionCookie, verifySuperAdminToken } = load("super-admin-session", environment, dependencies);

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
const secondToken = await createAdminSessionToken(user);
assert.notEqual(jose.decodeJwt(token).jti, jose.decodeJwt(secondToken).jti,
  "Two student sessions must have distinct identifiers even when issued together");
assert.match(jose.decodeJwt(token).jti, /^[0-9a-f-]{36}$/i);
const studentRequest = (value) => ({
  cookies: { get(name) { assert.equal(name, constants.AUTH_STUDENT_COOKIE); return { value }; } },
});
assert.equal((await getStudentSessionFromRequest(studentRequest(token)))?.userId, user.userId);
await revocation.revokeStudentToken(token);
assert.equal(revokedDigests.size, 1);
assert.equal(await getStudentSessionFromRequest(studentRequest(token)), null, "Revoked student token must not be admitted");
assert.equal((await getStudentSessionFromRequest(studentRequest(secondToken)))?.userId, user.userId,
  "Revoking one browser session does not revoke a different session");
databaseConfigured = false;
assert.equal(await getStudentSessionFromRequest(studentRequest(secondToken)), null, "Missing database fails closed");
databaseConfigured = true;
failRevocationRead = true;
assert.equal(await getStudentSessionFromRequest(studentRequest(secondToken)), null, "Revocation lookup outage fails closed");
failRevocationRead = false;
const response = {};
await setSuperAdminSessionCookie(response, admin);
assert.equal((await verifySuperAdminToken(response.token))?.userId, admin.userId);
const controlMarker = response.cookies.seniors_control_viewer;
assert.match(controlMarker?.value ?? "", /^[0-9a-f-]{36}$/i, "Control login must create an opaque viewer marker");
assert.equal(controlMarker.options.httpOnly, false);
assert.equal(controlMarker.options.secure, true);
assert.equal(controlMarker.options.maxAge, 24 * 60 * 60);
const changedControl = {};
await setSuperAdminSessionCookie(changedControl, admin);
assert.notEqual(changedControl.cookies.seniors_control_viewer.value, controlMarker.value);
clearSuperAdminSessionCookie(changedControl);
assert.equal(changedControl.cookies.seniors_control_viewer.value, "");
assert.equal(changedControl.cookies.seniors_control_viewer.options.expires.getTime(), 0);
console.log("PASS: Control viewer marker is opaque, rotated, and cleared on logout");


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
