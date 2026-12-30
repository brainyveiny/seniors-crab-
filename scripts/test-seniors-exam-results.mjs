import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const {
  computeExamGrade,
  roundPercent,
  summarizeAttendance,
  summarizeExamClass,
  validateExamResultEntry,
} = await import(
  path.join(root, "src/domain/seniors/exam-results.ts")
);

// 1. Grade scale (including absent vs zero)
assert.equal(computeExamGrade(95, 100), "A1");
assert.equal(computeExamGrade(85, 100), "A2");
assert.equal(computeExamGrade(75, 100), "B1");
assert.equal(computeExamGrade(65, 100), "B2");
assert.equal(computeExamGrade(55, 100), "C1");
assert.equal(computeExamGrade(45, 100), "C2");
assert.equal(computeExamGrade(35, 100), "D");
assert.equal(computeExamGrade(0, 100, false), "E");
assert.equal(computeExamGrade(0, 100, true), "AB");
assert.equal(computeExamGrade(50, 0), "");
assert.equal(roundPercent(45, 50), 90);

const absentEntry = validateExamResultEntry({ studentId: "s3", isAbsent: true, maxMarks: 100 });
assert.equal(absentEntry.ok, true);
assert.equal(absentEntry.isAbsent, true);
assert.equal(absentEntry.grade, "AB");
assert.equal(absentEntry.marksObtained, 0);

const clsSum = summarizeExamClass([
  { marksObtained: 0, isAbsent: false, status: "published" },
  { marksObtained: 88, isAbsent: false, status: "published" },
  { marksObtained: 0, isAbsent: true, status: "draft" },
]);
assert.equal(clsSum.enteredCount, 3);
assert.equal(clsSum.presentCount, 2);
assert.equal(clsSum.absentCount, 1);
assert.equal(clsSum.averagePresent, 44);
assert.equal(clsSum.highest, 88);
assert.equal(clsSum.lowest, 0);
assert.equal(clsSum.draftCount, 1);
assert.equal(clsSum.publishedCount, 2);
console.log("✓ Grade calculation, absent-vs-zero (AB vs 0), class summary, and percentage rounding passed");

// 2. Entry validation (0..maxMarks, remarks length, expectedVersion)
const good = validateExamResultEntry({ studentId: "s1", marksObtained: 44.5, maxMarks: 50, remarks: "Good work", expectedVersion: 2 });
assert.equal(good.ok, true);
assert.equal(good.grade, "A2");
assert.equal(good.expectedVersion, 2);

assert.equal(validateExamResultEntry({ studentId: "s1", marksObtained: -1, maxMarks: 50 }).ok, false);
assert.equal(validateExamResultEntry({ studentId: "s1", marksObtained: 51, maxMarks: 50 }).ok, false);
assert.equal(validateExamResultEntry({ studentId: "s1", marksObtained: 10, maxMarks: 0 }).ok, false);
assert.equal(validateExamResultEntry({ studentId: "", marksObtained: 10, maxMarks: 50 }).ok, false);
assert.equal(validateExamResultEntry({ studentId: "s1", marksObtained: 10, maxMarks: 50, expectedVersion: 0 }).ok, false);
assert.equal(validateExamResultEntry({ studentId: "s1", marksObtained: 10, maxMarks: 50, remarks: "x".repeat(501) }).ok, false);
console.log("✓ Validation bounds (0..maxMarks, remarks, optimistic version) passed");

// 3. Attendance summary
const att = summarizeAttendance([
  { status: "present" },
  { status: "present" },
  { status: "late" },
  { status: "absent" },
  { status: "holiday" },
]);
assert.deepEqual(att, { totalDays: 4, present: 2, absent: 1, late: 1, holiday: 1, percentage: 75 });
console.log("✓ Attendance summary calculation passed");

// 4. Static authorization & isolation invariants
const teacherRoute = read("src/app/api/tenants/[slug]/seniors/teacher/exam-results/route.ts");
assert.match(teacherRoute, /requireTeacherApi/);
assert.match(teacherRoute, /teacherAssignedToPair/);
assert.match(teacherRoute, /expectedVersion/);
assert.match(teacherRoute, /status: 409/);
assert.match(teacherRoute, /seniorsAnalyticsEvent\.create/);

const adminRoute = read("src/app/api/tenants/[slug]/seniors/school-admin/exam-results/route.ts");
assert.match(adminRoute, /requireSchoolAdminApi/);
assert.match(adminRoute, /action === "publish"/);
assert.match(adminRoute, /action === "unpublish"/);

const studentRoute = read("src/app/api/tenants/[slug]/seniors/student/results/route.ts");
assert.match(studentRoute, /requireStudentApi/);
assert.match(studentRoute, /status: "published"/);

const parentRoute = read("src/app/api/tenants/[slug]/seniors/parent/report-card/route.ts");
assert.match(parentRoute, /requireParentApi/);
assert.match(parentRoute, /seniorsParentChild\.findMany/);
assert.match(parentRoute, /status: "published"/);
assert.match(parentRoute, /status: 403/);

const migration = read("prisma/migrations/20261230030000_seniors_exam_results/migration.sql");
assert.match(migration, /CREATE TABLE IF NOT EXISTS "SeniorsExamResult"/);
assert.match(migration, /CHECK \("maxMarks" > 0 AND "marksObtained" >= 0 AND "marksObtained" <= "maxMarks"\)/);

const reportCardUi = read("src/presentation/components/templates/seniors/parent/ParentReportCardPage.tsx");
assert.match(reportCardUi, /window\.print\(\)/);
assert.match(reportCardUi, /print:hidden/);

console.log("✓ All Exam Marks Ledger isolation, concurrency, audit, and print invariants passed");
