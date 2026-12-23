import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const routes = {
  learn: "loadStudentLearnData",
  progress: "loadStudentProgressData",
  classes: "loadStudentTimetableData",
  timetable: "loadStudentTimetableData",
};

for (const [route, loader] of Object.entries(routes)) {
  const dir = new URL(`../src/app/[tenant]/(seniors)/student/${route}/`, import.meta.url);
  const source = readFileSync(new URL("page.tsx", dir), "utf8");
  assert.doesNotMatch(source, /^["']use client["'];|useSeniorsCachedJson|fetch\(/m);
  if (route === "classes" || route === "timetable") {
    assert.match(readFileSync(new URL("loading.tsx", dir), "utf8"), /SeniorsContentSkeleton/);
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });

  for (const denied of [false, true]) {
    const calls = [];
    const deniedError = new Error("session denied by server loader");
    const exports = {};
    const jsx = (type, props) => ({ type, props });
    const sandbox = {
      exports,
      require(id) {
        if (id === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (id === "react") return { Suspense: "Suspense" };
        if (id === "@/application/seniors/student-server") return {
          [loader]: async (...args) => {
            calls.push(args);
            if (denied) throw deniedError;
            return { periods: ["period"], subjects: ["subject"], student: { fullName: "Demo" }, report: { quizAverage: 42 } };
          },
        };
        if (id.endsWith("SeniorsRouteClients") || id === "./RouteClient" || id.endsWith("SeniorsContentSkeleton")) {
          return new Proxy({}, { get: (_target, name) => String(name) });
        }
        throw new Error(`Unexpected import on ${route}: ${id}`);
      },
    };
    vm.runInNewContext(outputText, sandbox);
    assert.equal(exports.dynamic, "force-dynamic");
    const render = exports.default({ params: Promise.resolve({ tenant: "fake-school" }) });
    if (denied) {
      await assert.rejects(render, (error) => error === deniedError);
    } else {
      const node = await render;
      if (route === "learn") {
        assert.equal(node.props.children.props.subjects[0], "subject");
        assert.equal(node.props.children.props.student.fullName, "Demo");
      } else if (route === "progress") {
        assert.equal(node.props.subjects[0], "subject");
        assert.equal(node.props.report.quizAverage, 42);
      } else {
        assert.equal(node.props.data.periods[0], "period");
      }
    }
    assert.deepEqual(calls, [["fake-school"]], `${route} resolves the current tenant once`);
  }
}

console.log("PASS: Learn, Progress, Classes and Timetable render authenticated server data without a client fetch; loader denials propagate.");
