import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = fs.readFileSync("src/app/manifest.ts", "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const module = { exports: {} };
vm.runInNewContext(compiled, { module, exports: module.exports });
const manifest = module.exports.default();
assert.equal(manifest.display, "standalone");
assert.equal(manifest.id, "/seniors");
assert.equal(manifest.start_url, "/seniors");
assert.equal(manifest.orientation, undefined);
for (const icon of manifest.icons) {
  const png = fs.readFileSync(icon.src.startsWith("/pwa-") ? "public" + icon.src : "src/app" + icon.src);
  assert.equal(icon.sizes, png.readUInt32BE(16) + "x" + png.readUInt32BE(20));
}
assert(manifest.icons.some(i => i.sizes === "192x192"));
assert(manifest.icons.some(i => i.sizes === "512x512"));

const events = {};
let networkFails = false;
vm.runInNewContext(fs.readFileSync("public/sw.js", "utf8"), {
  self: { location: { origin: "https://seniors.test" }, addEventListener: (type, handler) => { events[type] = handler; } },
  URL, Response,
  fetch: async () => {
    if (networkFails) throw new Error("offline");
    return new Response("network-only");
  },
  caches: new Proxy({}, { get() { throw new Error("Service worker must not access caches"); } }),
});
for (const request of [
  { url: "https://seniors.test/api/auth/seniors/login", method: "POST", mode: "cors" },
  { url: "https://seniors.test/api/tenants/demo", method: "GET", mode: "cors" },
  { url: "https://other.test/", method: "GET", mode: "navigate" },
]) {
  events.fetch({ request, respondWith() { throw new Error("Service worker must not intercept API or external requests"); } });
}
const navigation = { url: "https://seniors.test/demo/student", method: "GET", mode: "navigate" };
let response;
events.fetch({request: navigation, respondWith(promise) { response = promise; }});
assert.equal(await (await response).text(), "network-only");
networkFails = true;
events.fetch({request: navigation, respondWith(promise) { response = promise; }});
const offline = await response;
assert.equal(offline.status, 503);
assert.equal(offline.headers.get("Cache-Control"), "no-store");
assert.match(await offline.text(), /offline/i);
const landing = fs.readFileSync("public/seniors/framer-landing.html", "utf8");
assert(landing.includes('class="zipply-loading-content"'));
assert(landing.includes('target="_top">Get Started</a>'));
assert(landing.includes('id === "demo-booking"'));
for (const field of ["school", "contact", "email", "phone", "message"]) {
  assert(new RegExp('name="' + field + '"[^>]*aria-label').test(landing), field + " label");
}
for (const match of landing.matchAll(/<script[^>]*id="zipply-[^"]+"[^>]*>([\s\S]*?)<\/script>/g)) {
  new vm.Script(match[1]);
}
console.log("PASS: install manifest, icon sizes, network-only service worker, landing fallback and enquiry labels.");
