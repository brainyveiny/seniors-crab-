import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const source = fs.readFileSync(path.join("src", "presentation", "components",
  "templates", "seniors", "shared", "useTeacherPortalData.tsx"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const module = { exports: {} };
let reset;
let viewer = "teacher-a";
let writes = 0;
const purged = new Set();
for (const name of ["localStorage", "sessionStorage"]) {
  globalThis.window ??= {};
  globalThis.window[name] = {
    removeItem: (key) => purged.add(name + ":" + key),
    setItem: () => { writes += 1; },
    getItem: () => { throw new Error("Private cache should not hydrate from storage"); },
  };
}
const pending = [];
globalThis.fetch = (url, options) => {
  assert.equal(options.cache, "no-store");
  assert.match(url, /teacher\/page/);
  return new Promise((resolve) => pending.push(resolve));
};
const deps = {
  clearAllSeniorsClientCaches: () => reset(),
  ensureActiveViewerScope: () => viewer,
  registerSeniorsCacheReset: (callback) => { reset = callback; },
};
new Function("require", "module", "exports", compiled)(
  (id) => id.includes("seniors-client-cache-purge") ? deps : {},
  module, module.exports
);
const { prefetchTeacherViews } = module.exports;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const reply = (resolve) => resolve({ ok: true, status: 200,
  json: async () => ({ ok: true, data: { display: "fake fixture" } }) });

prefetchTeacherViews("fake-school", ["students"]);
assert.equal(pending.length, 1);
viewer = "teacher-b";
reset();
reply(pending[0]);
await tick();
viewer = "teacher-a";
prefetchTeacherViews("fake-school", ["students"]);
assert.equal(pending.length, 2, "older pending result must not refill cache");
reply(pending[1]);
await tick();
prefetchTeacherViews("fake-school", ["students"]);
assert.equal(pending.length, 2, "fresh in-memory cache should avoid a duplicate fetch");
assert.equal(writes, 0);
assert.equal(purged.size, 4, "remove both old storage keys from both stores");
console.log("Teacher portal cache: transient data, legacy purge and session change passed.");
