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
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    if (line.slice(0, colon).trim().toLowerCase() === "set-cookie") {
      setCookies.push(line.slice(colon + 1).trim());
    }
  }
  const body = normalized.slice(cursor);
  return { status, setCookies, body };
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
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "manual",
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
    return { status: res.status, text, json };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "seniors-curl-"));
  const cfgPath = path.join(tmpDir, "curl.cfg").replace(/\\/g, "/");
  try {
    const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const cfgLines = [`request = "${esc(method)}"`];
    for (const [k, v] of Object.entries(reqHeaders)) {
      cfgLines.push(`header = "${esc(`${k}: ${v}`)}"`);
    }
    if (body !== undefined) {
      const bodyPath = path.join(tmpDir, "body.json").replace(/\\/g, "/");
      fs.writeFileSync(bodyPath, JSON.stringify(body), "utf8");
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
    const stdout = execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", args, {
      encoding: "utf8",
      shell: process.platform === "win32",
      maxBuffer: 10 * 1024 * 1024,
    });
    const parsed = parseRawHttp(stdout);
    if (jar) updateCookieJar(jar, parsed.setCookies);
    let json = null;
    try {
      json = JSON.parse(parsed.body);
    } catch {
      // non-JSON response
    }
    return { status: parsed.status, text: parsed.body, json };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const STAGING_HEADERS = { "x-staging-rehearsal-seed": "seniors-preview-v1" };
let seededSlug = "";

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

  const subRes = await httpCall(
    studentJar,
    "POST",
    `/api/tenants/${seededSlug}/seniors/homework`,
    {
      body: {
        assignmentId,
        answerText: "Chlorophyll absorbs sunlight inside thylakoid membranes.",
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
  console.log("✔ Student received teacher grade (9) and feedback via API and SSR route");

  console.log("\nPREVIEW TEACHER -> STUDENT -> GRADING REHEARSAL PASSED!");
} finally {
  if (seededSlug) {
    try {
      const delRes = await httpCall(
        null,
        "DELETE",
        `/api/seniors/staging-seed?slug=${encodeURIComponent(seededSlug)}`,
        { headers: STAGING_HEADERS },
      );
      if (delRes.status === 200) {
        console.log(`✔ Cleaned up synthetic school ${seededSlug}`);
      } else {
        console.warn(`⚠ Cleanup returned ${delRes.status}: ${delRes.text}`);
      }
    } catch (cleanupErr) {
      console.warn("⚠ Cleanup error:", cleanupErr instanceof Error ? cleanupErr.message : cleanupErr);
    }
  }
}

