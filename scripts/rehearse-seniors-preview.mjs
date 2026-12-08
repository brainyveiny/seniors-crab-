/**
 * Fake-school Preview Rehearsal (Teacher -> Student -> Grading E2E via HTTP).
 *
 * Uses `vercel curl` when `--deployment <url>` is passed (defaulting to protected
 * Vercel Preview), or direct `fetch` when `LOCAL_BASE_URL=http://127.0.0.1:...`
 * is passed. Never modifies `.env` or touches Production.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const deploymentIdx = process.argv.indexOf("--deployment");
const deploymentUrl = deploymentIdx >= 0 ? process.argv[deploymentIdx + 1] : "";
const localBase = (process.env.LOCAL_BASE_URL || "").trim().replace(/\/$/, "");

if (!deploymentUrl && !localBase) {
  throw new Error("Pass `--deployment <preview-url>` or set LOCAL_BASE_URL.");
}

function parseRawHttp(raw) {
  const normalized = raw.replace(/\r\n/g, "\n");
  const blocks = [];
  let cursor = 0;
  while (normalized.startsWith("HTTP/", cursor)) {
    const sep = normalized.indexOf("\n\n", cursor);
    if (sep === -1) break;
    const headerBlock = normalized.slice(cursor, sep);
    cursor = sep + 2;
    blocks.push(headerBlock);
  }
  const lastHeaders = blocks[blocks.length - 1] || "";
  const lines = lastHeaders.split("\n");
  const statusLine = lines[0] || "";
  const statusMatch = statusLine.match(/^HTTP\/\S+\s+(\d{3})/);
  const status = statusMatch ? Number(statusMatch[1]) : 0;
  const setCookies = [];
  const responseHeaders = new Headers();
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    if (line.slice(0, colon).trim().toLowerCase() === "set-cookie") {
      setCookies.push(line.slice(colon + 1).trim());
    } else {
      responseHeaders.append(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
    }
  }
  const body = normalized.slice(cursor);
  return { status, setCookies, body, headers: responseHeaders };
}

function updateCookieJar(jar, setCookies) {
  for (const raw of setCookies) {
    const pair = raw.split(";")[0];
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (!val || /max-age=0/i.test(raw)) {
      jar.delete(name);
    } else {
      jar.set(name, val);
    }
  }
}

function formatCookieHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function httpCall(jar, method, reqPath, { body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  let requestBody;
  if (body instanceof FormData) {
    const form = new Response(body);
    reqHeaders["content-type"] = form.headers.get("content-type");
    requestBody = Buffer.from(await form.arrayBuffer());
  } else if (body !== undefined) {
    requestBody = JSON.stringify(body);
  }
  if (body !== undefined && !reqHeaders["content-type"]) {
    reqHeaders["content-type"] = "application/json";
  }
  if (jar && jar.size > 0) {
    reqHeaders.cookie = formatCookieHeader(jar);
  }

  if (localBase) {
    const res = await fetch(`${localBase}${reqPath}`, {
      method,
      headers: reqHeaders,
      body: requestBody,
      redirect: "manual",
      signal: AbortSignal.timeout(45_000),
    });
    const setCookies =
      typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    if (jar) updateCookieJar(jar, setCookies);
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON response (e.g. HTML SSR page)
    }
    return { status: res.status, text, json, headers: res.headers };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "seniors-curl-"));
  const cfgPath = path.join(tmpDir, "curl.cfg").replace(/\\/g, "/");
  try {
    const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const cfgLines = [`request = "${esc(method)}"`];
    cfgLines.push("max-time = 45");
    for (const [k, v] of Object.entries(reqHeaders)) {
      cfgLines.push(`header = "${esc(`${k}: ${v}`)}"`);
    }
    if (body !== undefined) {
      const bodyPath = path.join(tmpDir, "body.json").replace(/\\/g, "/");
      fs.writeFileSync(bodyPath, requestBody);
      cfgLines.push(`data-binary = "@${esc(bodyPath)}"`);
    }
    fs.writeFileSync(cfgPath, cfgLines.join("\n"), "utf8");

    const args = [
      "vercel",
      "curl",
      reqPath,
      "--deployment",
      deploymentUrl,
      "--",
      "--silent",
      "--show-error",
      "--include",
      "--config",
      cfgPath,
    ];
    const cli = process.env.SENIORS_VERCEL_CLI_JS?.trim() ||
      (process.platform === "win32" && process.env.APPDATA
        ? path.join(process.env.APPDATA, "npm", "node_modules", "vercel", "dist", "index.js") : "");
    if (process.platform === "win32" && (!cli || !fs.existsSync(cli))) {
      throw new Error("Set SENIORS_VERCEL_CLI_JS to the installed Vercel CLI JavaScript entry point.");
    }
    const stdout = execFileSync(cli ? process.execPath : "npx",
      cli ? [cli, ...args.slice(1)] : args, {
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024,
        timeout: 60_000,
      });
    const parsed = parseRawHttp(stdout);
    if (jar) updateCookieJar(jar, parsed.setCookies);
    let json = null;
    try {
      json = JSON.parse(parsed.body);
    } catch {
      // non-JSON response
    }
    return { status: parsed.status, text: parsed.body, json, headers: parsed.headers };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

if (Boolean(deploymentUrl) === Boolean(localBase)) throw new Error("Choose one rehearsal target.");
if (localBase && !/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(localBase)) throw new Error("Local target must be loopback.");
if (deploymentUrl && !/^https:\/\/seniors-crab-[a-z0-9]+-vamshis-projects-969ab1a5\.vercel\.app$/.test(deploymentUrl)) {
  throw new Error("Use a Seniors Vercel Preview deployment URL, not a production alias.");
}
const token = process.env.SENIORS_STAGING_REHEARSAL_TOKEN?.trim() ?? "";
if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Set SENIORS_STAGING_REHEARSAL_TOKEN securely before running.");
const STAGING_HEADERS = { "x-seniors-rehearsal-token": token };
let seededSlug = "";

if (process.argv.includes("--pilot-check") && process.argv.includes("--wellness-check")) {
  throw new Error("Run --pilot-check and --wellness-check separately so both rehearsals are verified.");
}

try {
  // 1. Health check
  const health = await httpCall(null, "GET", "/api/health");
  assert.equal(health.status, 200, "/api/health must return 200");
  assert.equal(health.json?.status, "ok");
  console.log("✔ /api/health returned ok");

  // 2. Seed synthetic school via staging-only endpoint
  const seed = await httpCall(null, "POST", "/api/seniors/staging-seed", {
    headers: STAGING_HEADERS,
  });
  assert.equal(seed.status, 200, `Expected 200 from staging-seed, got ${seed.status}: ${seed.text}`);
  assert.equal(seed.json?.ok, true);
  seededSlug = seed.json.tenantSlug;
  const { classId, topicId, topicSlug, teacher, student } = seed.json;
  assert.ok(seededSlug && classId && topicId && topicSlug && teacher?.email && student?.email);
  console.log(`✔ Seeded synthetic school ${seededSlug}`);

  if (process.argv.includes("--wellness-check")) {
    const base = "/api/tenants/" + seededSlug + "/seniors";
    const resources = await httpCall(null, "GET", base + "/student/wellbeing/support");
    assert.equal(resources.status, 200);
    assert.equal(resources.json?.mode, "resources");
    assert.equal(resources.json?.monitored, false);
    const studentJar = new Map();
    const teacherJar = new Map();
    for (const [role, fixture, jar] of [["student", student, studentJar], ["teacher", teacher, teacherJar]]) {
      const login = await httpCall(jar, "POST", "/api/auth/seniors/login", {
        body: { tenant: seededSlug, email: fixture.email, password: fixture.password, role },
      });
      assert.equal(login.status, 200, "Fake " + role + " sign-in failed");
    }
    const topicHelp = await httpCall(studentJar, "POST", base + "/ai/doubts", {
      body: { topicId, question: "Can you explain the lesson on photosynthesis?" },
    });
    assert.equal(topicHelp.status, 200, "Expected note-missing fallback in draft-only lesson");
    assert.equal(topicHelp.json?.usedTeacherNotes, false);
    const before = await httpCall(teacherJar, "GET", base + "/wellbeing-triage");
    assert.equal(before.status, 200);
    assert.equal(before.json?.alerts?.length, 0);
    const privateMood = await httpCall(studentJar, "POST", base + "/student/wellbeing", { body: { mood: "stressed" } });
    assert.equal(privateMood.status, 200, "Private check-in failed");
    const stillPrivate = await httpCall(teacherJar, "GET", base + "/wellbeing-triage");
    assert.equal(stillPrivate.status, 200);
    assert.equal(stillPrivate.json?.alerts?.length, 0, "A private check-in was visible to staff");
    const shared = await httpCall(studentJar, "POST", base + "/student/wellbeing", { body: { mood: "stressed", shareWithSchool: true } });
    assert.equal(shared.status, 200, "Shared check-in failed");
    const visible = await httpCall(teacherJar, "GET", base + "/wellbeing-triage");
    assert.equal(visible.status, 200);
    assert.deepEqual(visible.json?.alerts?.map((row) => row.id), [shared.json?.entry?.id]);
    assert.ok(!Object.hasOwn(visible.json.alerts[0], "note"), "Staff received a wellbeing note");
    console.log("Verified offline resources, no-notes doubt fallback, and opt-in staff visibility");
  } else {
    // 3. Teacher login
    const teacherJar = new Map();
    const tchLogin = await httpCall(teacherJar, "POST", "/api/auth/seniors/login", {
      body: {
        tenant: seededSlug,
        email: teacher.email,
        password: teacher.password,
        role: "teacher",
      },
    });
    assert.equal(tchLogin.status, 200, `Teacher login failed: ${tchLogin.text}`);
    assert.ok(teacherJar.has("th_teacher_session"), "Teacher session cookie missing");

    // 4. Teacher edits draft & publishes lesson
    const publishedExplanation =
      "Leaves convert light energy into chemical energy during photosynthesis.";
    const draftPatch = await httpCall(
      teacherJar,
      "PATCH",
      `/api/tenants/${seededSlug}/seniors/topics/${topicId}`,
      {
        body: {
          action: "update-draft",
          learningObjective: "Explain light reactions in chloroplasts cleanly.",
          teacherExplanation: publishedExplanation,
          contentStatus: "complete",
        },
      },
    );
    assert.equal(draftPatch.status, 200, `Draft update failed: ${draftPatch.text}`);

    const pubRes = await httpCall(
      teacherJar,
      "POST",
      `/api/tenants/${seededSlug}/seniors/topics/${topicId}/publish`,
    );
    assert.equal(pubRes.status, 200, `Topic publish failed: ${pubRes.text}`);
    console.log("✔ Teacher published lesson cleanly");

    // 5. Teacher creates worksheet assignment
    const dueAt = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString();
    const asgRes = await httpCall(
      teacherJar,
      "POST",
      `/api/tenants/${seededSlug}/seniors/assignments`,
      {
        body: {
          title: "Leaf structure preview worksheet",
          description: "Summarize chlorophyll role cleanly.",
          subjectName: "Science",
          chapterName: "Life Processes",
          dueAt,
          questionCount: 2,
          targetClassId: classId,
          topicIds: [topicId],
        },
      },
    );
    assert.equal(asgRes.status, 201, `Create assignment failed: ${asgRes.text}`);
    const assignmentId = asgRes.json?.assignment?.id;
    assert.ok(assignmentId, "Assignment ID missing");

    // 6. Student login, read published lesson & submit worksheet
    const studentJar = new Map();
    const stuLogin = await httpCall(studentJar, "POST", "/api/auth/seniors/login", {
      body: {
        tenant: seededSlug,
        email: student.email,
        password: student.password,
        role: "student",
      },
    });
    assert.equal(stuLogin.status, 200, `Student login failed: ${stuLogin.text}`);
    assert.ok(studentJar.has("th_student_session"), "Student session cookie missing");
    const studentSessionPath = "/api/auth/student/session?tenant=" + encodeURIComponent(seededSlug);
    const signedIn = await httpCall(studentJar, "GET", studentSessionPath);
    assert.equal(signedIn.status, 200);
    assert.equal(signedIn.json?.session?.email, student.email);
    assert.match(signedIn.headers.get("cache-control") ?? "", /no-store/);
    const studentBase = "/api/tenants/" + seededSlug + "/seniors";
    const progress = await httpCall(studentJar, "POST", studentBase + "/progress", {
      body: { topicId, progressPercent: 50 },
    });
    assert.equal(progress.status, 200, "Assigned lesson progress was not saved");
    assert.equal(progress.json?.progress?.progressPercent, 50);
    const star = await httpCall(studentJar, "POST", studentBase + "/student/topics/star", {
      body: { topicId, isStarred: true },
    });
    assert.equal(star.status, 200, "Assigned lesson could not be starred");
    const starred = await httpCall(studentJar, "GET", studentBase + "/student/topics/star");
    assert.ok(starred.json?.starredTopicIds?.includes(topicId), "Assigned lesson star was not saved");

    const topicView = await httpCall(
      studentJar,
      "GET",
      `/api/tenants/${seededSlug}/seniors/student/topic/${topicSlug}`,
    );
    assert.equal(topicView.status, 200, `Student topic read failed: ${topicView.text}`);
    assert.ok(
      topicView.text.includes("Leaves convert light energy into chemical energy"),
      "Student topic read did not include published explanation",
    );

    const file = new FormData();
    file.set("file", new Blob([Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=",
      "base64",
    )], { type: "image/png" }), "fake-worksheet.png");
    const mediaBase = "/api/tenants/" + seededSlug + "/seniors/media/";
    const uploaded = await httpCall(studentJar, "POST", mediaBase + "upload", { body: file });
    assert.equal(uploaded.status, 200, "Synthetic worksheet upload failed");
    assert.equal(uploaded.json?.storage, "db", "Expected private database storage");
    const mediaUrl = uploaded.json?.url;
    assert.ok(typeof mediaUrl === "string" && mediaUrl.startsWith(mediaBase), "Expected private worksheet URL");
    for (const [role, jar] of [["Student", studentJar], ["Assigned teacher", teacherJar]]) {
      const media = await httpCall(jar, "GET", mediaUrl);
      assert.equal(media.status, 200, role + " could not open the synthetic worksheet");
      assert.equal(media.headers.get("content-type"), "image/png");
      assert.match(media.headers.get("cache-control") ?? "", /no-store/);
    }

    const subRes = await httpCall(
      studentJar,
      "POST",
      `/api/tenants/${seededSlug}/seniors/homework`,
      {
        body: {
          assignmentId,
          answerText: "Chlorophyll absorbs sunlight inside thylakoid membranes.",
          attachmentUrls: [mediaUrl],
        },
      },
    );
    assert.equal(subRes.status, 200, `Homework submit failed: ${subRes.text}`);
    const submissionId = subRes.json?.submission?.id;
    assert.ok(submissionId, "Submission ID missing");
    console.log("✔ Student viewed published lesson and submitted worksheet");

    // 7. Teacher views submissions and grades worksheet
    const tchList = await httpCall(
      teacherJar,
      "GET",
      `/api/tenants/${seededSlug}/seniors/assignments`,
    );
    assert.equal(tchList.status, 200);
    assert.ok(tchList.text.includes(submissionId), "Teacher assignment list missing submission");

    const expectedFeedback = "Clear and accurate explanation verified in rehearsal.";
    const gradeRes = await httpCall(
      teacherJar,
      "POST",
      `/api/tenants/${seededSlug}/seniors/assignments`,
      {
        body: {
          action: "grade",
          submissionId,
          score: 9,
          feedback: expectedFeedback,
        },
      },
    );
    assert.equal(gradeRes.status, 200, `Grading failed: ${gradeRes.text}`);
    assert.equal(gradeRes.json?.submission?.status, "graded");

    // 8. Student sees teacher's grade and feedback (API + SSR page)
    const stuHw = await httpCall(
      studentJar,
      "GET",
      `/api/tenants/${seededSlug}/seniors/homework?id=${encodeURIComponent(assignmentId)}`,
    );
    assert.equal(stuHw.status, 200, `Student homework detail failed: ${stuHw.text}`);
    assert.equal(stuHw.json?.assignment?.submissionStatus, "graded");
    assert.equal(stuHw.json?.assignment?.score, 9);
    assert.equal(stuHw.json?.assignment?.feedback, expectedFeedback);

    const stuSsr = await httpCall(
      studentJar,
      "GET",
      `/${seededSlug}/student/homework/${assignmentId}`,
    );
    assert.equal(stuSsr.status, 200, `Student homework SSR route returned ${stuSsr.status}`);
    const rendered = stuSsr.text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<!--[^]*?-->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    assert.ok(rendered.includes(expectedFeedback), "Teacher feedback is absent from the rendered homework page");
    assert.match(rendered, /(?:Final )?Score:\s*9\b/, "Grade is absent from the rendered homework page");
    console.log("Student grade (9) and feedback verified in both API and rendered homework HTML");
    if (process.argv.includes("--pilot-check")) {
      const { admin, unassignedTeacher } = seed.json;
      for (const [role, fixture, jar] of [["school-admin", admin, new Map()], ["teacher", unassignedTeacher, new Map()]]) {
        const res = await httpCall(jar, "POST", "/api/auth/seniors/login", {
          body: { tenant: seededSlug, role, email: fixture.email, password: fixture.password },
        });
        assert.equal(res.status, 200, "Fake fixture sign-in failed: " + role);
        if (role === "teacher") {
          const assignments = await httpCall(jar, "GET", studentBase + "/assignments");
          assert.equal(assignments.status, 200);
          assert.deepEqual(assignments.json?.assignments, [], "Unassigned teacher should see no assignments");
          continue;
        }
        const suspend = await httpCall(jar, "POST", studentBase + "/admin", {
          body: { action: "suspend-user", userId: student.id, reason: "Staging rehearsal" },
        });
        assert.equal(suspend.status, 200, "Admin suspension failed");
        const suspended = await httpCall(studentJar, "GET", studentSessionPath);
        assert.equal(suspended.json?.session, null);
        const restore = await httpCall(jar, "POST", studentBase + "/admin", {
          body: { action: "reactivate-user", userId: student.id },
        });
        assert.equal(restore.status, 200, "Admin reactivation failed");
        const login = await httpCall(studentJar, "POST", "/api/auth/seniors/login", {
          body: { tenant: seededSlug, role: "student", email: student.email, password: student.password },
        });
        assert.equal(login.status, 200, "Reactivated fake student could not sign in");
        const reset = await httpCall(jar, "POST", studentBase + "/admin", {
          body: { action: "reset-credentials", userId: student.id },
        });
        assert.equal(reset.status, 200, "Admin credential reset failed");
        assert.match(reset.headers.get("cache-control") ?? "", /no-store/);
        const token = new URL(reset.json?.invite?.url).searchParams.get("token");
        assert.ok(token, "Expected replacement activation link");
        const activate = await httpCall(studentJar, "POST", "/api/auth/seniors/activate-invite", {
          body: { token, password: "fixture-" + crypto.randomUUID() },
        });
        assert.equal(activate.status, 200, "Fake student reset confirmation failed");
      }
      console.log("Verified student suspension, reactivation and credential reset, and empty unassigned-teacher list");
    }

    const logout = await httpCall(studentJar, "POST", "/api/auth/seniors/logout", { body: { role: "student" } });
    assert.equal(logout.status, 200);
    const signedOut = await httpCall(studentJar, "GET", studentSessionPath);
    assert.equal(signedOut.status, 200);
    assert.equal(signedOut.json?.session, null);
    console.log("Student sign-in, lesson progress, starring and sign-out passed");
  }


} finally {
  if (seededSlug) {
    const delRes = await httpCall(
      null, "DELETE",
      "/api/seniors/staging-seed?slug=" + encodeURIComponent(seededSlug),
      { headers: STAGING_HEADERS },
    );
    assert.equal(delRes.status, 200, "Synthetic school cleanup failed: " + delRes.status);
    assert.equal(delRes.json?.deletedSlug, seededSlug, "Synthetic school cleanup not confirmed");
    console.log("Cleaned up synthetic school " + seededSlug);
  }
}
console.log(process.argv.includes("--wellness-check") ? "PREVIEW DOUBT & WELLNESS REHEARSAL PASSED!" : "PREVIEW TEACHER -> STUDENT -> GRADING REHEARSAL PASSED!");
