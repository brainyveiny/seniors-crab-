import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(path, deps = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const mod = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (id) => { assert.ok(Object.hasOwn(deps, id), id); return deps[id]; }, mod, mod.exports,
  );
  return mod.exports;
}

const { retrySerializable } = load("src/infrastructure/database/retry-serializable.ts");
let calls = 0;
assert.equal(await retrySerializable(async () => {
  if (++calls === 1) throw Object.assign(new Error("rolled back"), { code: "P2034" });
  return "saved";
}), "saved");
assert.equal(calls, 2);
calls = 0;
await assert.rejects(() => retrySerializable(async () => {
  calls++; throw Object.assign(new Error("rolled back"), { code: "P2034" });
}), /rolled back/);
assert.equal(calls, 3, "retry budget bounded");
calls = 0;
await assert.rejects(() => retrySerializable(async () => {
  calls++; throw new Error("response lost, commit status unknown");
}), /response lost/);
assert.equal(calls, 1, "never retry ambiguous commits");
console.log("PASS: only rolled-back transactions are retried, bounded at three attempts");

let connected = true;
let queries = 0;
const readiness = load("src/app/api/ready/route.ts", {
  "@/infrastructure/database/prisma": {
    getPrismaClient: () => ({
      $transaction: async (run, options) => {
        assert.deepEqual(options, { maxWait: 2200, timeout: 1000 });
        return run({ $queryRaw: async (strings) => {
          queries++;
          assert.equal(strings[0], "SELECT 1");
          if (!connected) throw new Error("private database credentials");
        } });
      },
    }),
  },
});
let response = await readiness.GET();
assert.equal(response.status, 200);
assert.equal(response.headers.get("cache-control"), "no-store");
assert.deepEqual(await response.json(), { status: "ready" });
connected = false;
response = await readiness.GET();
assert.equal(response.status, 503);
assert.deepEqual(await response.json(), { status: "unavailable" });
assert.equal(queries, 2);
console.log("PASS: readiness distinguishes reachable/unreachable database without private details");

const path = "src/presentation/components/templates/seniors/student/StudentHomeworkClients.tsx";
const source = ts.createSourceFile(path, readFileSync(new URL("../" + path, import.meta.url), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "StudentHomeworkDetailClient");
const handler = component.body.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "uploadFile");
const compiled = ts.transpileModule(handler.getText(source) + "\nresult = uploadFile;", { compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } }).outputText;
function fixture(fail) {
  const original = { id: "old", name: "old.pdf", url: "/existing.pdf", status: "ready" };
  const state = { files: [original], uploading: 0, error: "" };
  const sandbox = {
    result: null, isConfirmingSubmit: false, setIsConfirmingSubmit() {},
    ctx: { tenant: "synthetic" },
    setUploadedFiles: (update) => { state.files = update(state.files); },
    setUploadingCount: (update) => { state.uploading = update(state.uploading); },
    setError: (value) => { state.error = value; },
    uploadSeniorsAttachment: async () => {
      assert.equal(state.files[0], original, "original remains until upload succeeds");
      if (fail) throw new Error("Connection interrupted");
      return "/replacement.pdf";
    },
  };
  vm.runInNewContext(compiled, sandbox);
  return { state, original, upload: sandbox.result };
}
const failed = fixture(true);
await failed.upload({ name: "replacement.pdf", size: 123 }, "old");
assert.equal(failed.state.files[0], failed.original);
assert.match(failed.state.error, /previous attachment kept/);
assert.equal(failed.state.uploading, 0);
const succeeded = fixture(false);
await succeeded.upload({ name: "replacement.pdf", size: 123 }, "old");
assert.equal(succeeded.state.files.length, 1);
assert.equal(succeeded.state.files[0].url, "/replacement.pdf");
assert.equal(succeeded.state.files[0].status, "ready");
assert.equal(succeeded.state.uploading, 0);
console.log("PASS: interrupted replacement leaves existing attachment intact; success swaps it");
