import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import ts from "typescript";
const src = readFileSync(new URL("../src/infrastructure/seniors/create-seniors-school.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
const committed = [];
let failAdmin = true;
const store = {
  tenant: { findUnique: async () => committed.find((item) => item.step === "tenant") },
  $transaction: async (work) => {
    const staged = [];
    function create(step) {
      return async ({ data }) => {
        if (step === "platformUser" && failAdmin) throw new Error("Fixture admin write failed");
        const item = { ...data, id: "fake-" + step, step };
        staged.push(item);
        return item;
      };
    }
    const result = await work(Object.fromEntries(
      ["tenant", "seniorsSchoolSettings", "seniorsAcademicYear", "seniorsClass", "platformUser"]
        .map((step) => [step, { create: create(step) }])
    ));
    committed.push(...staged);
    return result;
  },
};
const deps = {
  "@/infrastructure/auth/password": { hashPassword: async () => "fake-hash" },
  "@/infrastructure/database/prisma": { getPrismaClient: () => store },
  "@/shared/lib/seniors-brand": { resolveSchoolBrandHex: () => "#123456" },
  "@/shared/lib/seniors-platform-urls": { isValidSchoolSlug: () => true },
};
new Function("require", "module", "exports", "crypto", compiled)(
  (name) => { assert.ok(Object.hasOwn(deps, name), name); return deps[name]; }, mod, mod.exports, webcrypto,
);
const create = mod.exports.createSeniorsSchool;
const fixture = { schoolName: "Fake school", adminName: "Fixture admin",
  adminEmail: "admin@example.test", adminPassword: "fixture-password" };
await assert.rejects(create(fixture), /Fixture admin write failed/);
assert.equal(committed.length, 0, "all dependent writes are staged in the same transaction");
failAdmin = false;
assert.equal((await create(fixture)).slug, "fake-school");
assert.equal(committed.length, 5);
await assert.rejects(create(fixture), (error) => error.statusCode === 409);
assert.equal(committed.length, 5);
console.log("School provisioning: rollback, corrected retry and duplicate check passed with fake records.");
