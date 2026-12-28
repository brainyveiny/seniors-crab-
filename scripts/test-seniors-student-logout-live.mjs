// Run only against a locally seeded, isolated test database and local server.
// The two sign-ins use the same synthetic account, with separate cookie jars.
import assert from "node:assert/strict";
const base = process.env.SENIORS_TEST_BASE_URL || "http://127.0.0.1:3107";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB, "1");
assert.match(process.env.DATABASE_URL || "", /^postgresql:\/\/[^@]+@127\.0\.0\.1:/);
const slug = "greenfield-cloud-qa";
const endpoint = `/api/tenants/${slug}/seniors/student/page?view=home-essentials`;
async function login() {
  const response = await fetch(base + "/api/auth/seniors/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `student1@${slug}.edu`, password: "demo1234", role: "student", tenant: slug }),
  });
  assert.equal(response.status, 200);
  const session = response.headers.getSetCookie().find(x => x.startsWith("th_student_session="));
  assert.ok(session, "Student cookie returned");
  return session.split(";")[0];
}
async function get(cookie, path = endpoint) {
  return fetch(base + path, { headers: { Cookie: cookie }, redirect: "manual" });
}
const [a, b] = await Promise.all([login(), login()]);
assert.notEqual(a, b, "Parallel sign-ins get unique session identities");
assert.equal((await get(a)).status, 200);
assert.equal((await get(b)).status, 200);
const logout = await fetch(base + "/api/auth/seniors/logout", {
  method: "POST", headers: { Cookie: a, "Content-Type": "application/json" },
  body: JSON.stringify({ role: "student" }),
});
assert.equal(logout.status, 200);
assert.equal((await get(a)).status, 401, "Copied logged-out token denied");
assert.equal((await get(b)).status, 200, "Other device remains signed in");
const page = await get(a, `/${slug}/student/home`);
assert.ok([302, 303, 307, 308].includes(page.status), "SSR page redirects revoked device");
assert.match(page.headers.get("location") || "", /login/);
const again = await fetch(base + "/api/auth/seniors/logout", {
  method: "POST", headers: { Cookie: a, "Content-Type": "application/json" },
  body: JSON.stringify({ role: "student" }),
});
assert.equal(again.status, 200, "Logout repeat is idempotent");
const manifest = await fetch(base + "/manifest.webmanifest");
assert.equal(manifest.status, 200);
const m = await manifest.json();
assert.equal(m.display, "standalone");
for (const icon of m.icons) {
  const r = await fetch(base + icon.src);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /image\/png/);
  const bytes = Buffer.from(await r.arrayBuffer());
  const [w, h] = icon.sizes.split("x").map(Number);
  assert.equal(bytes.readUInt32BE(16), w);
  assert.equal(bytes.readUInt32BE(20), h);
}
const sw = await fetch(base + "/sw.js");
assert.equal(sw.status, 200);
assert.match(sw.headers.get("cache-control"), /no-store/);
assert.doesNotMatch(await sw.text(), /caches\.open|cache\.put/);
console.log("PASS: parallel login, replay denial, SSR denial, other device, idempotence, manifest and icons, privacy-safe worker");
