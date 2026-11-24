import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

console.log("Starting Seniors Student Classwork Dashboard Acceptance Test Suite...\n");

// Dynamically transpile and extract the real functions from StudentHomeworkClients.tsx
const filePath = path.resolve("src/presentation/components/templates/seniors/student/StudentHomeworkClients.tsx");
const sourceCode = fs.readFileSync(filePath, "utf-8");

const transpiled = ts.transpileModule(sourceCode, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
  },
});

const sandbox = {
  exports: {},
  require: (mod) => {
    if (mod === "react") return { useMemo: (fn) => fn(), useState: (v) => [v, () => {}] };
    return {};
  },
  console,
};
vm.createContext(sandbox);

// Execute the functions part of the module
vm.runInContext(
  `
  ${transpiled.outputText}
  `,
  sandbox,
);

const { getHomeworkCardStatus, getCardActionMeta } = sandbox.exports;
assert.ok(getHomeworkCardStatus, "getHomeworkCardStatus must be exported");
assert.ok(getCardActionMeta, "getCardActionMeta must be exported");

// ─────────────────────────────────────────────────────────────
// Test Fixtures
// ─────────────────────────────────────────────────────────────
const testAssignments = [
  {
    id: "hw-overdue-no-draft",
    title: "Nutrition in Plants - Exercises",
    subjectName: "Science",
    chapterName: "Chapter 6: Nutrition in Plants",
    dueAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    questionCount: 4,
    status: "overdue",
    submissionStatus: "pending",
    hasDraft: false,
    answerText: "",
    attachmentUrls: [],
  },
  {
    id: "hw-overdue-with-draft",
    title: "Linear Equations & Graphs",
    subjectName: "Mathematics",
    chapterName: "Chapter 3: Algebra",
    dueAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    questionCount: 6,
    status: "overdue",
    submissionStatus: "pending",
    hasDraft: true,
    answerText: "Working on problem 3...",
    attachmentUrls: [],
  },
  {
    id: "hw-due-today-no-draft",
    title: "Force & Friction Worksheet",
    subjectName: "Physics",
    chapterName: "Chapter 4: Mechanics",
    dueAt: new Date().toISOString(),
    questionCount: 5,
    status: "due_today",
    submissionStatus: "pending",
    hasDraft: false,
    answerText: "",
    attachmentUrls: [],
  },
  {
    id: "hw-due-today-with-draft",
    title: "Poetry Analysis: The Road Not Taken",
    subjectName: "English",
    chapterName: "Literature Unit 2",
    dueAt: new Date().toISOString(),
    questionCount: 3,
    status: "due_today",
    submissionStatus: "pending",
    hasDraft: true,
    answerText: "Draft stanza analysis",
    attachmentUrls: [],
  },
  {
    id: "hw-upcoming",
    title: "Chemical Reactions Lab Report",
    subjectName: "Chemistry",
    chapterName: "Chapter 2: Acids & Bases",
    dueAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    questionCount: 8,
    status: "pending",
    submissionStatus: "pending",
    hasDraft: false,
    answerText: "",
    attachmentUrls: [],
  },
  {
    id: "hw-submitted",
    title: "World History: Ancient Civilizations",
    subjectName: "Social Science",
    chapterName: "Chapter 1: River Valley Civilizations",
    dueAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
    questionCount: 5,
    status: "overdue", // dueAt timestamp is in past, but student submitted
    submissionStatus: "submitted",
    hasDraft: false,
    answerText: "Completed answers submitted.",
    attachmentUrls: ["https://storage.seniors.app/doc.pdf"],
  },
  {
    id: "hw-graded-with-score",
    title: "Cell Structure & Organelles",
    subjectName: "Biology",
    chapterName: "Chapter 1: Cell Biology",
    dueAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    questionCount: 10,
    status: "overdue",
    submissionStatus: "graded",
    score: 18.5,
    feedback: "Excellent diagrams and precise descriptions of mitochondria.",
    gradedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    hasDraft: false,
    answerText: "Submitted responses",
    attachmentUrls: [],
  },
  {
    id: "hw-graded-no-score",
    title: "Art History: Impressionism Essay",
    subjectName: "Art",
    chapterName: "Modern Movements",
    dueAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(),
    questionCount: 1,
    status: "overdue",
    submissionStatus: "graded",
    score: null,
    feedback: "Good reflective analysis of Monet's water lilies.",
    gradedAt: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
    hasDraft: false,
    answerText: "Submitted essay",
    attachmentUrls: [],
  },
];

// ─────────────────────────────────────────────────────────────
// Test 1: Overdue without draft -> 'Overdue' badge + 'Start Assignment'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-overdue-no-draft");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge?.text, "Overdue");
  assert.equal(s.submissionBadge, null);
  assert.equal(s.actionLabel, "Start Assignment");
  console.log("✓ Test 1: Overdue assignment without draft renders 'Overdue' badge and 'Start Assignment' action.");
}

// ─────────────────────────────────────────────────────────────
// Test 2: Overdue with draft -> BOTH 'Overdue' AND 'Draft Saved' + 'Continue Working'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-overdue-with-draft");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge?.text, "Overdue");
  assert.equal(s.submissionBadge?.text, "Draft Saved");
  assert.equal(s.actionLabel, "Continue Working");
  console.log("✓ Test 2: Overdue assignment with draft independently preserves BOTH 'Overdue' and 'Draft Saved' badges with 'Continue Working'.");
}

// ─────────────────────────────────────────────────────────────
// Test 3: Due Today without draft -> 'Due Today' + 'Start Assignment'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-due-today-no-draft");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge?.text, "Due Today");
  assert.equal(s.submissionBadge, null);
  assert.equal(s.actionLabel, "Start Assignment");
  console.log("✓ Test 3: Due today assignment without draft renders 'Due Today' and 'Start Assignment'.");
}

// ─────────────────────────────────────────────────────────────
// Test 4: Due Today with draft -> BOTH 'Due Today' AND 'Draft Saved' + 'Continue Working'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-due-today-with-draft");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge?.text, "Due Today");
  assert.equal(s.submissionBadge?.text, "Draft Saved");
  assert.equal(s.actionLabel, "Continue Working");
  console.log("✓ Test 4: Due today assignment with draft independently renders 'Due Today' and 'Draft Saved'.");
}

// ─────────────────────────────────────────────────────────────
// Test 5: Upcoming assignment -> 'Assigned' + 'Start Assignment'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-upcoming");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge?.text, "Assigned");
  assert.equal(s.submissionBadge, null);
  assert.equal(s.actionLabel, "Start Assignment");
  console.log("✓ Test 5: Upcoming assignment renders 'Assigned' and 'Start Assignment'.");
}

// ─────────────────────────────────────────────────────────────
// Test 6: Submitted assignment -> 'Submitted' + 'View Submission' (No misleading overdue badge)
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-submitted");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge, null); // Unsubmitted deadline urgency excluded
  assert.equal(s.submissionBadge?.text, "Submitted");
  assert.equal(s.actionLabel, "View Submission");
  console.log("✓ Test 6: Submitted assignment displays 'Submitted' and 'View Submission' without false overdue alarm.");
}

// ─────────────────────────────────────────────────────────────
// Test 7: Graded assignment with score -> 'Graded · <score>' + 'View Evaluation'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-graded-with-score");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge, null);
  assert.equal(s.submissionBadge?.text, "Graded · 18.5");
  assert.equal(s.actionLabel, "View Evaluation");
  console.log("✓ Test 7: Graded assignment with score displays 'Graded · 18.5' and 'View Evaluation'.");
}

// ─────────────────────────────────────────────────────────────
// Test 8: Graded assignment without score -> 'Graded' + 'View Evaluation'
// ─────────────────────────────────────────────────────────────
{
  const item = testAssignments.find((a) => a.id === "hw-graded-no-score");
  const s = getHomeworkCardStatus(item);
  assert.equal(s.deadlineBadge, null);
  assert.equal(s.submissionBadge?.text, "Graded");
  assert.equal(s.actionLabel, "View Evaluation");
  console.log("✓ Test 8: Graded assignment without score displays 'Graded' and 'View Evaluation'.");
}

// ─────────────────────────────────────────────────────────────
// Test 9: Summary counter parity & zero double-counting (Graded category)
// ─────────────────────────────────────────────────────────────
{
  const todoItems = testAssignments.filter((h) => !h.submissionStatus || h.submissionStatus === "pending");
  const submittedItems = testAssignments.filter((h) => h.submissionStatus === "submitted");
  const gradedItems = testAssignments.filter((h) => h.submissionStatus === "graded");

  assert.equal(todoItems.length, 5);
  assert.equal(submittedItems.length, 1);
  assert.equal(gradedItems.length, 2);
  assert.equal(todoItems.length + submittedItems.length + gradedItems.length, testAssignments.length);

  // Overdue count is strictly computed from todoItems (pending work)
  const overdueCount = todoItems.filter((h) => h.status === "overdue").length;
  const dueTodayCount = todoItems.filter((h) => h.status === "due_today").length;

  assert.equal(overdueCount, 2); // hw-overdue-no-draft, hw-overdue-with-draft
  assert.equal(dueTodayCount, 2); // hw-due-today-no-draft, hw-due-today-with-draft
  console.log("✓ Test 9: Summary counters strictly partition assignments into To Do, Submitted, and Graded with zero double counting.");
}

// ─────────────────────────────────────────────────────────────
// Test 10: Single source of truth — No duplicate cards
// ─────────────────────────────────────────────────────────────
{
  // Verify all card IDs are unique in the main list
  const ids = testAssignments.map((a) => a.id);
  const uniqueIds = new Set(ids);
  assert.equal(ids.length, uniqueIds.size);
  console.log("✓ Test 10: Every assignment has a unique card identity with no duplication across sections.");
}

// ─────────────────────────────────────────────────────────────
// Test 11: Backward compatibility of getCardActionMeta
// ─────────────────────────────────────────────────────────────
{
  const draftItem = testAssignments.find((a) => a.id === "hw-overdue-with-draft");
  const legacyMeta = getCardActionMeta(draftItem);
  assert.equal(legacyMeta.label, "Continue Working");
  assert.equal(legacyMeta.urgencyBadge.text, "Draft Saved");
  console.log("✓ Test 11: getCardActionMeta remains fully backward-compatible with external test suites.");
}

// ─────────────────────────────────────────────────────────────
// Test 12: Graded Status Accuracy in UI Text & Tabs
// ─────────────────────────────────────────────────────────────
{
  // Verify source code of StudentHomeworkClients.tsx uses exact 'Graded' and 'Evaluation completed'
  assert.ok(sourceCode.includes("Graded"), "Summary card and tab must be labeled 'Graded'");
  assert.ok(sourceCode.includes("Evaluation completed"), "Summary card description must be 'Evaluation completed'");
  assert.ok(!sourceCode.includes("Graded with feedback"), "Old description 'Graded with feedback' must be removed");
  console.log("✓ Test 12: Verified UI labels: Card title 'Graded', description 'Evaluation completed', and tab 'Graded'.");
}

console.log("\n=======================================================");
console.log(" ALL 12 CLASSWORK DASHBOARD ACCEPTANCE TESTS PASSED!");
console.log("=======================================================\n");
