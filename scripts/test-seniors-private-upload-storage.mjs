import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const { outputText } = ts.transpileModule(readFileSync(new URL(
  "../src/infrastructure/storage/seniors-upload.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const mod = { exports: {} };
const calls = [];
const deps = {
  "@/infrastructure/storage/r2-config": { isR2Configured: () => true },
  "@/infrastructure/storage/r2-storage": {
    buildAcademyImageObjectKey: () => "public/fake",
    uploadToR2: async () => { calls.push("r2"); return { url: "https://assets.example.test/fake" }; },
  },
  "@/infrastructure/storage/firebase-storage": {
    isFirebaseStorageConfigured: () => true,
    uploadToFirebaseStorage: async () => { calls.push("firebase"); },
  },
  "@/infrastructure/storage/seniors-db-storage": {
    uploadSeniorsMediaToDb: async ({ privateOwnerId }) => {
      assert.equal(privateOwnerId, "fake-student");
      calls.push("db");
      return { url: "/api/tenants/fake-school/seniors/media/fake", id: "fake" };
    },
  },
};
new Function("require", "module", "exports", outputText)(
  (name) => { assert.ok(Object.hasOwn(deps, name), name); return deps[name]; }, mod, mod.exports,
);
const upload = mod.exports.storeSeniorsUpload;
const file = { tenantId: "fake-tenant", tenantSlug: "fake-school", fileName: "demo.png",
  contentType: "image/png", body: Buffer.from("fake") };
assert.equal((await upload({ ...file, privateOwnerId: "fake-student" })).storage, "db");
assert.deepEqual(calls, ["db"], "private files must not call either public provider");
assert.equal((await upload(file)).storage, "r2");
assert.deepEqual(calls, ["db", "r2"]);
console.log("Private uploads remain private with public providers configured.");
