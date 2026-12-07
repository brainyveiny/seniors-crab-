import assert from "node:assert/strict";
import { createInterface } from "node:readline/promises";
import { createRequire } from "node:module";

export async function verifyPitchBrowser({ base, topicSlug, topicTitle, worksheetTitle, assignmentId, teacherJar, studentJar, adminJar, schoolSlug, secondSchool }) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PITCH_PLAYWRIGHT || "playwright-core");
  const browser = await chromium.launch({
    executablePath: process.env.PITCH_CHROME,
    headless: process.env.PITCH_SHOW !== "1",
    args: ["--disable-background-networking", "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"],
  });
  const origin = new URL(base).origin;
  async function rolePage(jar) {
    const context = await browser.newContext();
    await context.route("**/*", route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      return route.abort();
    });
    await context.addCookies([...jar.map].map(([name, value]) => ({ name, value, url: origin })));
    return context.newPage();
  }
  try {
    const teacher = await rolePage(teacherJar);
    const student = await rolePage(studentJar);
    async function open(page, path) {
      const response = await page.goto(origin + path);
      assert.equal(response?.status(), 200, path);
    }
    const topic = "/seniors/student/learn/" + encodeURIComponent(topicSlug);
    await open(teacher, "/seniors/teacher/topics/" + encodeURIComponent(topicSlug) + "/preview");
    await teacher.getByRole("heading", { name: "6.2 · " + topicTitle, exact: true }).waitFor();
    console.log("Teacher preview visibly rendered the exact topic.");
    await open(student, topic);
    await student.getByRole("heading", { name: "6.2 · " + topicTitle, exact: true }).waitFor();
    console.log("Student lesson visibly rendered the exact published topic.");
    await open(student, "/seniors/student/homework");
    await student.getByRole("tab", { name: /^Graded\b/i }).click();
    await student.getByText(worksheetTitle, { exact: true }).first().waitFor();
    const evaluation = student.locator('a[href$="/student/homework/' + assignmentId + '"]').first();
    await evaluation.click();
    await student.getByText(worksheetTitle, { exact: true }).first().waitFor();
    await student.getByText("Clear and accurate. Add a labelled diagram next time.", { exact: true }).first().waitFor();
    console.log("Student Graded list and evaluation visibly rendered the exact worksheet and teacher feedback.");
    if (adminJar && secondSchool?.jar) {
      const roster = await rolePage(adminJar);
      await open(roster, "/" + schoolSlug + "/school-admin/students");
      const pager = roster.getByRole("navigation", { name: "Student roster pages" });
      await pager.getByText(/Page 1 of/).waitFor();
      if (process.env.PITCH_PROFILE_ROSTER === "1") {
        await pager.getByRole("button", { name: "Next" }).click();
        await pager.getByText(/Page 2 of/).waitFor();
        await pager.getByRole("button", { name: "Previous" }).click();
        await pager.getByText(/Page 1 of/).waitFor();
        console.log("Chrome paged the student roster forwards and backwards.");
      }
      const browserContext = roster.context();
      const signedOut = await roster.request.post(origin + "/api/auth/seniors/logout");
      assert.equal(signedOut.status(), 200);
      await browserContext.addCookies([...secondSchool.jar.map].map(([name, value]) =>
        ({ name, value, url: origin })));
      await open(roster, "/" + secondSchool.slug + "/school-admin/students");
      await roster.getByText(secondSchool.studentName, { exact: true }).waitFor();
      const legacy = await roster.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage))
        .filter((key) => /^seniors-(?:portal-json|teacher-portal)/.test(key)));
      assert.deepEqual(legacy, [], "No school portal payloads should persist in browser storage");
      console.log("Same Chrome context switched schools without persistent portal data.");
      await roster.close();
    }
    if (process.env.PITCH_SHOW === "1") {
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      try { await terminal.question("Press Enter to close the rehearsal. "); } finally { terminal.close(); }
    }
  } finally {
    await browser.close();
  }
}
