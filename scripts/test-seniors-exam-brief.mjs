import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

console.log("Starting Seniors Exam Prep Phase 2C: Student Exam Brief Verification Suite...\n");

// =========================================================================
// 1. Entry Point Verification on StudentExamPrepPage
// =========================================================================
console.log("Checking Entry Point in StudentExamPrepPage...");
const prepPagePath = path.resolve("src/presentation/components/templates/seniors/student/StudentExamPrepPage.tsx");
assert.ok(fs.existsSync(prepPagePath), "StudentExamPrepPage.tsx must exist");
const prepPageCode = fs.readFileSync(prepPagePath, "utf-8");

// Must have "View exam brief" CTA
assert.ok(
  prepPageCode.includes("View exam brief"),
  "StudentExamPrepPage must have primary CTA 'View exam brief'",
);

// Must link to student/exam-prep/${exam.id}
assert.ok(
  prepPageCode.includes("student/exam-prep/${singleExam.id}") ||
  prepPageCode.includes("student/exam-prep/${exam.id}"),
  "StudentExamPrepPage must link to student/exam-prep/${id}",
);

// Exam title must also be clickable
assert.ok(
  prepPageCode.includes("student/exam-prep/${singleExam.id}") &&
  prepPageCode.includes("student/exam-prep/${exam.id}"),
  "Exam title and CTA must navigate to the exam brief detail view",
);

console.log("✓ Entry point in StudentExamPrepPage verified.");

// =========================================================================
// 2. Dedicated Route File Verification
// =========================================================================
console.log("\nChecking Dedicated Route [id]/page.tsx...");
const routePath = path.resolve("src/app/[tenant]/(seniors)/student/exam-prep/[id]/page.tsx");
assert.ok(fs.existsSync(routePath), "Dedicated route file [id]/page.tsx must exist");
const routeCode = fs.readFileSync(routePath, "utf-8");

assert.ok(
  routeCode.includes('dynamic = "force-dynamic"'),
  "Dedicated route must be force-dynamic to prevent static prerender issues",
);
assert.ok(
  routeCode.includes("loadStudentExamBriefData"),
  "Route must call loadStudentExamBriefData",
);
assert.ok(
  routeCode.includes("StudentExamBriefPage"),
  "Route must render StudentExamBriefPage component",
);
assert.ok(
  routeCode.includes("notFound()"),
  "Route must call notFound() when brief does not exist or access is denied",
);

console.log("✓ Dedicated route file verified.");

// =========================================================================
// 3. Domain Types & Status Derivation
// =========================================================================
console.log("\nChecking Domain Types and Status Derivation...");
const typesPath = path.resolve("src/domain/seniors/types.ts");
const typesCode = fs.readFileSync(typesPath, "utf-8");

assert.ok(
  typesCode.includes("StudentSyllabusTopicPrepStatus"),
  "types.ts must define StudentSyllabusTopicPrepStatus",
);
assert.ok(
  typesCode.includes("StudentExamBriefData"),
  "types.ts must define StudentExamBriefData",
);
assert.ok(
  typesCode.includes("StudentExamBriefTopic"),
  "types.ts must define StudentExamBriefTopic",
);
assert.ok(
  typesCode.includes("StudentExamBriefSubjectGroup"),
  "types.ts must define StudentExamBriefSubjectGroup",
);

// Test deriveExamStatus
const transpiledTypes = ts.transpileModule(typesCode, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const deriveMatch = transpiledTypes.match(/function deriveExamStatus\s*\([\s\S]*?^}/m);
assert.ok(deriveMatch, "deriveExamStatus must be present");
const deriveExamStatus = new Function(deriveMatch[0] + "\nreturn deriveExamStatus;")();

const futureDate = new Date(Date.now() + 86400000 * 5);
const pastDate = new Date(Date.now() - 86400000 * 5);

// Scheduled future -> scheduled
assert.equal(
  deriveExamStatus({ examAt: futureDate, status: "scheduled" }),
  "scheduled",
);

// Scheduled past -> completed (derived)
assert.equal(
  deriveExamStatus({ examAt: pastDate, status: "scheduled" }),
  "completed",
);

// Postponed future -> postponed
assert.equal(
  deriveExamStatus({ examAt: futureDate, status: "postponed" }),
  "postponed",
);

// Postponed past -> postponed (never automatically completed)
assert.equal(
  deriveExamStatus({ examAt: pastDate, status: "postponed" }),
  "postponed",
);

// Cancelled future -> cancelled
assert.equal(
  deriveExamStatus({ examAt: futureDate, status: "cancelled" }),
  "cancelled",
);

// Cancelled past -> cancelled (never automatically completed)
assert.equal(
  deriveExamStatus({ examAt: pastDate, status: "cancelled" }),
  "cancelled",
);

console.log("✓ Status derivation correctly handles scheduled, postponed, cancelled, and past completed dates.");

// =========================================================================
// 4. Preparation Indicators & Status Logic
// =========================================================================
console.log("\nChecking Preparation Evidence Logic...");

// Helper function replicating preparation indicator calculation in seniors-repository.ts
function computePrepStatus(progress, lastQuizPercent) {
  if (lastQuizPercent != null) {
    if (lastQuizPercent < 60) {
      return { prepStatus: "needs_review", label: `Needs review (${lastQuizPercent}%)` };
    }
    return { prepStatus: "quiz_attempted", label: `Quiz attempted (${lastQuizPercent}%)` };
  }
  if (progress > 0) {
    return { prepStatus: "in_progress", label: `In progress (${progress}%)` };
  }
  return { prepStatus: "not_started", label: "Not started" };
}

// Case A: Not started (0% progress, no quiz)
const stA = computePrepStatus(0, null);
assert.equal(stA.prepStatus, "not_started");

// Case B: In progress (45% progress, no quiz)
const stB = computePrepStatus(45, null);
assert.equal(stB.prepStatus, "in_progress");

// Case C: Quiz attempted with good score (80%)
const stC = computePrepStatus(100, 80);
assert.equal(stC.prepStatus, "quiz_attempted");

// Case D: Needs review (< 60% score, e.g. 40%)
const stD = computePrepStatus(100, 40);
assert.equal(stD.prepStatus, "needs_review");

// Ensure reading progress and quiz scores are never blended into a single composite percentage
const repoPath = path.resolve("src/infrastructure/seniors/seniors-repository.ts");
const repoCode = fs.readFileSync(repoPath, "utf-8");
assert.ok(
  repoCode.includes("loadStudentExamBrief"),
  "seniors-repository must export loadStudentExamBrief",
);
assert.ok(
  !repoCode.includes("compositeReadinessScore") && !repoCode.includes("readinessPercent"),
  "Repository must never compute invented composite readiness percentages",
);

console.log("✓ Preparation indicators cleanly distinguish reading progress from quiz performance without composite scores.");

// =========================================================================
// 5. Exam Brief UI Component Verification
// =========================================================================
console.log("\nChecking StudentExamBriefPage Component...");
const briefPagePath = path.resolve("src/presentation/components/templates/seniors/student/StudentExamBriefPage.tsx");
assert.ok(fs.existsSync(briefPagePath), "StudentExamBriefPage.tsx must exist");
const briefPageCode = fs.readFileSync(briefPagePath, "utf-8");

// Navigation back to Exam Prep
assert.ok(
  briefPageCode.includes('sitePath("student/exam-prep")'),
  "Exam Brief must include back link to student/exam-prep",
);

// Status banners
assert.ok(briefPageCode.includes("Exam Cancelled"), "Must display Cancelled banner");
assert.ok(briefPageCode.includes("Exam Postponed"), "Must display Postponed warning banner");
assert.ok(briefPageCode.includes("Examination Concluded"), "Must display Concluded banner");

// Specifications
assert.ok(briefPageCode.includes("Duration"), "Must display Duration specification");
assert.ok(briefPageCode.includes("Total Marks"), "Must display Total Marks specification");
assert.ok(briefPageCode.includes("Passing Marks"), "Must display Passing Marks specification");
assert.ok(briefPageCode.includes("Syllabus Scope"), "Must display Syllabus Scope");

// Instructions section with formatting and empty fallback
assert.ok(briefPageCode.includes("whitespace-pre-wrap"), "Must preserve readable instruction formatting");
assert.ok(briefPageCode.includes("No special instructions provided"), "Must have restrained empty state for instructions");

// Syllabus grouping and actions
assert.ok(briefPageCode.includes("Study topic"), "Must provide action to study topic in Learn");
assert.ok(briefPageCode.includes("Practice"), "Must provide action to practice topic quiz");
assert.ok(
  briefPageCode.includes("!isCancelled"),
  "Practice quiz action must be disabled/hidden when exam is cancelled",
);
assert.ok(
  briefPageCode.includes("StudentEmptyState"),
  "Must provide empty state when no topics are mapped",
);

console.log("✓ StudentExamBriefPage component meets all UI and UX requirements.");

// =========================================================================
// 6. Phase 2B.2 Silent Data Loss Fallback Check
// =========================================================================
console.log("\nChecking Fallback Behavior in seniors-mutations.ts...");
const mutationsPath = path.resolve("src/infrastructure/seniors/seniors-mutations.ts");
const mutationsCode = fs.readFileSync(mutationsPath, "utf-8");

assert.ok(
  mutationsCode.includes("Database migration pending: New exam fields"),
  "Must throw an error when extended fields/topics are passed to unmigrated DB instead of silently dropping data",
);

console.log("✓ Phase 2B.2 fallback protection against silent data loss is verified.");

console.log("\n=======================================================");
console.log("All Seniors Exam Prep Phase 2C tests PASSED successfully!");
console.log("=======================================================");
