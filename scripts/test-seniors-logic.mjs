/** Unit tests for the real Seniors learning-priority and content-coverage modules. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function loadApplicationModule(name) {
  const url = new URL(`../src/application/seniors/${name}.ts`, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports });
  return exports;
}

const { resolveContinueLearning } = loadApplicationModule("continue-learning");
const { computeContentStatus } = loadApplicationModule("content-status");
const base = {
  homework: [], exams: [], topics: [],
  homeworkHref: (id) => `/homework/${id}`,
  topicHref: (slug) => `/learn/${slug}`,
  examPrepHref: "/exam-prep",
};
const homework = { id: "worksheet", status: "overdue", title: "Worksheet", dueAt: "2026-12-01", questionCount: 2 };
const exam = { daysLeft: 3, title: "Exam", examAt: "2026-12-09" };
const topic = { slug: "fractions", title: "Fractions", progressPercent: 40 };

assert.equal(resolveContinueLearning({ ...base, homework: [homework], exams: [exam], topics: [topic] }).href, "/homework/worksheet");
assert.equal(resolveContinueLearning({ ...base, exams: [exam], topics: [topic] }).type, "exam-revision");
assert.equal(resolveContinueLearning({ ...base, topics: [topic] }).type, "resume-topic");
assert.equal(resolveContinueLearning({ ...base, topics: [{ ...topic, progressPercent: 0 }] }).href, "/learn/fractions");
assert.equal(resolveContinueLearning({ ...base, topics: [{ ...topic, progressPercent: 100 }] }).href, "/learn");

const content = ["notes", "practice_question", "model_answer"].map((contentType) => ({ contentType, count: 1 }));
assert.equal(computeContentStatus([], false), "missing");
assert.equal(computeContentStatus([], true), "in_progress");
assert.equal(computeContentStatus(content, false), "in_progress");
assert.equal(computeContentStatus(content, true), "complete");

console.log("All Seniors logic tests passed against application modules.");
