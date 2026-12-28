import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Exercise the actual client import handler, without rendering unrelated portal components.
const file = "src/presentation/components/templates/seniors/student/StudentTimetablePage.tsx";
const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
let handler;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === "copyFromSchool") handler = node.getText(source);
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(handler, "Actual school timetable import handler is present");
const compiled = ts.transpileModule(handler, { compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } }).outputText;
async function execute(personalPeriods, answer, resultOk = true) {
  const calls = [];
  const fixture = {
    data: { personalPeriods }, apiUrl: "/synthetic/timetable",
    window: { confirm: (message) => { calls.push(["confirm", message]); return answer; } },
    setSaving: (value) => calls.push(["saving", value]),
    setError: (value) => calls.push(["error", value]),
    setSource: (value) => calls.push(["source", value]),
    refreshFromServer: async () => calls.push(["refresh"]),
    fetch: async (url, init) => {
      calls.push(["fetch", url, init.method, JSON.parse(init.body).action]);
      return { ok: resultOk, json: async () => ({ ok: resultOk, error: "Synthetic failure" }) };
    }
  };
  vm.createContext(fixture);
  vm.runInContext(compiled, fixture);
  await fixture.copyFromSchool();
  return calls;
}
const cancelled = await execute([{ id: "existing" }], false);
assert.equal(cancelled.length, 1, "Cancel makes no network request, changes no state and keeps personal entries");
assert.equal(cancelled[0][0], "confirm");
assert.match(cancelled[0][1], /replace your existing personal entries/);
const empty = await execute([], false);
assert.equal(empty.some(c => c[0] === "confirm"), false, "Empty import must not ask unnecessarily");
assert.equal(empty.filter(c => c[0] === "fetch").length, 1);
assert.ok(empty.some(c => c[0] === "refresh"));
const confirmed = await execute([{ id: "existing" }], true);
assert.equal(confirmed[0][0], "confirm");
assert.deepEqual(confirmed.find(c => c[0] === "fetch"), ["fetch", "/synthetic/timetable", "POST", "copy-school"]);
assert.ok(confirmed.some(c => c[0] === "source" && c[1] === "personal"));
assert.ok(confirmed.some(c => c[0] === "refresh"));
const failed = await execute([{ id: "existing" }], true, false);
assert.ok(failed.some(c => c[0] === "error" && c[1] === "Synthetic failure"));
assert.equal(failed.some(c => c[0] === "refresh"), false);
assert.deepEqual(failed.at(-1), ["saving", false]);
console.log("PASS actual import handler: existing entries require explicit replacement confirmation; cancellation has no side effects; empty import direct; confirmed copies once; failure visible.");
