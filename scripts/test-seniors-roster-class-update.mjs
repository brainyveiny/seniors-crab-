import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const file = new URL("../src/infrastructure/seniors/seniors-mutations.ts", import.meta.url);
const source = ts.createSourceFile(file.pathname, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
const wanted = source.statements.filter((node) =>
  (ts.isClassDeclaration(node) && node.name?.text === "InvalidStudentClassError") ||
  (ts.isFunctionDeclaration(node) && node.name?.text === "updateSchoolUser"),
);
assert.equal(wanted.length, 2);
const { outputText } = ts.transpileModule(wanted.map((node) => node.getText(source)).join("\n"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function setup({ userType = "student", profile = true, failProfile = false } = {}) {
  const calls = [];
  const commits = [];
  const db = {
    async $transaction(fn) {
      const pending = [];
      const tx = {
        platformUser: {
          findFirst: async ({ where }) => where.id
            ? { id: where.id, userType, seniorsStudentProfile: profile ? { classId: "class-old" } : null }
            : null,
          update: async (query) => { pending.push(["account", query]); return { id: query.where.id, userType }; },
        },
        seniorsClass: {
          findFirst: async ({ where }) => {
            calls.push(where);
            return where.tenantId === "school-a" && where.id === "class-a" ? { id: where.id } : null;
          },
        },
        seniorsStudentProfile: {
          update: async (query) => {
            if (failProfile) throw Error("profile write failed");
            pending.push(["profile update", query]);
          },
          create: async (query) => { pending.push(["profile create", query]); },
        },
      };
      const result = await fn(tx);
      commits.push(...pending);
      return result;
    },
  };
  const exports = {};
  vm.runInNewContext(outputText, { exports, getPrismaClient: () => db });
  return { update: exports.updateSchoolUser, InvalidClass: exports.InvalidStudentClassError, calls, commits };
}

const existing = setup();
await existing.update("school-a", "student", { classId: " class-a ", rollNumber: " 10 " });
assert.equal(existing.calls[0].tenantId, "school-a");
assert.equal(existing.commits[1][1].data.classId, "class-a");
assert.equal(existing.commits[1][1].data.rollNumber, "10");

const newProfile = setup({ profile: false });
await newProfile.update("school-a", "student", { classId: "class-a" });
assert.equal(newProfile.commits[1][0], "profile create");
assert.equal(newProfile.commits[1][1].data.tenantId, "school-a");

const unselected = setup();
await unselected.update("school-a", "student", { classId: "", rollNumber: "12" });
assert.equal(unselected.calls.length, 0);
assert.ok(!("classId" in unselected.commits[1][1].data));
assert.equal(unselected.commits[1][1].data.rollNumber, "12");

const unavailable = setup();
await assert.rejects(unavailable.update("school-a", "student", { classId: "unavailable-class", fullName: "Student" }), unavailable.InvalidClass);
assert.equal(unavailable.commits.length, 0);

const retry = setup({ failProfile: true });
await assert.rejects(retry.update("school-a", "student", { classId: "class-a", fullName: "Student" }), /profile write failed/);
assert.equal(retry.commits.length, 0);

const teacher = setup({ userType: "teacher", profile: false });
await teacher.update("school-a", "teacher", { fullName: "Updated teacher" });
assert.equal(teacher.calls.length, 0);
assert.equal(teacher.commits.length, 1);

console.log("Seniors roster class update regression checks passed.");
