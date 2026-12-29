/** Regression checks for the real homework client handlers, using local response doubles. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const file = new URL("../src/presentation/components/templates/seniors/student/StudentHomeworkClients.tsx", import.meta.url);
const source = ts.createSourceFile(file.pathname, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = source.statements.find(
  (node) => ts.isFunctionDeclaration(node) && node.name?.text === "StudentHomeworkDetailClient",
);
assert.ok(component?.body, "student homework detail component exists");

const statements = component.body.statements;
const declarations = statements
  .filter(ts.isVariableStatement)
  .flatMap((node) => [...node.declarationList.declarations])
  ;
const draftDeclaration = declarations.find((node) => node.name.getText(source) === "persistDraft");
const confirmDeclaration = declarations.find((node) => node.name.getText(source) === "confirmServerSubmission");
assert.ok(draftDeclaration && confirmDeclaration, "draft save and reconciliation handlers exist");

const handlers = ["turnIn", "handleAnswerChange"].map((name) => {
  const declaration = statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(declaration, `${name} handler exists`);
  return declaration.getText(source);
});
const compiled = ts.transpileModule(
  `const ${confirmDeclaration.getText(source)};\nconst ${draftDeclaration.getText(source)};\n${handlers.join("\n")}\nresult = { persistDraft, turnIn, handleAnswerChange };`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
).outputText;

const serverRecord = {
  submissionStatus: "submitted", answerText: "Authoritative submitted answer",
  submissionAttachmentUrls: ["/api/synthetic-attachment"], score: null, feedback: "",
};
function fixture(status, body, readFails = false) {
  const seen = { status: "pending", requests: [], draftError: "", error: "", gamification: 0 };
  let timerId = 0;
  const timers = new Map();
  const sandbox = {
    result: null,
    useCallback: (callback) => callback,
    isPending: true,
    isConfirmingSubmit: false,
    uploadingCount: 0,
    readyAttachmentUrls: [],
    answerText: "Initial answer",
    ctx: { tenant: "test-school" },
    homework: { id: "assignment" },
    answerTextRef: { current: "Initial answer" },
    lastSavedTextRef: { current: "Initial answer" },
    lastSavedAtRef: { current: null },
    readyAttachmentUrlsRef: { current: [] },
    debounceTimerRef: { current: null },
    saveSeqRef: { current: 0 },
    setAnswerText: (value) => { seen.answer = value; },
    setConfirmedSubmission: (value) => { seen.status = value.submissionStatus; seen.final = value; },
    setDraftStatus: (value) => { seen.draftStatus = typeof value === "function" ? value(seen.draftStatus) : value; },
    setDraftError: (value) => { seen.draftError = value; },
    setError: (value) => { seen.error = value; },
    setConflictDraft() {}, setSaving() {}, setIsConfirmingSubmit() {},
    setLastSavedAt() {}, setScore() {}, setFeedback() {},
    setTimeout(callback) { timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    pingSeniorsGamification() { seen.gamification++; },
    fetch: async (_url, options) => {
      if (!options.method) {
        seen.reads = (seen.reads ?? 0) + 1;
        assert.equal(options.cache, "no-store");
        return { ok: !readFails, status: readFails ? 503 : 200, json: async () => ({ assignment: serverRecord }) };
      }
      seen.requests.push(JSON.parse(options.body));
      return { ok: status >= 200 && status < 300, status, json: async () => body };
    },
  };
  vm.runInNewContext(compiled, sandbox);
  return {
    ...sandbox.result, seen,
    change: (value) => sandbox.result.handleAnswerChange({ target: { value } }),
    flushTimers() { for (const [id, callback] of timers) { timers.delete(id); callback(); } },
  };
}

for (const action of ["persistDraft", "turnIn"]) {
  const invoke = (client) => action === "persistDraft"
    ? client.persistDraft("Initial answer", []) : client.turnIn();
  const denied = fixture(403, { error: "School access is paused." });
  await invoke(denied);
  assert.equal(denied.seen.status, "pending", `${action}: denial does not mark homework submitted`);
  assert.equal(action === "persistDraft" ? denied.seen.draftError : denied.seen.error, "School access is paused.");
  assert.equal(denied.seen.gamification, 0);

  const existing = fixture(403, { code: "ALREADY_SUBMITTED", error: "Already submitted" });
  await invoke(existing);
  assert.equal(existing.seen.status, "submitted", `${action}: explicit server state is honored`);
  assert.equal(existing.seen.gamification, 0);
  assert.equal(existing.seen.final.answerText, serverRecord.answerText);
  assert.equal(existing.seen.final.submissionAttachmentUrls[0], serverRecord.submissionAttachmentUrls[0]);
  assert.equal(existing.seen.reads, 1);
  const failedRead = fixture(403, { code: "ALREADY_SUBMITTED" }, true);
  await invoke(failedRead);
  assert.equal(failedRead.seen.status, "pending", "unconfirmed read cannot show stale text as submitted");
  assert.match(action === "persistDraft" ? failedRead.seen.draftError : failedRead.seen.error, /Could not confirm/);
}

const success = fixture(200, { submission: { status: "submitted", answerText: "Stored answer",
  attachmentUrls: [], score: null, feedback: "" } });
await success.turnIn();
assert.equal(success.seen.status, "submitted");
assert.equal(success.seen.gamification, 1);
assert.equal(success.seen.final.answerText, "Stored answer");
assert.equal(success.seen.reads, undefined, "successful POST requires no extra read");

const undo = fixture(200, {});
undo.change("Temporary edit");
undo.change("Initial answer");
undo.flushTimers();
assert.equal(undo.seen.requests.length, 0, "undo before debounce expiry cancels obsolete save");

const latest = fixture(200, {});
latest.change("Old edit");
latest.change("Latest edit");
latest.flushTimers();
assert.equal(latest.seen.requests.length, 1);
assert.equal(latest.seen.requests[0].answerText, "Latest edit");
console.log("Homework client response and debounce regression tests passed.");
