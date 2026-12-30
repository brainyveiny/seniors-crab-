import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const { buildSchoolSetupChecklist } = await import(
  path.join(root, "src/domain/seniors/school-setup-checklist.ts")
);

// 1. Fresh empty school -> 0%, resumes at step 1 (academic_year)
const empty = buildSchoolSetupChecklist({
  activeAcademicYears: 0,
  classes: 0,
  subjects: 0,
  teacherAssignments: 0,
  students: 0,
  linkedStudents: 0,
  parents: 0,
  timetableSlots: 0,
  exams: 0,
  draftResults: 0,
  publishedResults: 0,
  studentsWithCoreConsent: 0,
});
assert.equal(empty.totalCount, 10);
assert.equal(empty.completedCount, 0);
assert.equal(empty.percentComplete, 0);
assert.equal(empty.nextStep?.key, "academic_year");
assert.equal(empty.readyForParents, false);
assert.ok(empty.incompleteWarnings.length >= 9);
console.log("✓ Empty school starts at 0% and resumes at step 1 (academic_year)");

// 2. Interrupted setup (steps 1..4 done, roster missing parent links + draft results awaiting review)
const partial = buildSchoolSetupChecklist({
  activeAcademicYears: 1,
  classes: 2,
  subjects: 6,
  teacherAssignments: 4,
  students: 10,
  linkedStudents: 7,
  parents: 7,
  timetableSlots: 0,
  exams: 1,
  draftResults: 5,
  publishedResults: 0,
  studentsWithCoreConsent: 6,
});
assert.equal(partial.nextStep?.key, "roster_import");
assert.equal(partial.readyForParents, false);
assert.ok(partial.steps.find((s) => s.key === "roster_import")?.warning?.includes("3 student(s)"));
assert.ok(partial.steps.find((s) => s.key === "results_published")?.warning?.includes("5 draft"));
assert.ok(partial.steps.find((s) => s.key === "guardian_consent")?.warning?.includes("4 student(s)"));
assert.ok(partial.steps.every((s) => Boolean(s.labelKn)));
console.log("✓ Interrupted setup resumes at roster_import with accurate warnings & Kannada labels");

// 3. Complete school -> 100%, readyForParents true, nextStep null
const done = buildSchoolSetupChecklist({
  activeAcademicYears: 1,
  classes: 2,
  subjects: 6,
  teacherAssignments: 4,
  students: 10,
  linkedStudents: 10,
  parents: 10,
  timetableSlots: 30,
  exams: 1,
  draftResults: 0,
  publishedResults: 20,
  studentsWithCoreConsent: 10,
});
assert.equal(done.completedCount, 10);
assert.equal(done.percentComplete, 100);
assert.equal(done.nextStep, null);
assert.equal(done.readyForParents, true);
assert.equal(done.incompleteWarnings.length, 0);
console.log("✓ Complete school reaches 100% with zero warnings and readyForParents=true");

// 4. Static guard check on API route
const apiSrc = read("src/app/api/tenants/[slug]/seniors/school-admin/setup-checklist/route.ts");
assert.match(apiSrc, /requireSchoolAdminApi/);
assert.match(apiSrc, /buildSchoolSetupChecklist/);
console.log("✓ Setup checklist API route guarded by requireSchoolAdminApi");
