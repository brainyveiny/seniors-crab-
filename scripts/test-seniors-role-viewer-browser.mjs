// Real browser cross-tab viewer isolation, synthetic account fixture only.
// Run against the disposable, already-seeded loopback app and DB.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const base = new URL(process.env.BASE_URL || "");
const database = new URL(process.env.DATABASE_URL || "");
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB,"1");
assert.equal(base.hostname,"127.0.0.1");
assert.equal(database.hostname,"127.0.0.1");
const { chromium } = createRequire(import.meta.url)(process.env.PITCH_PLAYWRIGHT || "playwright-core");
const browser = await chromium.launch({headless:true, executablePath:process.env.PITCH_CHROME,args:["--disable-background-networking","--no-proxy-server"]});
const slug = "riverside-demo";
const makeContext = async () => {
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  await context.route("**/*", route=>new URL(route.request().url()).origin===base.origin?route.continue():route.abort());
  return context;
};
const login = async (context, role, email) => {
  const response = await context.request.post(new URL("/api/auth/seniors/login",base).href,{data:{email:email+"@"+slug+".edu",password:"demo1234",role,tenant:slug}});
  assert.equal(response.status(),200,role+" login");
};
const controlLogin = async context => {
  const response = await context.request.post(new URL("/api/auth/super-admin/login",base).href,{data:{email:process.env.SUPER_ADMIN_EMAIL,password:process.env.SUPER_ADMIN_PASSWORD}});
  assert.equal(response.status(),200,"Control login");
};
const open = async (context,path,markerName) => {
  const page=await context.newPage();
  const response=await page.goto(new URL(path,base).href,{waitUntil:"domcontentloaded"});
  assert.equal(response.status(),200,path);
  const markerElement=page.locator('div[style*="display:contents"], div[style*="display: contents"]').first();
  await markerElement.waitFor({state:"attached"});
  const wrapper=await markerElement.elementHandle();
  // The boundary renders display:contents so its native element has no box.
  await page.waitForFunction(()=>document.readyState==="complete");
  await page.waitForTimeout(300);
  const marker=(await context.cookies()).find(c=>c.name===markerName);
  assert.ok(marker?.value,markerName+" required");
  assert.equal(marker.httpOnly,false);
  return {page,wrapper,marker:marker.value};
};
const changeAndCheck = async ({page,wrapper,marker},change,expectedPath,markerName,context) => {
  let release;
  const hold = new Promise(resolve=>{release=resolve;});
  let navigationStarted=false;
  await page.route("**/*", async route=>{
    const req=route.request();
    if(req.isNavigationRequest()&&req.frame()===page.mainFrame()&&!navigationStarted){
      navigationStarted=true;
      await hold;
    }
    await route.continue();
  });
  // Do not use localStorage: the visible-tab polling path must detect the
  // replacement auth cookie even when the normal logout event is absent.
  try {
    await change();
    await page.bringToFront();
    await page.waitForFunction(el=>el.style.display==="none",wrapper,{timeout:7000});
    const current=(await context.cookies()).find(c=>c.name===markerName)?.value;
    assert.notEqual(current,marker,"opaque marker must be rotated or removed");
  } finally {release();}
  await page.waitForURL(expectedPath,{timeout:15000});
  await page.waitForLoadState("domcontentloaded");
};
try {
  for(const [role,email] of [["teacher","sharma"],["parent","parent1"],["school-admin","admin"]]){
    const context=await makeContext();
    try {
      await login(context,role,email);
      const view=await open(context,`/${slug}/${role}/dashboard`,"seniors_viewer");
      await changeAndCheck(view,async()=>{
        const response=await context.request.post(new URL("/api/auth/seniors/logout",base).href,{data:{role}});
        assert.equal(response.status(),200);
      },url=>url.pathname.includes("/login"),"seniors_viewer",context);
      console.log("PASS: "+role+" stale document hidden before logout redirect");
    } finally {await context.close();}
  }
  const context=await makeContext();
  try {
    await controlLogin(context);
    const view=await open(context,"/seniors/th-admin/admin","seniors_control_viewer");
    await changeAndCheck(view,async()=>{
      const response=await context.request.post(new URL("/api/auth/super-admin/logout",base).href);
      assert.equal(response.status(),200);
    },url=>url.pathname==="/seniors/th-admin/login","seniors_control_viewer",context);
    console.log("PASS: Control stale document hidden before logout redirect");
  } finally {await context.close();}
  const cross=await makeContext();
  try {
    await login(cross,"teacher","sharma");
    const view=await open(cross,`/${slug}/teacher/dashboard`,"seniors_viewer");
    await changeAndCheck(view,()=>controlLogin(cross),url=>url.pathname.includes("/login"),"seniors_viewer",cross);
    console.log("PASS: Control login clears prior teacher viewer and private screen");
  } finally {await cross.close();}
} finally {await browser.close();}
