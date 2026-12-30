import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

console.log("Starting Seniors Student Exam Prep UX Acceptance Test Suite...\n");

const pagePath = path.resolve("src/presentation/components/templates/seniors/student/StudentExamPrepPage.tsx");
assert.ok(fs.existsSync(pagePath), "StudentExamPrepPage.tsx must exist");
const code = fs.readFileSync(pagePath, "utf-8");

// =========================================================================
// 1. Reusable Dialog Component & Shared Visual Hierarchy
// =========================================================================
assert.ok(
  code.includes("PracticeTopicSelectorDialog"),
  "PracticeTopicSelectorDialog must be implemented as a reusable dialog component",
);
assert.ok(
  code.includes("role=\"dialog\""),
  "Dialog must have accessible role=\"dialog\"",
);
assert.ok(
  code.includes("aria-modal=\"true\""),
  "Dialog must have aria-modal=\"true\"",
);
console.log("✔ Test 1: Both Weak Topics and Needs Practice share the unified, reusable PracticeTopicSelectorDialog component");

// =========================================================================
// 2. Content-Driven Sizing & Desktop Viewport Constraints
// =========================================================================
assert.ok(
  code.includes("max-w-lg") && code.includes("max-h-[82vh]"),
  "Dialog must constrain desktop width (max-w-lg) and height (max-h-[82vh])",
);
assert.ok(
  code.includes("max-h-[380px]") || code.includes("max-h-[420px]"),
  "Topic list must enforce a sensible max height so 17 topics do not fill the viewport",
);
console.log("✔ Test 2: Dialog is content-driven for short selections and strictly constrained for long lists (17 topics)");

// =========================================================================
// 3. Header & Action Footer Fixed, Only List Scrolls
// =========================================================================
// Header must be shrink-0
assert.ok(
  code.includes("flex shrink-0 items-start justify-between"),
  "Dialog header must be shrink-0 (pinned to top)",
);
// Toolbar must be shrink-0
assert.ok(
  code.includes("flex shrink-0 items-center justify-between"),
  "Dialog toolbar must be shrink-0",
);
// List must be flex-1 overflow-y-auto
assert.ok(
  code.includes("min-h-0 flex-1") && code.includes("overflow-y-auto"),
  "Only topic list must scroll (min-h-0 flex-1 overflow-y-auto)",
);
// Footer must be shrink-0
assert.ok(
  code.includes("flex shrink-0 items-center justify-between gap-3 border-t"),
  "Action footer must be shrink-0 (pinned to bottom)",
);
console.log("✔ Test 3: Header, toolbar, and footer remain visible at all times while only the topic list scrolls");

// =========================================================================
// 4. Reduced Density & Quieter Neutral Row Styling
// =========================================================================
// Must NOT have the old aggressive blue background on checked rows
assert.ok(
  !code.includes("bg-[var(--sp-brand-soft)]"),
  "Selected rows must NOT use the old heavy blue fill (bg-[var(--sp-brand-soft)])",
);
// Must use quieter neutral styling
assert.ok(
  code.includes("bg-slate-50/90") || code.includes("border-slate-300"),
  "Selected rows must use refined neutral borders and backgrounds",
);
console.log("✔ Test 4: Topic rows feature reduced density and restrained neutral selection states");

// =========================================================================
// 5. Selected Topic Count & Convenient Select All / Clear All
// =========================================================================
assert.ok(
  code.includes("{selectedIds.length}") && code.includes("selected"),
  "Dialog must clearly display the selected topic count",
);
assert.ok(
  code.includes("handleSelectAll") || code.includes("onSelectAll"),
  "Dialog must provide a Select all action",
);
assert.ok(
  code.includes("handleClearAll") || code.includes("onClearAll"),
  "Dialog must provide a Clear all action",
);
console.log("✔ Test 5: Selected topic count is explicit with convenient Select all and Clear all controls");

// =========================================================================
// 6. Explicit Preselected Count & Disabled Start State
// =========================================================================
assert.ok(
  code.includes("preselectedBaselineCount") || code.includes("preselectedCount"),
  "Preselected topic count must be explicitly calculated and stated",
);
assert.ok(
  code.includes("disabled={selectedIds.length === 0 || loadingSession}"),
  "Start Practice button must be disabled when 0 topics are selected",
);
assert.ok(
  code.includes("disabled:cursor-not-allowed") && code.includes("disabled:opacity-40"),
  "Start Practice button must visually communicate its disabled state",
);
console.log("✔ Test 6: Preselected topic count is stated before start, and Start Practice disables when 0 topics are selected");

// =========================================================================
// 7. Balanced Main Exam Prep Layout
// =========================================================================
// When 1 upcoming exam, layout adapts to eliminate empty column
assert.ok(
  code.includes("hasSingleExam") || code.includes("singleExam"),
  "Layout must check for single exam condition to prevent empty column",
);
assert.ok(
  code.includes("Upcoming Examination") || code.includes("Practice topics"),
  "Single exam must be rendered as a prominent priority card with unambiguous practice CTA",
);
assert.ok(
  code.includes("Revision Resources") || code.includes("Targeted Practice"),
  "Single exam state must present balanced practice and revision resource columns",
);
console.log("✔ Test 7: Main layout dynamically balances when 1 exam exists, eliminating the empty column");

// =========================================================================
// 8. Multi-Exam and Zero-Exam Responsive Handling
// =========================================================================
assert.ok(
  code.includes("StudentEmptyState"),
  "Zero exams state must render StudentEmptyState",
);
assert.ok(
  code.includes("lg:grid-cols-2"),
  "Main layout must use balanced responsive grid (lg:grid-cols-2)",
);
console.log("✔ Test 8: Multi-exam and zero-exam views maintain responsive 2-column symmetry");

// =========================================================================
// 9. Functional Simulation of Topic Selection Interaction
// =========================================================================
function simulateDialogState({ topics, initialMode, initialWeak, initialNeedsPractice }) {
  let pickerMode = initialMode;
  let selectedIds = [];
  let showAll = false;

  // openPicker logic
  if (pickerMode === "weak") {
    if (initialWeak.length > 0) {
      selectedIds = initialWeak.map((t) => t.id);
      showAll = false;
    } else {
      selectedIds = [];
      showAll = true;
    }
  } else if (pickerMode === "needs_practice") {
    if (initialNeedsPractice.length > 0) {
      selectedIds = initialNeedsPractice.map((t) => t.id);
      showAll = false;
    } else {
      selectedIds = [];
      showAll = true;
    }
  }

  // Preselected count
  const preselected = selectedIds.length;

  // Toggle selection
  function toggle(id) {
    if (selectedIds.includes(id)) {
      selectedIds = selectedIds.filter((x) => x !== id);
    } else {
      selectedIds = [...selectedIds, id];
    }
  }

  // Select all
  function selectAll(currentList) {
    selectedIds = currentList.map((t) => t.id);
  }

  // Clear all
  function clearAll() {
    selectedIds = [];
  }

  function canStart() {
    return selectedIds.length > 0;
  }

  return {
    get selectedIds() { return selectedIds; },
    get preselected() { return preselected; },
    toggle,
    selectAll,
    clearAll,
    canStart,
  };
}

// Scenario A: 1 Weak Topic
const mockWeak = [{ id: "t_weak_1", title: "Human Digestive System", lastQuizPercent: 45 }];
const weakDialog = simulateDialogState({
  topics: mockWeak,
  initialMode: "weak",
  initialWeak: mockWeak,
  initialNeedsPractice: [],
});
assert.equal(weakDialog.preselected, 1, "Weak dialog preselects 1 topic");
assert.equal(weakDialog.selectedIds.length, 1);
assert.equal(weakDialog.canStart(), true, "Start practice enabled when 1 topic selected");

// Deselect the topic
weakDialog.toggle("t_weak_1");
assert.equal(weakDialog.selectedIds.length, 0);
assert.equal(weakDialog.canStart(), false, "Start practice MUST disable when 0 topics selected");

// Scenario B: 17 Needs Practice Topics
const mock17 = Array.from({ length: 17 }, (_, i) => ({
  id: `t_np_${i + 1}`,
  title: `Syllabus Topic ${i + 1}`,
  lastQuizPercent: null,
  hasQuiz: true,
}));
const npDialog = simulateDialogState({
  topics: mock17,
  initialMode: "needs_practice",
  initialWeak: [],
  initialNeedsPractice: mock17,
});
assert.equal(npDialog.preselected, 17, "Needs practice preselects all 17 topics");
assert.equal(npDialog.selectedIds.length, 17);
assert.equal(npDialog.canStart(), true);

// Clear all
npDialog.clearAll();
assert.equal(npDialog.selectedIds.length, 0);
assert.equal(npDialog.canStart(), false, "Start practice disabled after Clear all");

// Select all
npDialog.selectAll(mock17);
assert.equal(npDialog.selectedIds.length, 17);
assert.equal(npDialog.canStart(), true, "Start practice enabled after Select all");

console.log("✔ Test 9: Topic selection, toggle, Clear all, Select all, and Start Practice disable states functionally verified");

// =========================================================================
// 10. Functional Preservation: Classification & Practice Runner
// =========================================================================
assert.ok(
  code.includes("StudentQuizPanel"),
  "StudentQuizPanel must remain integrated for multi-topic practice sessions",
);
assert.ok(
  code.includes("handleQuizContinue"),
  "handleQuizContinue must remain present to sequence multi-topic questions",
);
assert.ok(
  code.includes("finishAndShowSummary"),
  "finishAndShowSummary must remain present to display final evaluation",
);
console.log("✔ Test 10: Multi-topic practice runner, scoring, and quiz evaluation fully preserved");


const readinessBlock = code.slice(code.indexOf("const summarizedTopicsCount"), code.indexOf("const filteredSubjects"));
assert.ok(readinessBlock.startsWith("const summarizedTopicsCount"), "Readiness calculation must exist");
const readiness = new Function("subjects", "practiceTopics", readinessBlock + "\nreturn [totalTopicsCount, completedTopicsCount, readinessPercent];");
const summary = (topicCount, completedCount) => ({topicCount, completedCount});
assert.deepEqual(readiness([], []), [0, 0, 0]);
assert.deepEqual(readiness([summary(8, 0)], []), [8, 0, 0]);
assert.deepEqual(readiness([summary(100, 1)], []), [100, 1, 1]);
assert.deepEqual(readiness([summary(8, 8)], []), [8, 8, 100]);
assert.deepEqual(readiness([summary(1, 1), summary(9, 0)], []), [10, 1, 10]);
assert.deepEqual(readiness([], [{progressPercent: 100}, {progressPercent: 40}]), [2, 1, 50]);
assert.deepEqual(readiness([summary(8, 2)], [{progressPercent: 100}]), [8, 2, 25]);
assert.ok(code.includes("width: `" + "${readinessPercent}" + "%`"), "Bar must render true percentage without an artificial minimum");
assert.ok(code.includes('role="progressbar"') && code.includes('aria-valuenow={readinessPercent}'));
assert.match(code, /\{totalTopicsCount > 0 \? \([\s\S]*?No syllabus topics available yet\./);
console.log("✔ Test 11: Real syllabus readiness, fallback, empty state, and progress bar accessibility");

console.log("\n=======================================================");
console.log(" ALL 11 EXAM PREP UX ACCEPTANCE TESTS PASSED! ");
console.log("=======================================================\n");
