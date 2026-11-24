// scripts/test-seniors-previous-papers.mjs
// Phase 3 — Previous Papers Library acceptance tests
// Run: node scripts/test-seniors-previous-papers.mjs

import http from "http";

const BASE = "http://127.0.0.1:3000";
const TENANT = "riverside-demo";
const STUDENT_EMAIL = "student1@riverside-demo.edu";
const STUDENT_PASS = "demo1234";

let cookieJar = "";
let passed = 0;
let failed = 0;

function assert(label, cond, detail = "") {
  if (cond) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
    failed++;
  }
}

async function fetchJson(path, opts = {}) {
  const url = `${BASE}${path}`;
  const headers = {
    "Content-Type": "application/json",
    ...(cookieJar ? { Cookie: cookieJar } : {}),
    ...(opts.headers ?? {}),
  };
  const res = await fetch(url, { ...opts, headers });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) {
    const cookies = setCookie.split(/,(?=[^ ])/).map((c) => c.split(";")[0].trim());
    const existing = cookieJar ? cookieJar.split("; ") : [];
    for (const c of cookies) {
      const [name] = c.split("=");
      const idx = existing.findIndex((e) => e.startsWith(`${name}=`));
      if (idx >= 0) existing[idx] = c;
      else existing.push(c);
    }
    cookieJar = existing.join("; ");
  }
  const text = await res.text();
  try {
    return { ok: res.ok, status: res.status, body: JSON.parse(text) };
  } catch {
    return { ok: res.ok, status: res.status, body: text };
  }
}

async function login() {
  const res = await fetchJson(`/api/tenants/${TENANT}/seniors/auth/student/login`, {
    method: "POST",
    body: JSON.stringify({ email: STUDENT_EMAIL, password: STUDENT_PASS }),
  });
  return res.ok && res.body?.ok;
}

// ─── Test groups ───────────────────────────────────────────────

async function testPapersListEndpoint() {
  console.log("\n1. Papers list endpoint");

  const res = await fetchJson(`/api/tenants/${TENANT}/seniors/student/papers`);
  assert("Returns 200", res.status === 200, `got ${res.status}`);
  assert("Returns ok:true", res.body?.ok === true);
  assert("Returns data object", typeof res.body?.data === "object");

  const data = res.body?.data;
  if (data) {
    assert("papers is array", Array.isArray(data.papers), `type=${typeof data.papers}`);
    assert("subjects is array", Array.isArray(data.subjects));
    assert("chapters is array", Array.isArray(data.chapters));
    assert("totalCount is number", typeof data.totalCount === "number");
    assert("totalCount matches papers.length", data.totalCount === data.papers.length);

    for (const paper of data.papers) {
      assert(
        `paper ${paper.id} has required fields`,
        paper.id && paper.title && paper.subjectId && paper.chapterId && paper.topicId &&
        paper.format && paper.formatLabel !== undefined,
        JSON.stringify(paper),
      );
      assert(`paper ${paper.id} has no body in list view`, paper.body === undefined);
    }
  }
  return data;
}

async function testPaperDetailEndpoint(papers) {
  console.log("\n2. Paper detail endpoint");

  if (!papers || papers.length === 0) {
    console.log("  — No papers in database, testing 404 for random id");
    const res = await fetchJson(
      `/api/tenants/${TENANT}/seniors/student/papers?contentId=nonexistent-id`,
    );
    assert("404 for missing paper", res.status === 404);
    return;
  }

  const first = papers[0];
  const res = await fetchJson(
    `/api/tenants/${TENANT}/seniors/student/papers?contentId=${encodeURIComponent(first.id)}`,
  );
  assert("Returns 200 for valid id", res.status === 200);
  assert("Returns paper object", typeof res.body?.paper === "object");

  const paper = res.body?.paper;
  if (paper) {
    assert("paper has body field", "body" in paper);
    assert("paper has bodyFormat field", "bodyFormat" in paper);
    assert("paper has subjectName", Boolean(paper.subjectName));
    assert("paper has chapterName", Boolean(paper.chapterName));
    assert("paper ids match", paper.id === first.id);
  }
}

async function testTenantIsolation() {
  console.log("\n3. Tenant isolation");

  // Try accessing with wrong tenant (unauthenticated call)
  const res = await fetchJson(`/api/tenants/nonexistent-tenant-xyz/seniors/student/papers`);
  assert("Rejects unknown tenant (non-200)", res.status !== 200, `got ${res.status}`);
}

async function testContentTypeFiltering() {
  console.log("\n4. Content type filtering");

  // The list endpoint should only return previous_paper items — we cannot directly
  // verify the DB exclusion without a DB client, but we verify the API contract:
  // All returned papers have format set (not undefined/null)
  const res = await fetchJson(`/api/tenants/${TENANT}/seniors/student/papers`);
  if (res.body?.data?.papers) {
    let allValid = true;
    for (const p of res.body.data.papers) {
      if (!["pdf", "html", "markdown", "text", "document", "unavailable"].includes(p.format)) {
        allValid = false;
      }
    }
    assert("All papers have valid format values", allValid);
  } else {
    assert("Endpoint reachable", res.ok, `status=${res.status}`);
  }
}

async function testExamPrepPapersHref() {
  console.log("\n5. papersHref in exam-prep payload");

  const res = await fetchJson(`/api/tenants/${TENANT}/seniors/student/page?view=exam-prep`);
  assert("exam-prep returns 200", res.status === 200, `got ${res.status}`);

  const papersHref = res.body?.data?.papersHref;
  assert(
    "papersHref is student/papers",
    papersHref === "student/papers",
    `got "${papersHref}"`,
  );
}

async function testPaperDetailFor404() {
  console.log("\n6. Paper detail 404 for non-existent id");

  const res = await fetchJson(
    `/api/tenants/${TENANT}/seniors/student/papers?contentId=cm000000000000000000000000`,
  );
  assert("Returns 404 for non-existent id", res.status === 404, `got ${res.status}`);
}

async function testEmptyState() {
  console.log("\n7. Empty state handling");

  const res = await fetchJson(`/api/tenants/${TENANT}/seniors/student/papers`);
  const data = res.body?.data;
  assert("Empty state: totalCount >= 0", typeof data?.totalCount === "number" && data.totalCount >= 0);
  assert("Empty state: papers is array", Array.isArray(data?.papers));
  if (data?.papers?.length === 0) {
    console.log("  → Demo tenant has zero previous papers — empty state is active.");
    assert("Empty state: subjects is empty array", Array.isArray(data.subjects) && data.subjects.length === 0);
    assert("Empty state: chapters is empty array", Array.isArray(data.chapters) && data.chapters.length === 0);
  } else {
    console.log(`  → ${data.papers.length} papers found — not empty.`);
  }
}

// ─── Main ───────────────────────────────────────────────────────

async function main() {
  console.log("Phase 3 — Previous Papers Library: Acceptance Tests");
  console.log("=".repeat(52));

  // Check server is up
  try {
    await fetchJson(`/api/health`);
  } catch {
    // Ignore health check
  }

  const loggedIn = await login();
  if (!loggedIn) {
    console.error("Login failed — is the dev server running on http://127.0.0.1:3000?");
    process.exit(1);
  }
  console.log("✓ Authenticated as student1@riverside-demo.edu");

  const listData = await testPapersListEndpoint();
  await testPaperDetailEndpoint(listData?.papers);
  await testTenantIsolation();
  await testContentTypeFiltering();
  await testExamPrepPapersHref();
  await testPaperDetailFor404();
  await testEmptyState();

  console.log(`\n${"=".repeat(52)}`);
  console.log(`Result: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Uncaught error:", err);
  process.exit(1);
});
