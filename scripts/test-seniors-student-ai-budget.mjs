import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, context = {}, dependencies = {}) {
  const out = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(out, {
    exports, process, console, AbortSignal, setTimeout, Date,
    require: (key) => {
      assert.ok(Object.hasOwn(dependencies, key), key);
      return dependencies[key];
    },
    ...context,
  });
  return exports;
}

// Entirely synthetic provider responses; never call the network or use a real key.
const env = { NODE_ENV: "production", SENIORS_ENABLE_LIVE_AI: "true", GEMINI_API_KEY: "synthetic" };
let calls = [], timeouts = [], responses = [], now = 100;
class FakeDate extends Date { static now() { return now; } }
const llm = load("src/infrastructure/ai/seniors-llm.ts", {
  process: { env }, Date: FakeDate,
  AbortSignal: { timeout(ms) { timeouts.push(ms); return AbortSignal.timeout(ms); } },
  setTimeout(callback, delay) { now += delay; callback(); },
  fetch: async (_url, options) => {
    calls.push(JSON.parse(options.body));
    assert.ok(options.signal instanceof AbortSignal);
    const response = responses.shift();
    assert.ok(response, "Unexpected third or later provider request");
    now += response.elapsed || 0;
    if (response.error) throw response.error;
    return response.result;
  },
});
const message = [{ role: "user", content: "Synthetic evidence IDs" }];
const options = { evidenceOnly: true };
const reset = () => { calls = []; timeouts = []; responses = []; now = 100; };
const response = (status, elapsed = 0) => ({ result: Response.json({ error: { message: "Synthetic upstream failure" } }, { status }), elapsed });
const success = (text = '["1"]') => ({ result: Response.json({ candidates: [{ content: { parts: [{ text }] } }] }) });

responses.push(success());
assert.equal(await llm.completeSeniorsChat(message, options), '["1"]');
assert.equal(calls[0].generationConfig.maxOutputTokens, 64);
assert.equal(timeouts[0], 8000);

reset();
responses.push(response(429));
await assert.rejects(llm.completeSeniorsChat(message, options), (error) => error.statusCode === 429);
assert.equal(calls.length, 1, "Quota exhaustion must not trigger another provider/model call");

reset();
responses.push(response(503, 8000), response(503, 10));
await assert.rejects(llm.completeSeniorsChat(message, options), (error) => error.retryable);
assert.equal(calls.length, 2, "Bound attempts, even during an upstream outage");
assert.ok(timeouts[1] > 0 && timeouts[1] <= 4000, "The second attempt shares the original deadline");

reset();
responses.push(response(404), success());
assert.equal(await llm.completeSeniorsChat(message, options), '["1"]');
assert.equal(calls.length, 2, "One fallback model stays available");

reset();
responses.push(response(503, 11999));
await assert.rejects(llm.completeSeniorsChat(message, options));
assert.equal(calls.length, 1, "Do not sleep or retry beyond the total deadline");

reset();
responses.push(success("Legacy"));
assert.equal(await llm.completeSeniorsChat(message), "Legacy");
assert.equal(calls[0].generationConfig.maxOutputTokens, 1200, "Other role callers retain their existing output budget");

reset();
delete env.GEMINI_API_KEY;
env.OPENAI_API_KEY = "synthetic";
env.SENIORS_AI_PROVIDER = "openai";
responses.push({ result: Response.json({ choices: [{ message: { content: '["2"]' } }] }) });
assert.equal(await llm.completeSeniorsChat(message, options), '["2"]');
assert.equal(calls[0].max_tokens, 64);
assert.equal(timeouts[0], 8000);

env.SENIORS_ENABLE_LIVE_AI = "false";
assert.equal(llm.getSeniorsLlmConfig(), null);

// Exercise the actual student route with the admission store and model call mocked.
const admissions = [];
let mode = "provider", limitStatus = 0, modelCalls = 0;
let guardianConsent = true, guardianConsentUnavailable = false, guardianConsentChecks = 0;
env.SENIORS_ENABLE_LIVE_AI = "true";
const routeEnv = {
  SENIORS_ENABLE_STUDENT_LIVE_AI: "true",
  SENIORS_STUDENT_AI_DAILY_LIMIT: "7",
  SENIORS_STUDENT_AI_TENANT_DAILY_LIMIT: "100",
  SENIORS_STUDENT_AI_GLOBAL_DAILY_LIMIT: "1000",
};
const route = load("src/app/api/tenants/[slug]/seniors/ai/doubts/route.ts", {
  process: { env: routeEnv },
}, {
  "next/server": { NextResponse: Response },
  "@/infrastructure/seniors/seniors-api-auth": {
    requireStudentApi: async () => ({ tenantId: "fake-school", session: { userId: "fake-student" } }),
    isApiError: () => false,
  },
  "@/application/seniors/ai-doubt-solver": {
    listSeniorsAiThreads: async () => [],
    getSeniorsDoubtSafetyResponse: (q) => q === "support fixture" ? { answer: "Support resources" } : null,
    askSeniorsDoubt: async (input) => {
      if (mode === "local-fallback") return { answer: "No published notes" };
      await input.beforeProviderRequest();
      modelCalls++;
      return { answer: "Synthetic grounded answer" };
    },
    SeniorsDoubtSolverOfflineError: class extends Error {},
  },
  "@/infrastructure/ai/seniors-llm": llm,
  "@/infrastructure/seniors/guardian-consent": {
    requireGuardianConsent: async (tenantId, studentId, feature) => {
      assert.equal(tenantId, "fake-school");
      assert.equal(studentId, "fake-student");
      assert.equal(feature, "live_ai");
      guardianConsentChecks++;
      // Actual guardian-consent service returns false when its store is unavailable.
      return !guardianConsentUnavailable && guardianConsent;
    },
  },
  "@/infrastructure/seniors/rate-limit": {
    enforceDistributedRateLimit: async (checks) => {
      admissions.push(checks);
      return checks.length === 3 && limitStatus ? new Response(null, { status: limitStatus }) : null;
    },
  },
});
const ask = (question) => route.POST(new Request("http://localhost/mock", {
  method: "POST", body: JSON.stringify({ question }),
}), { params: Promise.resolve({ slug: "fake-school" }) });
const readList = () => route.GET({ nextUrl: new URL("http://localhost/mock?list=1") }, { params: Promise.resolve({ slug: "fake-school" }) });
assert.equal((await (await readList()).json()).configured, true);
guardianConsent = false;
const noConsent = await ask("Consent missing fixture");
assert.equal(noConsent.status, 403);
assert.equal(noConsent.headers.get("cache-control"), "private, no-store");
assert.equal((await noConsent.json()).consentRequired, "live_ai");
guardianConsent = true;
guardianConsentUnavailable = true;
const unavailableConsent = await ask("Consent unavailable fixture");
assert.equal(unavailableConsent.status, 403);
assert.equal(unavailableConsent.headers.get("cache-control"), "private, no-store");
assert.equal((await unavailableConsent.json()).consentRequired, "live_ai");
assert.equal(guardianConsentChecks, 2);
assert.equal(admissions.length, 0);
assert.equal(modelCalls, 0);
assert.equal((await ask("support fixture")).status, 200);
assert.equal(guardianConsentChecks, 2);
assert.equal(admissions.length, 0);
guardianConsentUnavailable = false;
assert.equal((await ask("Grounded fixture")).status, 200);
assert.equal(modelCalls, 1);
assert.equal(admissions.length, 2);
const checks = admissions[1];
assert.equal(checks[0].key, "doubts:day:student:fake-school:fake-student");
assert.equal(checks[1].key, "doubts:day:tenant:fake-school");
assert.equal(checks[2].key, "doubts:day:global");
assert.equal(checks.map((item) => item.maxRequests).join(","), "7,100,1000");
assert.ok(checks.every((c) => c.windowMs === 86400000));
for (const status of [429, 503]) {
  limitStatus = status;
  const rejected = await ask("Another fixture");
  assert.equal(rejected.status, status);
  assert.equal(rejected.headers.get("cache-control"), "private, no-store");
  assert.equal((await rejected.json()).retryable, false);
}
assert.equal(modelCalls, 1, "Quota or quota store failure must fail closed before provider request");
mode = "local-fallback";
const count = admissions.length;
assert.equal((await ask("No notes fixture")).status, 200);
assert.equal(admissions.length, count + 1, "Local fallback checks hourly rate, not paid-turn budget");
assert.equal((await ask("support fixture")).status, 200);
assert.equal(admissions.length, count + 1, "Safety guidance bypasses the quota service");
delete routeEnv.SENIORS_ENABLE_STUDENT_LIVE_AI;
assert.equal(llm.isSeniorsLlmConfigured(), true, "Teacher/provider configuration remains enabled");
assert.equal((await (await readList()).json()).configured, false);
mode = "provider";
limitStatus = 0;
const beforeDenied = admissions.length;
const denied = await ask("Student provider gate fixture");
assert.equal(denied.status, 503);
assert.equal(denied.headers.get("cache-control"), "private, no-store");
assert.equal((await denied.json()).offline, true);
assert.equal(modelCalls, 1);
assert.equal(admissions.length, beforeDenied + 1, "Student provider gate must reject before model budget or provider calls");
mode = "local-fallback";
const local = await ask("No notes fixture");
assert.equal(local.status, 200);
assert.equal((await local.json()).configured, false);
assert.equal((await ask("support fixture")).status, 200);
console.log("Student AI: 64-token selector, <=2 attempts/12-second deadline, no quota retries, daily budget fail closed, non-provider guidance remains available.");
