/**
 * Integration test: multi-parent data isolation (SEC-01 / BUG-01 / TASK-P0-1).
 *
 * Runs against a running Seniors server with seeded demo data. Signs in as two
 * different parents (same browser-like cookie jar, sequentially - the exact
 * reproduction from the audit) and verifies that:
 *   1. each parent only ever receives their own linked children,
 *   2. passing another family's child id in ?child= is ignored by the server,
 *   3. every login rotates the readable `seniors_viewer` cache-scope cookie, so
 *      client caches from the previous account are discarded.
 *
 * Usage:
 *   SENIORS_BASE_URL=http://127.0.0.1:3000 \
 *   SENIORS_TENANT=greenfield \
 *   SENIORS_PARENT_A=parent1@greenfield.edu SENIORS_PARENT_B=parent2@greenfield.edu \
 *   SENIORS_PARENT_PASSWORD=demo1234 \
 *   npm run test:seniors:isolation
 */
import assert from "node:assert/strict";

const BASE = (process.env.SENIORS_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const TENANT = process.env.SENIORS_TENANT || "greenfield";
const PARENT_A = process.env.SENIORS_PARENT_A || `parent1@${TENANT}.edu`;
const PARENT_B = process.env.SENIORS_PARENT_B || `parent2@${TENANT}.edu`;
const PASSWORD = process.env.SENIORS_PARENT_PASSWORD || "demo1234";

const jar = new Map();

function storeCookies(res) {
  const lines = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const line of lines) {
    const [pair] = line.split(";");
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!value || /Max-Age=0/i.test(line) || /Expires=Thu, 01 Jan 1970/i.test(line)) jar.delete(name);
    else jar.set(name, value);
  }
}

async function call(method, path, json) {
  const headers = { Accept: "application/json" };
  if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  if (json !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: json === undefined ? undefined : JSON.stringify(json),
    redirect: "manual",
  });
  storeCookies(res);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

async function loginParent(email) {
  const res = await call("POST", "/api/auth/seniors/login", {
    email,
    password: PASSWORD,
    tenant: TENANT,
    role: "parent",
  });
  assert.equal(res.status, 200, `login ${email}: ${JSON.stringify(res.body)}`);
  const viewer = jar.get("seniors_viewer");
  assert.ok(viewer, `login ${email} must set the seniors_viewer cache-scope cookie`);
  return viewer;
}

async function dashboard(child) {
  const q = child ? `&child=${encodeURIComponent(child)}` : "";
  const res = await call(
    "GET",
    `/api/tenants/${encodeURIComponent(TENANT)}/seniors/parent/page?view=dashboard${q}`,
  );
  assert.equal(res.status, 200, `dashboard: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

async function main() {
  console.log(`Parent isolation test against ${BASE} (tenant ${TENANT})`);

  const viewerA = await loginParent(PARENT_A);
  const dashA = await dashboard();
  const childrenA = new Set(dashA.children.map((c) => c.id));
  assert.ok(childrenA.size > 0, `${PARENT_A} should have at least one linked child`);
  assert.ok(childrenA.has(dashA.activeChildId), "parent A active child must be own child");
  console.log(`  ✓ ${PARENT_A} sees only: ${dashA.children.map((c) => c.name).join(", ")}`);

  await call("POST", "/api/auth/seniors/logout", { role: "parent" });
  const viewerB = await loginParent(PARENT_B);
  assert.notEqual(viewerA, viewerB, "viewer cache scope must rotate between accounts");
  console.log("  ✓ cache-scope cookie rotated between accounts");

  const dashB = await dashboard();
  const childrenB = new Set(dashB.children.map((c) => c.id));
  assert.ok(childrenB.size > 0, `${PARENT_B} should have at least one linked child`);
  for (const id of childrenB) {
    assert.ok(!childrenA.has(id) || process.env.SENIORS_SHARED_CHILD === "1", "parents must not share children");
  }
  assert.ok(childrenB.has(dashB.activeChildId), "parent B active child must be own child");
  console.log(`  ✓ ${PARENT_B} sees only: ${dashB.children.map((c) => c.name).join(", ")}`);

  // Tampering: ask for parent A's child while signed in as parent B.
  const foreignChild = [...childrenA].find((id) => !childrenB.has(id));
  if (foreignChild) {
    const tampered = await dashboard(foreignChild);
    assert.notEqual(tampered.activeChildId, foreignChild, "server must ignore foreign ?child= ids");
    assert.ok(childrenB.has(tampered.activeChildId), "tampered request falls back to own child");
    for (const view of ["homework", "test-results", "attendance", "profile"]) {
      const res = await call(
        "GET",
        `/api/tenants/${encodeURIComponent(TENANT)}/seniors/parent/page?view=${view}&child=${encodeURIComponent(foreignChild)}`,
      );
      assert.equal(res.status, 200, `${view}: ${JSON.stringify(res.body)}`);
      assert.notEqual(res.body.data.activeChildId, foreignChild, `${view} must ignore foreign child id`);
    }
    console.log("  ✓ foreign ?child= ids are ignored on dashboard and section views");
  }

  console.log("\nAll parent isolation checks passed.");
}

main().catch((error) => {
  console.error("\n✗ Parent isolation test failed:", error.message);
  process.exit(1);
});
