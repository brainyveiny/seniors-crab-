import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function load(file, names, fixtures) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ES2022, true);
  const selected = source.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
  assert.equal(selected.length, names.length);
  const compiled = ts.transpileModule(selected.map(node => node.getText(source)).join("\n"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, ...fixtures });
  return exports;
}
let saved = [{ subjectName: "Existing" }];
let failInsert = true;
let times = [{ subjectName: "Synthetic class", startTime: "09:00", endTime: "10:00",
  dayOfWeek: 1, periodIndex: 1, teacherName: "", room: "", isBreak: false }];
const prisma = {
  seniorsStudentProfile: { findFirst: async () => ({ classId: "fake-class" }) },
  $transaction: async (run) => {
    let pending = saved.slice();
    const result = await run({ seniorsPersonalTimetableSlot: {
      deleteMany: async ({ where }) => { assert.equal(where.studentId, "fake-student"); pending = []; },
      createMany: async ({ data }) => { if (failInsert) throw new Error("Fixture write failed"); pending = data; },
    } });
    saved = pending;
    return result;
  },
};
const timetable = load("src/infrastructure/seniors/seniors-timetable.ts", ["copySchoolTimetableToPersonal"], {
  getPrismaClient: () => prisma, loadClassTimetable: async () => times, loadPersonalTimetable: async () => saved,
});
await assert.rejects(timetable.copySchoolTimetableToPersonal("fake-school", "fake-student"), /Fixture write failed/);
assert.equal(saved[0].subjectName, "Existing");
failInsert = false;
await timetable.copySchoolTimetableToPersonal("fake-school", "fake-student");
assert.equal(saved[0].subjectName, "Synthetic class");
times = [];
await assert.rejects(timetable.copySchoolTimetableToPersonal("fake-school", "fake-student"), /not published/);
assert.equal(saved[0].subjectName, "Synthetic class");
let profileReads = 0;
let attendanceReads = 0;
const attendanceDb = {
  seniorsStudentProfile: {
    findMany: async ({ where }) => {
      profileReads++;
      assert.equal(where.student.tenantId, "fake-school");
      return [{ studentId: "fake-student", student: { fullName: "Fixture" }, rollNumber: "1" }];
    },
  },
  seniorsAttendance: { findMany: async ({ where }) => {
    attendanceReads++;
    assert.equal(where.studentId.in[0], "fake-student");
    return [{ studentId: "fake-student", status: "present" }];
  } },
};
const attendance = load("src/infrastructure/seniors/seniors-attendance.ts",
  ["loadClassAttendanceForDate", "toDateKey"], { getPrismaClient: () => attendanceDb });
const row = await attendance.loadClassAttendanceForDate("fake-school", "fake-class", new Date("2026-11-04"));
assert.equal(row.students[0].status, "present");
assert.equal(profileReads, 1);
assert.equal(attendanceReads, 1);
console.log("Timetable copy rollback and single attendance-roster lookup passed.");
