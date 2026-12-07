import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import ts from "typescript";

const users = [
  { id: "student-1", tenantId: "school-a", role: "student", passwordHash: "sample-hash" },
  { id: "admin-1", tenantId: "school-a", role: "school-admin", passwordHash: "sample-hash" },
];
let access = { suspended: false, version: 1, passwordHash: "sample-hash" };
let failLink = false;
const prisma = {
  async $transaction(work) {
    const next = { ...access };
    const tx = {
      $queryRaw: async (_query, id, tenantId) =>
        users.filter((u) => u.id === id && u.tenantId === tenantId && u.role !== "school-admin"),
      seniorsUserSuspension: {
        upsert: async () => { next.suspended = true; },
        deleteMany: async () => {
          const count = next.suspended ? 1 : 0;
          next.suspended = false;
          return { count };
        },
      },
      platformUser: { update: async ({ data }) => { next.passwordHash = data.passwordHash; } },
      next,
    };
    const result = await work(tx);
    access = next;
    return result;
  },
};
const stubs = {
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "@/infrastructure/seniors/seniors-optional-table": { withOptionalTable: (_f, _t, work) => work() },
  "@/infrastructure/seniors/seniors-invitations": {
    createSeniorsActivationLink: async (_tenant, _user, _origin, tx) => {
      if (failLink) throw new Error("signing failed");
      assert.equal(tx.next.passwordHash, null);
      return { version: tx.next.version };
    },
  },
  "@/infrastructure/auth/seniors-session-versions": {
    bumpUserSessionVersion: async (_id, tx) => { tx.next.version++; },
  },
};
const file = "src/infrastructure/seniors/seniors-user-status.ts";
const source = fs.readFileSync(file, "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const mod = new Module(file);
mod.require = (name) => {
  assert.ok(Object.hasOwn(stubs, name), name);
  return stubs[name];
};
mod._compile(code.outputText, file);
const { suspendSchoolUser, reactivateSchoolUser, resetSchoolUserCredentials } = mod.exports;
const actor = { id: "admin-1", name: "School admin" };
await suspendSchoolUser("school-a", "student-1", actor);
assert.deepEqual(access, { suspended: true, version: 2, passwordHash: "sample-hash" });
await reactivateSchoolUser("school-a", "student-1");
assert.deepEqual(access, { suspended: false, version: 3, passwordHash: "sample-hash" });
await reactivateSchoolUser("school-a", "student-1");
assert.equal(access.version, 3, "repeated reactivation is a no-op");
await assert.rejects(suspendSchoolUser("school-b", "student-1", actor), /not found/);
await assert.rejects(suspendSchoolUser("school-a", "admin-1", actor), /not found/);
failLink = true;
await assert.rejects(resetSchoolUserCredentials("school-a", "student-1", "https://school.example"), /signing failed/);
assert.deepEqual(access, { suspended: false, version: 3, passwordHash: "sample-hash" });
failLink = false;
assert.equal((await resetSchoolUserCredentials("school-a", "student-1", "https://school.example")).version, 4);
assert.deepEqual(access, { suspended: false, version: 4, passwordHash: null });
console.log("Account lifecycle: scoped target, revoke/reactivate, idempotency and rollback checks passed (mock transaction).");
