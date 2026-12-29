import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const base = new URL(process.env.BASE_URL || "");
const database = new URL(process.env.DATABASE_URL || "");
const local = (host) => ["127.0.0.1", "localhost"].includes(host);
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB, "1");
assert.ok(local(base.hostname) && local(database.hostname), "Only a disposable loopback fixture is allowed");
for (const name of ["SENIORS_MESSAGES_RELEASE_APPROVED", "SENIORS_MESSAGES_POLICY_ENABLED", "SENIORS_MATRIX_GATEWAY_ENABLED", "SENIORS_ENABLE_SCHEDULED_MATERIALS", "NEXT_PUBLIC_SENIORS_ENABLE_SCHEDULED_MATERIALS"]) {
  assert.ok(!["1","true"].includes(process.env[name]), `Expected disabled release gate: ${name}`);
}
// This existing seed is deliberately invoked only against the disposable CI database.
execFileSync(process.execPath, ["scripts/seed-seniors-full-panel.mjs", "riverside-demo"], { stdio: "ignore" });
const { chromium } = createRequire(import.meta.url)(process.env.PITCH_PLAYWRIGHT || "playwright-core");
const browser = await chromium.launch({ headless: true, executablePath: process.env.PITCH_CHROME, args: ["--disable-background-networking","--no-proxy-server"] });
const root = "/riverside-demo/student";
const previewApis = /\/seniors\/(?:messages\/|ai\/doubts|student\/scheduled-materials)/;
async function login(ctx, number) {
  const res = await ctx.request.post(new URL("/api/auth/seniors/login", base).href, { data: { email: `student${number}@riverside-demo.edu`, password: "demo1234", role: "student", tenant: "riverside-demo" } });
  assert.equal(res.status(), 200, "isolated demo login");
}
async function open(page, path) {
  const response = await page.goto(new URL(path, base).href, { waitUntil: "domcontentloaded" });
  assert.equal(response.status(), 200, path);
}
async function noOverflow(page, selector) {
  const element = page.locator(`${selector}:visible`);
  await element.waitFor({state:"visible"});
  assert.equal(await element.count(), 1, selector + " must have exactly one visible instance");
  assert.equal(await element.evaluate(el => el.scrollWidth <= el.clientWidth + 2), true, selector + " horizontal overflow");
  const box = await element.boundingBox();
  assert.ok(box && box.width <= page.viewportSize().width + 1, selector + " exceeds viewport");
}
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const calls = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (previewApis.test(url.pathname)) calls.push(url.pathname);
    return route.continue();
  });
  await login(context, 1);
  const page = await context.newPage();
  for (const width of [1440,390,360]) {
    await page.setViewportSize({width,height:850});
    await open(page, root + "/home");
    const resume = page.getByRole("figure", {name:/Resume Learning design preview/i});
    await resume.waitFor();
    assert.equal(await resume.locator("video,audio,iframe,button").count(), 0);
    await noOverflow(page, "figure[aria-label^='Resume Learning design preview']");
    if (width === 1440) await page.locator('a[href$="/student/messages"]').first().waitFor({state:"visible"});
    await open(page, root + "/messages");
    const messages = page.getByRole("region",{name:"Seniors Messages visual preview"});
    await messages.waitFor();
    assert.ok(await messages.getByText("Preview · Messaging disabled").isVisible());
    assert.equal(await messages.locator("button:not([disabled]), input:not([disabled]), textarea:not([disabled])").count(), 0);
    await noOverflow(page,"section[aria-label='Seniors Messages visual preview']");
    await open(page, root + "/ai-doubts");
    const ai = page.getByRole("region",{name:"Ask a Doubt design preview"});
    await ai.waitFor();
    assert.equal(await ai.locator("button:not([disabled]),input:not([disabled])").count(),0);
    await noOverflow(page,"section[aria-label='Ask a Doubt design preview']");
    await open(page, root + "/learn/9a-6-2-photosynthesis");
    const materials = page.getByRole("region",{name:"Scheduled materials preview"});
    await materials.waitFor();
    assert.equal(await materials.locator("button:not([disabled])").count(),0);
    await noOverflow(page,"section[aria-label='Scheduled materials preview']");
  }
  assert.deepEqual(calls,[], "Disabled visual previews must not request unavailable feature APIs");
  await context.close();
  const other = await browser.newContext();
  await login(other,2);
  const page2 = await other.newPage();
  await open(page2,root+"/home");
  assert.equal(await page2.getByRole("figure",{name:/Resume Learning design preview/i}).count(),0);
  assert.equal(await page2.locator('a[href$="/student/messages"]').count(),0);
  const denied = await page2.goto(new URL(root+"/messages",base).href,{waitUntil:"domcontentloaded"});
  assert.ok([200,404].includes(denied.status()), "expected not-found response");
  await page2.getByText(/This page could not be found|404|Page not found/i).first().waitFor();
  assert.equal(await page2.getByRole("region",{name:"Seniors Messages visual preview"}).count(),0);
  await other.close();
  console.log("PASS: actual demo Home, Messages, Ask a Doubt and scheduled materials at 1440/390/360; no feature calls; other student denied.");
} finally { await browser.close(); }
