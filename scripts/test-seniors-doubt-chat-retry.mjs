/** Test the real chat send handler with local network and state doubles. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const file = new URL("../src/presentation/components/templates/seniors/student/StudentAiDoubtChat.tsx", import.meta.url);
const content = readFileSync(file, "utf8");
const source = ts.createSourceFile("StudentAiDoubtChat.tsx", content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = source.statements.find(
  (node) => ts.isFunctionDeclaration(node) && node.name?.text === "StudentAiDoubtChat",
);
const send = component?.body?.statements.find(
  (node) => ts.isFunctionDeclaration(node) && node.name?.text === "send",
);
assert.ok(send);
assert.match(content, /onClick=\{\(\) => void send\(message\.content, message\.id\)\}/);
const compiled = ts.transpileModule(`${send.getText(source)}\nresult = send;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function fixture(responses) {
  let messages = [];
  const posted = [];
  const sandbox = {
    input: "Why does the Moon change shape?",
    loading: false,
    tenant: "test-school",
    topicId: "topic",
    topicSlug: "moon",
    threadId: "test-thread",
    result: null,
    textareaRef: { current: null },
    fetch: async (_url, request) => {
      posted.push(JSON.parse(request.body));
      const reply = responses.shift();
      if (typeof reply === "function") return reply();
      return reply;
    },
    setInput(value) { sandbox.input = value; },
    setLoading(value) { sandbox.loading = value; },
    setMessages(update) { messages = update(messages); },
    setError() {},
    setConfigured() {},
    setThreadId() {},
    onThreadChange() {},
    pingSeniorsGamification() {},
  };
  vm.runInNewContext(compiled, sandbox);
  return { sandbox, send: sandbox.result, posted, get messages() { return messages; } };
}

const answer = { ok: true, status: 200, json: async () => ({ answer: "Its lit half is seen from different angles." }) };
for (const failure of [
  { ok: false, status: 429, json: async () => ({ retryable: true }) },
  { ok: false, status: 503, json: async () => ({ error: "Service busy" }) },
  () => { throw new TypeError("Network unavailable"); },
]) {
  const chat = fixture([failure, answer]);
  const pending = chat.send();
  chat.sandbox.input = "My newer, unsent question";
  await pending;
  assert.equal(chat.messages.length, 1);
  const failed = chat.messages[0];
  assert.equal(failed.content, "Why does the Moon change shape?");
  assert.equal(failed.deliveryFailed, true);
  assert.equal(chat.sandbox.input, "My newer, unsent question");
  await chat.send(failed.content, failed.id);
  assert.equal(chat.sandbox.input, "My newer, unsent question");
  assert.equal(chat.messages.length, 2, "retry replaces the failed bubble rather than duplicating it");
  assert.equal(chat.messages[0].content, failed.content);
  assert.equal(chat.messages[1].role, "assistant");
  assert.equal(chat.posted[0].question, chat.posted[1].question);
  assert.equal(chat.posted[1].threadId, "test-thread");
}

const secondFailure = { ok: false, status: 503, json: async () => ({ retryable: true }) };
const chat = fixture([secondFailure, secondFailure]);
await chat.send();
const failed = chat.messages[0];
await chat.send(failed.content, failed.id);
assert.equal(chat.messages.length, 1);
assert.equal(chat.messages[0].deliveryFailed, true, "another failure still allows retry");
assert.equal(chat.messages[0].id, failed.id);
console.log("Doubt chat retry regression tests passed.");
