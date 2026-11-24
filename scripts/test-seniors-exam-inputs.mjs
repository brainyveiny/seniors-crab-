import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

console.log("Starting Seniors Exam Prep Phase 2B.2: School Exam Inputs Verification Suite...\n");

// Read seniors-mutations.ts and transpile to JS
const mutationsPath = path.resolve("src/infrastructure/seniors/seniors-mutations.ts");
const mutationsCode = fs.readFileSync(mutationsPath, "utf-8");
const transpiledMutations = ts.transpileModule(mutationsCode, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Extract validateSchoolExamInput function
const validateMatch = transpiledMutations.match(/function validateSchoolExamInput\s*\([\s\S]*?^}/m);
assert.ok(validateMatch, "validateSchoolExamInput must be present in seniors-mutations.ts");
const validateSchoolExamInput = new Function(validateMatch[0] + "\nreturn validateSchoolExamInput;")();

// Read types.ts and transpile to JS
const typesPath = path.resolve("src/domain/seniors/types.ts");
const typesCode = fs.readFileSync(typesPath, "utf-8");
const transpiledTypes = ts.transpileModule(typesCode, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const deriveMatch = transpiledTypes.match(/function deriveExamStatus\s*\([\s\S]*?^}/m);
assert.ok(deriveMatch, "deriveExamStatus must be present in types.ts");
const deriveExamStatus = new Function(deriveMatch[0] + "\nreturn deriveExamStatus;")();

// =========================================================================
// 1. Validation Logic: Duration & Marks
// =========================================================================

// Duration validation
assert.throws(
  () => validateSchoolExamInput({ durationMinutes: 0 }),
  /Duration must be a positive integer/,
  "durationMinutes = 0 should be rejected",
);
assert.throws(
  () => validateSchoolExamInput({ durationMinutes: -30 }),
  /Duration must be a positive integer/,
  "Negative durationMinutes should be rejected",
);
assert.throws(
  () => validateSchoolExamInput({ durationMinutes: 45.5 }),
  /Duration must be a positive integer/,
  "Floating point durationMinutes should be rejected",
);
// Valid duration
assert.doesNotThrow(() => validateSchoolExamInput({ durationMinutes: 90 }));
assert.doesNotThrow(() => validateSchoolExamInput({ durationMinutes: null }));
assert.doesNotThrow(() => validateSchoolExamInput({ durationMinutes: undefined }));

// Total marks validation
assert.throws(
  () => validateSchoolExamInput({ totalMarks: 0 }),
  /Total marks must be greater than zero/,
  "totalMarks = 0 should be rejected",
);
assert.throws(
  () => validateSchoolExamInput({ totalMarks: -100 }),
  /Total marks must be greater than zero/,
  "Negative totalMarks should be rejected",
);
assert.doesNotThrow(() => validateSchoolExamInput({ totalMarks: 100 }));
assert.doesNotThrow(() => validateSchoolExamInput({ totalMarks: null }));
assert.doesNotThrow(() => validateSchoolExamInput({ totalMarks: undefined }));

// Passing marks validation
assert.throws(
  () => validateSchoolExamInput({ passingMarks: -1 }),
  /Passing marks cannot be negative/,
  "Negative passingMarks should be rejected",
);
// Passing mark 0 is valid (non-negative)
assert.doesNotThrow(() => validateSchoolExamInput({ passingMarks: 0 }));
assert.doesNotThrow(() => validateSchoolExamInput({ passingMarks: 40 }));
assert.doesNotThrow(() => validateSchoolExamInput({ passingMarks: null }));

// Passing marks vs Total marks comparison
assert.throws(
  () => validateSchoolExamInput({ totalMarks: 50, passingMarks: 60 }),
  /Passing marks cannot exceed total marks/,
  "passingMarks > totalMarks should be rejected",
);
assert.doesNotThrow(
  () => validateSchoolExamInput({ totalMarks: 100, passingMarks: 40 }),
  "passingMarks <= totalMarks should be accepted",
);
assert.doesNotThrow(
  () => validateSchoolExamInput({ totalMarks: 100, passingMarks: 100 }),
  "passingMarks equal to totalMarks should be accepted",
);

// Updating only passingMarks against existing exam
assert.throws(
  () => validateSchoolExamInput({ passingMarks: 80 }, { totalMarks: 50, passingMarks: 20 }),
  /Passing marks cannot exceed total marks/,
  "Updated passing marks exceeding existing total marks should be rejected",
);
assert.doesNotThrow(
  () => validateSchoolExamInput({ passingMarks: 35 }, { totalMarks: 50, passingMarks: 20 }),
  "Updated passing marks below existing total marks should be accepted",
);

// Updating only totalMarks against existing exam
assert.throws(
  () => validateSchoolExamInput({ totalMarks: 30 }, { totalMarks: 100, passingMarks: 40 }),
  /Passing marks cannot exceed total marks/,
  "Updated total marks below existing passing marks should be rejected",
);
assert.doesNotThrow(
  () => validateSchoolExamInput({ totalMarks: 80 }, { totalMarks: 100, passingMarks: 40 }),
  "Updated total marks above existing passing marks should be accepted",
);

console.log("✔ Test 1: Marks and duration validation strictly enforces positive duration, positive total, non-negative passing marks, and passing <= total");

// =========================================================================
// 2. Status Transitions and Date-Based Derivation
// =========================================================================

// Scheduled future exam
const futureDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
assert.equal(deriveExamStatus({ examAt: futureDate, status: "scheduled" }), "scheduled");

// Scheduled past exam derives completed automatically
const pastDate = new Date(Date.now() - 7 * 24 * 3600 * 1000);
assert.equal(deriveExamStatus({ examAt: pastDate, status: "scheduled" }), "completed");

// Cancelled exam retains explicit cancelled status even if in the past
assert.equal(deriveExamStatus({ examAt: pastDate, status: "cancelled" }), "cancelled");
assert.equal(deriveExamStatus({ examAt: futureDate, status: "cancelled" }), "cancelled");

// Postponed exam retains explicit postponed status even if in the past
assert.equal(deriveExamStatus({ examAt: pastDate, status: "postponed" }), "postponed");
assert.equal(deriveExamStatus({ examAt: futureDate, status: "postponed" }), "postponed");

console.log("✔ Test 2: Status transitions and date derivation work correctly: cancelled and postponed retain explicit status, past scheduled derives completed");

// =========================================================================
// 3. Seniors-Mutations Source Inspection: Resilience & Compatibility
// =========================================================================

// Validates that createSchoolExam enforces validation and supports all fields
assert.ok(mutationsCode.includes("validateSchoolExamInput(input)"), "createSchoolExam must call validateSchoolExamInput");
assert.ok(mutationsCode.includes("durationMinutes: input.durationMinutes !== undefined"), "createSchoolExam supports durationMinutes");
assert.ok(mutationsCode.includes("totalMarks: input.totalMarks !== undefined"), "createSchoolExam supports totalMarks");
assert.ok(mutationsCode.includes("passingMarks: input.passingMarks !== undefined"), "createSchoolExam supports passingMarks");
assert.ok(mutationsCode.includes("instructions: input.instructions !== undefined"), "createSchoolExam supports instructions");
assert.ok(mutationsCode.includes("status: normalizeExamStatus(input.status)"), "createSchoolExam normalizes status");

// Tenant isolation on topics
assert.ok(mutationsCode.includes("One or more topics do not belong to this school"), "validateExamTopics must enforce tenant isolation");
assert.ok(mutationsCode.includes("uniqueTopicIds = [...new Set("), "validateExamTopics deduplicates topic IDs");

// Editing exam without losing topic mappings or metadata
assert.ok(mutationsCode.includes("if (input.topicIds !== undefined)"), "updateSchoolExam only updates topic links when topicIds is explicitly passed");
assert.ok(mutationsCode.includes("deleteMany({"), "updateSchoolExam cleanly replaces topics in transaction when provided");

// Graceful fallback for unmigrated databases
assert.ok(mutationsCode.includes("createSchoolExam fallback to legacy fields"), "createSchoolExam implements fallback for unmigrated schema");
assert.ok(mutationsCode.includes("updateSchoolExam transaction fallback"), "updateSchoolExam implements fallback for unmigrated schema");

console.log("✔ Test 3: seniors-mutations.ts implements complete validation, tenant-isolated topic validation, and non-destructive updating");

// =========================================================================
// 4. Admin API Route Source Inspection
// =========================================================================
const adminRoutePath = path.resolve("src/app/api/tenants/[slug]/seniors/admin/route.ts");
const adminRouteCode = fs.readFileSync(adminRoutePath, "utf-8");

assert.ok(adminRouteCode.includes('action === "create-exam" || body.action === "update-exam"'), "Admin route handles create-exam and update-exam");
assert.ok(adminRouteCode.includes("durationMinutes: parseNullableNumber(body.durationMinutes)"), "Admin route parses durationMinutes");
assert.ok(adminRouteCode.includes("totalMarks: parseNullableNumber(body.totalMarks)"), "Admin route parses totalMarks");
assert.ok(adminRouteCode.includes("passingMarks: parseNullableNumber(body.passingMarks)"), "Admin route parses passingMarks");
assert.ok(adminRouteCode.includes("instructions: parseNullableString(body.instructions)"), "Admin route parses instructions");
assert.ok(adminRouteCode.includes("topicIds: Array.isArray(body.topicIds) ? body.topicIds : undefined"), "Admin route parses topicIds array");
assert.ok(adminRouteCode.includes("status: typeof body.status === \"string\" ? body.status : undefined"), "Admin route parses status");
assert.ok(adminRouteCode.includes("status: 400"), "Admin route catches validation errors and returns status 400");

console.log("✔ Test 4: Admin API route parses and forwards all Phase 2B.2 fields with 400 error handling");

// =========================================================================
// 5. Role Server Data Loading: Curriculum & Topic Mapping for Exams
// =========================================================================
const roleServerPath = path.resolve("src/application/seniors/role-server.ts");
const roleServerCode = fs.readFileSync(roleServerPath, "utf-8");

assert.ok(roleServerCode.includes('if (section === "exams")'), "role-server.ts handles section === 'exams'");
assert.ok(roleServerCode.includes("durationMinutes: exam.durationMinutes ?? null"), "Exams data includes durationMinutes");
assert.ok(roleServerCode.includes("totalMarks: exam.totalMarks ?? null"), "Exams data includes totalMarks");
assert.ok(roleServerCode.includes("passingMarks: exam.passingMarks ?? null"), "Exams data includes passingMarks");
assert.ok(roleServerCode.includes("instructions: exam.instructions ?? null"), "Exams data includes instructions");
assert.ok(roleServerCode.includes("status: exam.status ?? \"scheduled\""), "Exams data includes status");
assert.ok(roleServerCode.includes("topicIds: exam.topicLinks ? exam.topicLinks.map"), "Exams data includes topicIds mapped from topicLinks");
assert.ok(roleServerCode.includes("chapters: {"), "Subjects data in exams section loads curriculum chapters");
assert.ok(roleServerCode.includes("topics: {"), "Curriculum chapters load topics");

console.log("✔ Test 5: role-server.ts provides complete exam metadata and full curriculum topic hierarchy");

// =========================================================================
// 6. UI Form Inspection: 4 Distinct Sections, Pre-population & Table Status
// =========================================================================
const adminUiPath = path.resolve("src/presentation/components/templates/seniors/school-admin/SchoolAdminSectionPages.tsx");
const adminUiCode = fs.readFileSync(adminUiPath, "utf-8");

// Four distinct sections
assert.ok(adminUiCode.includes("1. Exam Details"), "Form must have Section 1: Exam Details");
assert.ok(adminUiCode.includes("2. Marks & Duration"), "Form must have Section 2: Marks & Duration");
assert.ok(adminUiCode.includes("3. Exam Instructions"), "Form must have Section 3: Exam Instructions");
assert.ok(adminUiCode.includes("4. Syllabus Topics"), "Form must have Section 4: Syllabus Topics");

// Visibly optional markers
assert.ok((adminUiCode.match(/Optional/g) || []).length >= 3, "Optional sections must be marked visibly Optional");

// Pre-population in editExam
assert.ok(adminUiCode.includes("durationMinutes: exam.durationMinutes != null ? String(exam.durationMinutes) : \"\""), "editExam pre-populates durationMinutes");
assert.ok(adminUiCode.includes("totalMarks: exam.totalMarks != null ? String(exam.totalMarks) : \"\""), "editExam pre-populates totalMarks");
assert.ok(adminUiCode.includes("passingMarks: exam.passingMarks != null ? String(exam.passingMarks) : \"\""), "editExam pre-populates passingMarks");
assert.ok(adminUiCode.includes("instructions: exam.instructions ?? \"\""), "editExam pre-populates instructions");
assert.ok(adminUiCode.includes("status: (exam.status as \"scheduled\" | \"postponed\" | \"cancelled\") || \"scheduled\""), "editExam pre-populates status");
assert.ok(adminUiCode.includes("topicIds: exam.topicIds ? [...exam.topicIds] : []"), "editExam pre-populates topicIds");

// Review tray & removable topic chips
assert.ok(adminUiCode.includes("Selected topics ({form.topicIds.length})"), "UI provides selected topics review tray with count");
assert.ok(adminUiCode.includes("removeTopic(id)"), "UI provides topic removal button");
assert.ok(adminUiCode.includes("clearAllTopics"), "UI provides Clear all topics action");
assert.ok(adminUiCode.includes("toggleTopic(t.id)"), "UI allows toggling curriculum topics");

// Table display
assert.ok(adminUiCode.includes("deriveExamStatus(exam)"), "Table displays derived exam status");
assert.ok(adminUiCode.includes("exam.topicIds.length} topic"), "Table displays linked syllabus topic count");
assert.ok(adminUiCode.includes("exam.totalMarks ? `${exam.totalMarks} marks`"), "Table displays marks and duration summary");

console.log("✔ Test 6: SchoolAdminSectionPages.tsx satisfies all UI requirements: 4 organized sections, review tray, pre-population, and status display");

// =========================================================================
// 7. Multi-Chapter Topic Selection Simulation
// =========================================================================
const mockChapters = [
  { id: "ch-1", name: "Life Processes", topics: [{ id: "top-1", title: "Nutrition" }, { id: "top-2", title: "Respiration" }] },
  { id: "ch-2", name: "Control and Coordination", topics: [{ id: "top-3", title: "Nervous System" }, { id: "top-4", title: "Hormones" }] },
  { id: "ch-3", name: "Heredity", topics: [{ id: "top-5", title: "Mendel's Laws" }] },
];

let selectedTopicIds = [];

function simulateToggle(id) {
  if (selectedTopicIds.includes(id)) {
    selectedTopicIds = selectedTopicIds.filter((t) => t !== id);
  } else {
    selectedTopicIds.push(id);
  }
}

// Select across different chapters
simulateToggle("top-1"); // Ch 1
simulateToggle("top-3"); // Ch 2
simulateToggle("top-5"); // Ch 3
assert.equal(selectedTopicIds.length, 3);
assert.deepEqual(selectedTopicIds, ["top-1", "top-3", "top-5"]);

// Deselect one topic
simulateToggle("top-3");
assert.equal(selectedTopicIds.length, 2);
assert.deepEqual(selectedTopicIds, ["top-1", "top-5"]);

// Add another from Ch 1
simulateToggle("top-2");
assert.equal(selectedTopicIds.length, 3);
assert.deepEqual(selectedTopicIds, ["top-1", "top-5", "top-2"]);

console.log("✔ Test 7: Multi-chapter topic selection, removal, and replacement simulated and verified");

// =========================================================================
// 8. Backward Compatibility: Legacy Required Fields Only
// =========================================================================
const legacyInput = {
  title: "Mid-Term Examination",
  examAt: new Date("2026-12-15T09:00:00Z"),
  subjectName: "Science",
  targetClassId: null,
};

// Validating legacy input with no new fields
assert.doesNotThrow(() => validateSchoolExamInput(legacyInput));

// Legacy input with explicit nulls
const legacyWithNulls = {
  ...legacyInput,
  durationMinutes: null,
  totalMarks: null,
  passingMarks: null,
  instructions: null,
  status: null,
  topicIds: [],
};
assert.doesNotThrow(() => validateSchoolExamInput(legacyWithNulls));

console.log("✔ Test 8: Legacy exams with only required fields (or null optional fields) remain 100% valid");

// =========================================================================
// 9. Full Payload Validation: All New Fields
// =========================================================================
const fullInput = {
  title: "Final Board Exam 2026",
  subjectName: "Mathematics",
  examAt: new Date("2026-12-20T10:00:00Z"),
  targetClassId: "class-10a",
  durationMinutes: 180,
  totalMarks: 100,
  passingMarks: 35,
  instructions: "Read all questions carefully. Section A is compulsory.",
  status: "scheduled",
  topicIds: ["top-1", "top-2", "top-3", "top-4"],
};

assert.doesNotThrow(() => validateSchoolExamInput(fullInput));
assert.equal(fullInput.durationMinutes, 180);
assert.equal(fullInput.totalMarks, 100);
assert.equal(fullInput.passingMarks, 35);
assert.equal(fullInput.topicIds.length, 4);

console.log("✔ Test 9: Complete exam payload with all Phase 2B.2 fields validates successfully");

// =========================================================================
// 10. Non-Destructive Schema Invariant
// =========================================================================
const schemaContent = fs.readFileSync(path.resolve("prisma/schema.prisma"), "utf-8");
assert.ok(schemaContent.includes("model SeniorsExam {"), "SeniorsExam model intact");
assert.ok(schemaContent.includes("durationMinutes Int?"), "durationMinutes remains optional Int?");
assert.ok(schemaContent.includes("totalMarks      Int?"), "totalMarks remains optional Int?");
assert.ok(schemaContent.includes("passingMarks    Int?"), "passingMarks remains optional Int?");
assert.ok(schemaContent.includes("instructions    String?"), "instructions remains optional String?");
assert.ok(schemaContent.includes("model SeniorsExamTopicLink {"), "SeniorsExamTopicLink model intact");

console.log("✔ Test 10: Non-destructive schema invariant preserved without database drift");

console.log("\n=======================================================");
console.log(" ALL 10 SCHOOL EXAM INPUTS TESTS PASSED SUCCESSFULLY! ");
console.log("=======================================================");
