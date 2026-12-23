import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

function load(relative, imports = {}) {
  const source = readFileSync(new URL(relative, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, require: (id) => id in imports ? imports[id] : require(id),
  });
  return exports;
}

const metric = load("../src/domain/seniors/student-progress.ts");
const subjects = [{ id: "math", name: "Mathematics", chapters: [{ topics: [
  { id: "fractions", slug: "fractions", title: "Fractions", progressPercent: 100 },
  { id: "shapes", slug: "shapes", title: "Shapes", progressPercent: 25, lastVisitedAt: "2026-12-06T00:00:00Z" },
  { id: "coins", slug: "coins", title: "Money", progressPercent: 0 },
  { id: "decimal", slug: "decimal", title: "Decimals", progressPercent: 0 },
] }] }];
const score = (id, quizId, topicId, score, maxScore, day) => ({
  id, quizId, topicId, quizTitle: topicId, score, maxScore, submittedAt: `2026-12-${day}T00:00:00Z`,
});
const grade = [{ id: "worksheet", title: "Fractions Worksheet", subject: "Mathematics",
  gradedAt: "2026-12-07T00:00:00Z", score: 0, hasFeedback: true }];
const report = metric.buildStudentProgress(subjects, [
  score("e", "q", "fractions", 4, 10, "04"),
  score("a", "q", "fractions", 7, 10, "07"),
  score("b", "y", "shapes", 3, 10, "06"),
  score("c", "z", "decimal", 0, 10, "06"),
  score("x", "other", "unknown", 10, 10, "08"),
  score("l", "blank", "coins", 0, 0, "05"),
  score("u", "in-progress", "coins", null, 10, "03"),
], grade);
assert.equal(report.quizAverage, 33);
assert.equal(report.quizzesScored, 3);
assert.equal(report.retakes[0].change, 30);
assert.equal(report.review[0].slug, "decimal");
assert.equal(report.review.some((x) => x.slug === "fractions" || x.slug === "coins"), false);
assert.equal(report.recentAttempts.length, 4);
assert.equal(report.returnedWork[0].score, 0);
assert.equal(report.coverage.complete, 1);
assert.equal(report.coverage.total, 4);
assert.equal(report.resume.slug, "shapes");
const empty = metric.buildStudentProgress([], [], []);
assert.equal(empty.quizAverage, null);
assert.equal(empty.retakes.length, 0);

const changedQuiz = metric.buildStudentProgress(subjects, [
  score("a", "q", "fractions", 7, 10, "08"),
  score("b", "q", "fractions", 8, 20, "07"),
  score("c", "q", "fractions", 4, 10, "06"),
], []);
assert.equal(changedQuiz.retakes.length, 0, "do not skip the previous attempt to find a matching total");

const icons = new Proxy({}, { get: () => () => null });
const { StudentProgressPage } = load("../src/presentation/components/templates/seniors/student/StudentProgressPage.tsx", {
  "next/link": ({ children, ...props }) => React.createElement("a", props, children),
  "lucide-react": icons,
  "@/domain/seniors/student-progress": metric,
  "./StudentPageChrome": { StudentPageHero: ({ title }) => React.createElement("h1", {}, title) },
  "../shared/outlined-card.module.css": { surface: "outline" },
});
const props = { ctx: { sitePath: (p) => "/demo/" + p }, subjects, report };
const html = renderToStaticMarkup(React.createElement(StudentProgressPage, props));
assert.match(html, /30 percentage points up/);
assert.match(html, /\/demo\/student\/learn\/decimal/);
assert.match(html, /\/demo\/student\/homework\/worksheet/);
assert.match(html, /Score: 0/);
assert.match(html, /This isn’t a grade/);
const emptyHtml = renderToStaticMarkup(React.createElement(StudentProgressPage, { ...props, subjects: [], report: empty }));
assert.match(emptyHtml, /No scores yet/);
assert.match(emptyHtml, /No comparable retakes yet/);
assert.doesNotMatch(emptyHtml, />0%<|\(0%\)/);
console.log("PASS: scored attempts, retakes, review priority, raw grades, and populated/empty Progress rendering.");
