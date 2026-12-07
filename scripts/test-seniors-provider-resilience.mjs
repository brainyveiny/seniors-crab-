import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const responses = [];
let calls = 0;
const env = { NODE_ENV: "production", SENIORS_ENABLE_LIVE_AI: "true", GEMINI_API_KEY: "synthetic", RESEND_API_KEY: "synthetic" };
function load(file) {
  const code = ts.transpileModule(readFileSync(file,"utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, process: { env }, AbortSignal,
    setTimeout: (callback) => callback(), console,
    fetch: async (_url, options) => {
      calls++;
      assert.ok(options.signal instanceof AbortSignal);
      return responses.shift();
    },
  });
  return exports;
}
const root = "src/infrastructure/";
const { completeSeniorsChat } = load(root + "ai/seniors-llm.ts");
responses.push(new Response("<html>missing model</html>", { status: 404 }),
  new Response("<html>gateway error</html>", { status: 502 }),
  Response.json({ candidates: [{ content: { parts: [{ text: "Synthetic answer" }] } }] }));
const answer = await completeSeniorsChat([{ role: "user", content: "Synthetic question" }]);
assert.equal(answer, "Synthetic answer");
assert.equal(calls, 3, "switch models for 404 and retry non-JSON gateway errors");
const { sendPlatformEmail } = load(root + "notifications/email-service.ts");
responses.push(new Response("<html>gateway timeout</html>", { status: 504 }));
const mail = { to: "fixture@example.test", subject: "Fixture", html: "<p>Fixture</p>", templateKey: "fixture" };
const failed = await sendPlatformEmail(mail);
assert.equal(failed.status, "failed");
assert.match(failed.errorMessage, /HTTP 504/);
responses.push(Response.json({ id: "fake-provider-id" }));
assert.equal((await sendPlatformEmail(mail)).status, "sent");
const embeddings = load(root + "ai/seniors-embeddings.ts");
responses.push(new Response("<html>gateway timeout</html>", { status: 502 }));
await assert.rejects(embeddings.embedSeniorsTexts(embeddings.getSeniorsEmbeddingConfig(), ["Fixture"], "query"),
  /Gemini embedding request failed \(502\)/);
console.log("AI retry, mail failure and embeddings stayed controlled through non-JSON responses.");
