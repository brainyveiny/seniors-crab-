import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const env = { NODE_ENV: "production", GEMINI_API_KEY: "synthetic-not-a-real-key" };
function load(name) {
  const file = new URL("../src/infrastructure/ai/" + name + ".ts", import.meta.url);
  const out = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  vm.runInNewContext(out, { exports, process: { env } });
  return exports;
}
const chat = load("seniors-llm").getSeniorsLlmConfig;
const embeddings = load("seniors-embeddings").getSeniorsEmbeddingConfig;
assert.equal(chat(), null);
assert.equal(embeddings(), null);
env.SENIORS_ENABLE_LIVE_AI = "true";
assert.equal(chat()?.provider, "gemini");
assert.equal(embeddings()?.provider, "gemini");
env.SENIORS_ISOLATED_TEST_DB = "1";
assert.equal(chat(), null);
assert.equal(embeddings(), null);
console.log("Hosted AI and embeddings require opt-in; isolated tests never use a provider.");
