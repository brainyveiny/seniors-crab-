// Run only against a disposable embedded PostgreSQL database + built isolated
// Next app. No synthetic auth bypass, no existing DB credentials, no deployment.
// Optional real Synapse on loopback, administrator token from a disposable setup.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {setDefaultResultOrder} from 'node:dns';
import {createServer} from 'node:http';
import {makeBrokerServer,approveDevice,revokeDevice} from '../services/seniors-matrix-broker/broker.mjs';
setDefaultResultOrder('ipv4first');
const cwd=resolve(process.argv[2]||process.cwd());
const require=createRequire(join(cwd,'package.json'));
const {PrismaClient}=require('@prisma/client'),{PrismaPg}=require('@prisma/adapter-pg'),{Pool}=require('pg'),bcrypt=require('bcryptjs');
const {default:EmbeddedPostgres}=await import(pathToFileURL(resolve(process.env.SENIORS_EMBEDDED_PG_MODULE||'node_modules/embedded-postgres/dist/index.js')).href);
const suffix=randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),port=5548,appPort=3359;
const origin='http://localhost:'+appPort,uri='postgresql://synthetic:'+password+'@127.0.0.1:'+port+'/synthetic';
const runRoot=await mkdtemp(join(tmpdir(),'seniors-messages-auth-'));
const pg=new EmbeddedPostgres({databaseDir:join(runRoot,'db'),user:'synthetic',password,port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:['-c','unix_socket_directories=','-c','listen_addresses=127.0.0.1'],onLog:()=>{},onError:()=>{}});
const brokerSecret=randomBytes(48).toString('base64url');
const realUpstream=process.env.SENIORS_PORTAL_TEST_SYNAPSE_ORIGIN;
if(realUpstream){const u=new URL(realUpstream);assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');assert.equal(u.pathname,'/');assert.ok(!u.username&&!u.password&&!u.search&&!u.hash);assert.ok(process.env.SENIORS_PORTAL_TEST_SYNAPSE_ADMIN_TOKEN);assert.ok(/\.synthetic\.invalid$/.test(process.env.SENIORS_PORTAL_TEST_SYNAPSE_SERVER||''));}
let server,next,pool,brokerPool,brokerCfg,db,pass=0,brokerHits=0,tearingDown=false;
function monitorPool(p){
 p.on('error',error=>{
  if(tearingDown&&error?.code==='57P01'){console.log('Disposable PostgreSQL idle connection ended during cleanup');return;}
  console.error('Unexpected synthetic PostgreSQL pool error');process.exitCode=1;
 });
 return p;
}
const sdkClients=[];
const slug='synthetic-msg-'+suffix,foreign='synthetic-other-'+suffix;
const ids={a:'msg-student-a',b:'msg-student-b',c:'msg-student-c',t:'msg-teacher-a',u:'msg-teacher-b',p:'msg-parent-a',q:'msg-parent-b',f:'msg-foreign-a'};
function log(s){++pass;console.log('PASS '+s);}
function run(args,env){return new Promise((res,rej)=>{const p=spawn(process.execPath,args,{cwd,env,stdio:'inherit'});p.once('error',rej);p.once('exit',c=>c===0?res():rej(Error('child exit '+c)));});}
async function request(path,{cookie,method='GET',body,reqOrigin=origin,headers={}}={}){
 const r=await fetch(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='GET'?{}:{Origin:reqOrigin,'Content-Type':'application/json'}),...headers},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(120000)});
 const data=await r.json().catch(()=>null);
 return {status:r.status,data,headers:r.headers};
}
function eq(r,status,label){assert.equal(r.status,status,label+' (HTTP '+r.status+')');assert.match(r.headers.get('cache-control')||'',/no-store/);log(label);}
async function login(tenant,role,id){
 const r=await request('/api/auth/seniors/login',{method:'POST',body:{role,tenant,email:id+'@example.test',password}});
 assert.equal(r.status,200,'actual Seniors login '+role);
 const parts=r.headers.getSetCookie().map(s=>s.split(';')[0]).filter(s=>s.split('=')[1]);
 assert.ok(parts.length>0,'login must issue actual signed cookie');return parts.join('; ');
}
const policy=(tenant,role,op)=>'/api/tenants/'+tenant+'/seniors/messages/policy?role='+role+(op?'&'+op:'');
const endpoint=(tenant,role,name)=>'/api/tenants/'+tenant+'/seniors/messages/'+name+'?role='+role;
async function fixture(){
 assert.equal(await db.tenant.count(),0,'only empty disposable DB allowed');
 const t=await db.tenant.create({data:{slug,platformName:'Synthetic School',activeTemplateId:'seniors-platform',initialized:true,enabledProducts:['seniors']}});
 const t2=await db.tenant.create({data:{slug:foreign,platformName:'Synthetic Other School',activeTemplateId:'seniors-platform',initialized:true,enabledProducts:['seniors']}});
 for(const tenantId of [t.id,t2.id])await db.seniorsSchoolSettings.create({data:{tenantId,schoolName:'Synthetic School',primaryColor:'#2563EB'}});
 const yr=await db.seniorsAcademicYear.create({data:{tenantId:t.id,label:'2026-27'}});
 const a=await db.seniorsClass.create({data:{tenantId:t.id,name:'Grade 8',section:'A'}});
 const b=await db.seniorsClass.create({data:{tenantId:t.id,name:'Grade 8',section:'B'}});
 const f=await db.seniorsClass.create({data:{tenantId:t2.id,name:'Grade 8',section:'A'}});
 const s=await db.seniorsSubject.create({data:{tenantId:t.id,classId:a.id,name:'Science'}});
 const otherSubject=await db.seniorsSubject.create({data:{tenantId:t.id,classId:b.id,name:'Science'}});
 const hash=await bcrypt.hash(password,10);
 for(const [id,role,tenantId,c] of [[ids.a,'student',t.id,a.id],[ids.b,'student',t.id,a.id],[ids.c,'student',t.id,b.id],[ids.t,'teacher',t.id,null],[ids.u,'teacher',t.id,null],[ids.p,'parent',t.id,null],[ids.q,'parent',t.id,null],[ids.f,'student',t2.id,f.id]]){
  await db.platformUser.create({data:{id,tenantId,email:id+'@example.test',fullName:id,userType:role,passwordHash:hash,joinedAt:new Date(),emailVerified:true}});
  if(c)await db.seniorsStudentProfile.create({data:{tenantId,classId:c,studentId:id}});
 }
 await db.seniorsTeacherAssignment.createMany({data:[{tenantId:t.id,teacherId:ids.t,classId:a.id,subjectId:s.id},{tenantId:t.id,teacherId:ids.u,classId:b.id,subjectId:otherSubject.id}]});
 await db.seniorsParentChild.createMany({data:[{tenantId:t.id,parentId:ids.p,studentId:ids.a},{tenantId:t.id,parentId:ids.q,studentId:ids.c}]});
 const ch=await db.seniorsChapter.create({data:{tenantId:t.id,subjectId:s.id,name:'Synthetic Chapter'}});
 const topic=await db.seniorsTopic.create({data:{tenantId:t.id,chapterId:ch.id,academicYearId:yr.id,slug:'synthetic-refraction',title:'Synthetic Refraction',contentStatus:'published',publishedAt:new Date()}});
 const draft=await db.seniorsTopic.create({data:{tenantId:t.id,chapterId:ch.id,academicYearId:yr.id,slug:'synthetic-draft',title:'Synthetic Draft'}});
 return {tenantId:t.id,otherClass:b.id,topic,draft};
}
try{
 await pg.initialise();await pg.start();await pg.createDatabase('synthetic');await pg.createDatabase('matrix_broker');
 const env={...process.env,DATABASE_URL:uri,DIRECT_URL:uri,AUTH_SECRET:randomBytes(48).toString('hex'),SENIORS_ISOLATED_TEST_DB:'1',SENIORS_MESSAGES_RELEASE_APPROVED:'1',SENIORS_MESSAGES_POLICY_ENABLED:'1',SENIORS_MATRIX_GATEWAY_ENABLED:'1',SENIORS_MATRIX_BROKER_TOKEN:brokerSecret,SENIORS_MATRIX_UPSTREAM_URL:realUpstream||'http://127.0.0.1:1'};
 delete env.DATABASE_SSL_CA;delete env.DATABASE_SSL_CA_PATH;delete env.VERCEL_ENV;delete env.VERCEL_URL;
 if(realUpstream){
  brokerPool=monitorPool(new Pool({connectionString:uri.replace(/\/synthetic$/,'/matrix_broker')}));
  await brokerPool.query(await readFile(join(cwd,'services/seniors-matrix-broker/schema.sql'),'utf8'));
  brokerCfg={upstream:realUpstream,key:randomBytes(32),secret:randomBytes(48).toString('base64url'),admin:process.env.SENIORS_PORTAL_TEST_SYNAPSE_ADMIN_TOKEN,bearer:brokerSecret,server:process.env.SENIORS_PORTAL_TEST_SYNAPSE_SERVER,timeoutMs:90000};
  server=makeBrokerServer(brokerCfg,brokerPool);
 }else{
  // Not a fake success path: deliberate unavailable broker used only to assert
  // that denied or malformed requests do not reach services at all.
  server=createServer((_req,res)=>{brokerHits++;res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');});
 }
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 env.SENIORS_MATRIX_BROKER_URL='http://127.0.0.1:'+server.address().port;
 await run(['node_modules/prisma/build/index.js','migrate','deploy'],env);
 pool=monitorPool(new Pool({connectionString:uri}));db=new PrismaClient({adapter:new PrismaPg(pool)});
 const f=await fixture();log('real PostgreSQL migrations and two synthetic schools seeded');
 next=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p',String(appPort),'-H','127.0.0.1'],{cwd,env,stdio:'inherit'});
 let ready=false;for(let i=0;i<120;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await delay(1000);}assert.ok(ready,'Next production server health');
 const [a,b,t,p,cross]=await Promise.all([login(slug,'student',ids.a),login(slug,'student',ids.b),login(slug,'teacher',ids.t),login(slug,'parent',ids.p),login(foreign,'student',ids.f)]);
 log('real signed cookies from actual student, teacher, parent and foreign school login endpoints');
 const contacts=async(cookie,role,tenant=slug)=>request(policy(tenant,role,'op=contacts&q=msg-'),{cookie});
 eq(await contacts(undefined,'student'),401,'unauthenticated contact search denied');
 eq(await contacts(a,'teacher'),401,'student cookie cannot claim teacher role');
 eq(await contacts(a,'student',foreign),401,'cookie cannot cross school boundary');
 eq(await contacts(cross,'student',slug),401,'foreign student cookie cannot access school');
 eq(await contacts(a,'school-admin'),403,'administrative role excluded from messaging');
 for(const [cookie,role,expected] of [[a,'student',[ids.b,ids.t]],[t,'teacher',[ids.a,ids.b,ids.u,ids.p]],[p,'parent',[ids.t]]]){
  const r=await contacts(cookie,role);eq(r,200,'live '+role+' directory');
  assert.deepEqual(r.data.contacts.map(x=>x.id).sort(),expected.sort());
  assert.ok(r.data.contacts.every(x=>Object.keys(x).sort().join(',')==='id,name,role'));
 }
 log('actual SQL role/class/assignment/parent isolation, no email or phone fields');
 eq(await request(policy(slug,'student','op=contacts&q=%25_'),{cookie:a}),200,'wildcards treated literally');
 const share=(cookie,peerId,topicId,reqOrigin=origin)=>request(policy(slug,'student'),{cookie,method:'POST',reqOrigin,body:{op:'share',peerId,topicId}});
 const ok=await share(a,ids.b,f.topic.id);eq(ok,200,'same-class published material authorized');assert.equal(ok.data.href,'/'+slug+'/student/learn/synthetic-refraction');
 eq(await share(a,ids.c,f.topic.id),404,'other class cannot receive material');
 eq(await share(a,ids.f,f.topic.id),404,'foreign school cannot receive material');
 eq(await share(a,ids.b,f.draft.id),404,'draft material denied');
 eq(await share(a,ids.b,f.topic.id,'https://untrusted.invalid'),403,'cross-origin mutations denied');
 eq(await request(policy(slug,'student'),{cookie:a,method:'POST',body:{op:'share',peerId:ids.b,topicId:f.topic.id,plaintext:'not allowed'}}),400,'unexpected plaintext field rejected');
 eq(await request(policy(slug,'student','op=room&peerId='+ids.c),{cookie:a}),404,'other class room lookup denied');
 let actualRoom,actualEvent,enrolledA,enrolledB;
 if(realUpstream&&process.env.SENIORS_PORTAL_BROWSER_MODULE){
  const {chromium}=await import(pathToFileURL(resolve(process.env.SENIORS_PORTAL_BROWSER_MODULE)).href);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  const problems=[];
  try{
   async function browserEnroll(cookie,userId,width,height){
    const context=await browser.newContext({viewport:{width,height},isMobile:width<700,hasTouch:width<700});
    await context.addCookies(cookie.split('; ').map(part=>{const i=part.indexOf('=');return {name:part.slice(0,i),value:part.slice(i+1),url:origin};}));
    const page=await context.newPage();page.setDefaultTimeout(90000);
    const safeLog=t=>String(t).replace(/[A-Za-z0-9_-]{32,}/g,':redacted').slice(0,350);
    page.on('response',r=>{const path=new URL(r.url()).pathname;if(path.includes('/messages/')||path.endsWith('.wasm'))console.log('BROWSER HTTP',r.status(),path.split('/').at(-1)?.replace(/[@!$].*/,':id'));});
    page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('BROWSER CONSOLE',safeLog(m.text()));});
    page.on('pageerror',()=>problems.push('browser page error'));
    let doc;
    if(width>=700){
     const home=await page.goto(origin+'/'+slug+'/student/home',{waitUntil:'domcontentloaded'});
     assert.ok(home&&!home.headers()['content-security-policy']?.includes('wasm-unsafe-eval'),'ordinary student home CSP must stay unchanged');
     const nav=page.getByRole('link',{name:'Messages',exact:true}).first();
     [doc]=await Promise.all([page.waitForResponse(r=>r.request().resourceType()==='document'&&new URL(r.url()).pathname.endsWith('/student/messages')),nav.click()]);
    }else doc=await page.goto(origin+'/'+slug+'/student/messages',{waitUntil:'domcontentloaded'});
    const csp=doc?.headers()['content-security-policy']||'';
    assert.ok(csp.includes("'wasm-unsafe-eval'")&&!csp.includes("'unsafe-eval'"),'only WebAssembly eval enabled in Messages document');
    await page.getByRole('heading',{name:'Seniors Messages',exact:true}).waitFor();
    log('authenticated real browser Messages page visible');
    try{await page.getByRole('heading',{name:'Set up this device once'}).waitFor({timeout:25000});}
    catch(e){console.log('BROWSER STATUS',await page.locator('section[aria-label="Seniors Messages"] header').innerText(), 'ALERT',await page.locator('section[aria-label="Seniors Messages"] [role="alert"]').allTextContents());console.log('BROWSER CAPABILITIES',await page.evaluate(()=>({secure:isSecureContext,idb:!!indexedDB,locks:!!navigator.locks,subtle:!!crypto.subtle})));throw e;}

    await page.getByRole('button',{name:'Generate device identity'}).click();
    await page.getByText('Show these public fingerprints', {exact:false}).waitFor();
    const proof=await page.locator('dl').filter({has:page.getByText('ed25519Key',{exact:true})}).evaluate(el=>Object.fromEntries(Array.from(el.querySelectorAll('dt')).map(dt=>[dt.textContent,dt.nextElementSibling.textContent])));
    assert.ok(proof.deviceId&&proof.userId&&proof.ed25519Key&&proof.curve25519Key&&proof.masterKey);
    await approveDevice(brokerCfg,brokerPool,{tenantId:f.tenantId,userId,role:'student'},proof.deviceId,{ed25519Key:proof.ed25519Key,curve25519Key:proof.curve25519Key,masterKey:proof.masterKey},'synthetic-browser-reviewer');
    await page.getByRole('button',{name:'Continue after approval'}).click();
    await page.getByText('Secure connection',{exact:true}).waitFor();
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false,'browser page horizontal overflow');
    log('real browser device enrollment, approval and secure connection at '+width+'px');
    return {page,context,deviceId:proof.deviceId};
   }
   const A=await browserEnroll(a,ids.a,1440,900),B=await browserEnroll(b,ids.b,390,844);
   async function open(peer,id){
    await peer.page.getByRole('textbox',{name:'Name or student ID'}).fill(id);
    await peer.page.getByRole('button',{name:new RegExp(id)}).click();
    await peer.page.getByRole('button',{name:'Verify contact once'}).waitFor();
   }
   await open(A,ids.b);await open(B,ids.a);
   await A.page.getByRole('button',{name:'Verify contact once'}).click();
   await B.page.getByRole('button',{name:'Accept identity check'}).click();
   const sasGroup=peer=>peer.page.getByRole('group',{name:'One-time identity check'});
   await Promise.all([A.page.getByRole('button',{name:'They match',exact:true}).waitFor(),B.page.getByRole('button',{name:'They match',exact:true}).waitFor()]);
   const sasA=await sasGroup(A).locator('p').last().innerText(),sasB=await sasGroup(B).locator('p').last().innerText();assert.equal(sasA,sasB);assert.ok(sasA.trim());
   await Promise.all([A.page.getByRole('button',{name:'They match',exact:true}).click(),B.page.getByRole('button',{name:'They match',exact:true}).click()]);
   await Promise.all([A.page.getByRole('textbox',{name:'Message',exact:true}).waitFor(),B.page.getByRole('textbox',{name:'Message',exact:true}).waitFor()]);
   log('real browser one-time peer identity verification completes');
   const text='Synthetic browser message: optics',edited='Synthetic browser edited: optics';
   await A.page.getByRole('textbox',{name:'Message',exact:true}).fill(text);
   await A.page.getByRole('button',{name:'Send',exact:true}).click();
   await B.page.getByText(text,{exact:true}).waitFor();
   log('actual desktop-to-mobile browser encrypted message rendered');
   await A.page.getByRole('button',{name:'Edit',exact:true}).click();await A.page.getByRole('textbox',{name:'Message',exact:true}).fill(edited);await A.page.getByRole('button',{name:'Save edit'}).click();await B.page.getByText(edited,{exact:true}).waitFor();await B.page.getByText(/Edited ·/).waitFor();
   log('real encrypted edit and edit marker rendered on recipient');
   // A reload must keep the already independently approved device identity
   // and verified peer: no re-enrollment or repeated SAS for the same account.
   await B.page.reload({waitUntil:'domcontentloaded'});
   await B.page.getByText('Secure connection',{exact:true}).waitFor();
   await B.page.getByRole('textbox',{name:'Name or student ID'}).fill(ids.a);
   await B.page.getByRole('button',{name:new RegExp(ids.a)}).click();
   await B.page.getByRole('textbox',{name:'Message',exact:true}).waitFor();
   await B.page.getByText(edited,{exact:true}).waitFor();
   assert.equal(await B.page.getByRole('button',{name:'Verify contact once'}).count(),0);
   log('real signed browser reload retains approved device and decrypted history without repeated verification');
   // A shared browser profile can switch authenticated accounts without
   // losing the original device's local keys. The new actor must never
   // inherit those keys, the open conversation, contacts or the composer.
   const otherClassCookie=await login(slug,'student',ids.c);
   const setAccountCookie=async(cookie)=>{
    await A.context.clearCookies();
    await A.context.addCookies(cookie.split('; ').map(part=>{const i=part.indexOf('=');return {name:part.slice(0,i),value:part.slice(i+1),url:origin};}));
   };
   await setAccountCookie(otherClassCookie);
   await A.page.getByText('Secure connection ended. Reconnect to continue.',{exact:false}).waitFor();
   assert.equal(await A.page.getByText(edited,{exact:true}).count(),0);
   assert.equal(await A.page.getByRole('textbox',{name:'Message',exact:true}).count(),0);
   assert.equal(await A.page.getByRole('textbox',{name:'Name or student ID'}).isDisabled(),true);
   log('active browser account switch clears previous actor conversation without reload');
   await A.page.reload({waitUntil:'domcontentloaded'});
   await A.page.getByRole('heading',{name:'Set up this device once'}).waitFor();
   assert.equal(await A.page.getByText(edited,{exact:true}).count(),0);
   assert.equal(await A.page.getByRole('textbox',{name:'Message',exact:true}).count(),0);
   assert.equal(await A.page.getByRole('textbox',{name:'Name or student ID'}).isDisabled(),true);
   log('different authenticated student in same browser profile cannot inherit the original device');
   await setAccountCookie(a);
   await A.page.reload({waitUntil:'domcontentloaded'});
   await A.page.getByText('Secure connection',{exact:true}).waitFor();
   await A.page.getByRole('textbox',{name:'Name or student ID'}).fill(ids.b);
   await A.page.getByRole('button',{name:new RegExp(ids.b)}).click();
   await A.page.getByRole('textbox',{name:'Message',exact:true}).waitFor();
   await A.page.getByText(edited,{exact:true}).waitFor();
   assert.equal(await A.page.getByRole('button',{name:'Verify contact once'}).count(),0);
   log('restoring original signed actor reopens only its own approved encrypted history');

   await B.page.getByRole('button',{name:'Report',exact:true}).click();
   await B.page.getByLabel('Reason',{exact:true}).selectOption('bullying');await B.page.getByRole('checkbox',{name:/I agree/}).check();await B.page.getByRole('button',{name:'Submit report'}).click();await B.page.getByText('Report submitted for review.').waitFor();
   log('real browser report submitted with reference and reason');
   A.page.once('dialog',d=>d.accept());await A.page.getByRole('button',{name:'Delete',exact:true}).click();await B.page.getByText('This message was deleted.',{exact:true}).waitFor();
   log('real encrypted delete leaves recipient tombstone');
   await B.page.getByRole('button',{name:'Block',exact:true}).click();await B.page.getByText('This contact is blocked. New messages are disabled.').waitFor();
   log('real browser block disables new message composition');
   // A valid account cookie without the device-local key may never recover
   // encrypted history or open a trusted device session automatically.
   const fresh=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   try{
    await fresh.addCookies(b.split('; ').map(part=>{const i=part.indexOf('=');return {name:part.slice(0,i),value:part.slice(i+1),url:origin};}));
    const freshPage=await fresh.newPage();freshPage.setDefaultTimeout(90000);
    await freshPage.goto(origin+'/'+slug+'/student/messages',{waitUntil:'domcontentloaded'});
    await freshPage.getByRole('heading',{name:'Set up this device once'}).waitFor();
    assert.equal(await freshPage.getByText(edited,{exact:true}).count(),0);
    assert.equal(await freshPage.getByRole('textbox',{name:'Message',exact:true}).count(),0);
    assert.equal(await freshPage.getByRole('textbox',{name:'Name or student ID'}).isDisabled(),true);
    log('same signed account on a fresh profile cannot silently recover trusted messages or contacts');
   }finally{await fresh.close();}
   const revoked=await revokeDevice(brokerCfg,brokerPool,{tenantId:f.tenantId,userId:ids.b,role:'student'},B.deviceId,'synthetic-browser-reviewer');
   assert.deepEqual(revoked,{revoked:true,upstreamRevoked:true});
   await B.page.getByText('Secure connection ended. Reconnect to continue.',{exact:false}).waitFor();
   assert.equal(await B.page.getByRole('textbox',{name:'Message',exact:true}).count(),0);
   assert.equal(await B.page.getByText('This message was deleted.',{exact:true}).count(),0);
   assert.equal(await B.page.getByRole('textbox',{name:'Name or student ID'}).isDisabled(),true);
   log('live revoked device loses conversation and contact access without a page reload');
   await B.page.reload({waitUntil:'domcontentloaded'});
   await B.page.getByText('Messages could not start securely. No message has been sent.',{exact:false}).waitFor();
   assert.equal(await B.page.getByRole('textbox',{name:'Name or student ID'}).isDisabled(),true);
   log('revoked device cannot reconnect after a reload using a still-valid account cookie');
   assert.deepEqual(problems,[]);
  }finally{await browser.close();}
 }else{
 if(realUpstream){
  const {createClient,SyncState}=await import('matrix-js-sdk');
  const sdkCrypto=await import('matrix-js-sdk/lib/crypto-api/index.js');
  const {VerificationPhase}=await import('matrix-js-sdk/lib/crypto-api/verification.js');
  const quiet={debug(){},info(){},warn(){},error(){},log(){},trace(){},getChild(){return this;}};
  async function waitFor(fn,label,timeout=90000){const start=Date.now();while(Date.now()-start<timeout){try{const v=await fn();if(v)return v}catch{}await delay(100)}throw Error(label+' timed out');}
  async function enroll(cookie,userId,deviceId){
   const deviceProof=randomBytes(32).toString('hex');
   const post=(name,body)=>request(endpoint(slug,'student',name),{cookie,method:'POST',body,headers:{'X-Seniors-Device-Proof':deviceProof}});
   const pending=await post('session',{op:'request-enrollment',deviceId});eq(pending,200,'real portal pending enrollment');
   assert.equal(pending.data.pending,true);assert.equal(pending.data.accessToken,'seniors-gateway-only');assert.equal(pending.data.upstreamAccessToken,undefined);
   const base=pending.data.baseUrl;let active=base,revision='',firstApprovedSync=true,pendingFilterId;
   const fetchFn=async(input,options={})=>{
    const src=new URL(typeof input==='string'?input:input.url??String(input));assert.equal(src.origin,origin);
    const routed=new URL(active+src.pathname.slice(new URL(base).pathname.length)+src.search);
    // The real UI reconnects as a fresh approved client after enrollment.
    // This Node-only harness retains in-memory crypto keys, so discard the
    // pending sync cursor on first approved request to model that reconnect.
    const reset=active!==base&&firstApprovedSync&&routed.pathname.endsWith('/sync');
    if(reset){routed.searchParams.delete('since');routed.searchParams.set('full_state','true');}
    const headers=new Headers(options.headers);headers.set('Cookie',cookie);headers.set('Origin',origin);headers.set('X-Seniors-Device-Proof',deviceProof);
    if(routed.pathname.includes('/send/m.room.encrypted/'))headers.set('X-Seniors-Device-Roster',revision);
    const result=await fetch(routed,{...options,headers});if(reset&&result.ok)firstApprovedSync=false;
    if(active===base&&routed.pathname.endsWith('/filter')&&result.ok){const payload=await result.clone().json();pendingFilterId=payload.filter_id;}
    if(routed.pathname.endsWith('/sync')){const data=await result.clone().json().catch(()=>({}));console.log('SYNC',deviceId,routed.pathname.includes('/enrollment/')?'pending':'normal',result.status,'joined',Object.keys(data.rooms?.join??{}).length,'toDevice',data.to_device?.events?.length??0);}
    else if(!result.ok)console.log('Gateway status',result.status,options.method||'GET',routed.pathname.split('/').at(-1)?.replace(/[@!$].*/,':id'));
    return result;
   };
   const client=createClient({baseUrl:base,userId:pending.data.userId,deviceId,accessToken:pending.data.accessToken,logger:quiet,fetchFn,verificationMethods:['m.sas.v1']});
   sdkClients.push(client);await client.initRustCrypto({useIndexedDB:false});await client.startClient({initialSyncLimit:1});
   await waitFor(()=>[SyncState.Prepared,SyncState.Syncing].includes(client.getSyncState()),'signed enrollment sync');
   const crypto=client.getCrypto();await crypto.bootstrapCrossSigning({authUploadDeviceSigningKeys:async cb=>cb(null)});
   await waitFor(()=>crypto.isCrossSigningReady(),'signed enrollment cross signing');
   const k=await crypto.getOwnDeviceKeys(),master=await crypto.getCrossSigningKeyId();
   const keyProof={ed25519Key:k.ed25519,curve25519Key:k.curve25519,masterKey:master};
   // Explicit synthetic out-of-band reviewer, no production approval claim.
   await approveDevice(brokerCfg,brokerPool,{tenantId:f.tenantId,userId,role:'student'},deviceId,keyProof,'synthetic-reviewer');
   const normal=await post('session',{op:'open',deviceId});eq(normal,200,'real approved enrolled session');assert.equal(normal.data.accessToken,'seniors-gateway-only');
   active=normal.data.baseUrl;
   const verify=await post('session',{op:'verify-enrollment',deviceId,userId:pending.data.userId,...keyProof});eq(verify,200,'real signed enrollment proof checked');assert.deepEqual(verify.data,{verified:true});
   return {client,crypto,post,deviceId,mxid:pending.data.userId,normal:active,setRevision:r=>revision=r,requestFullSync:()=>{firstApprovedSync=true;},
    async syncWithEnrollmentFilter(roomId){
     assert.ok(/^\d+$/.test(pendingFilterId),'pending SDK filter ID required');
     const url=new URL(active+'/_matrix/client/v3/sync');url.searchParams.set('filter',pendingFilterId);url.searchParams.set('full_state','true');url.searchParams.set('timeout','0');
     const result=await fetch(url,{headers:{Cookie:cookie,'X-Seniors-Device-Proof':deviceProof,Origin:origin}});
     assert.equal(result.status,200);const data=await result.json();
     assert.ok(data.rooms?.join?.[roomId],'approved sync must not inherit enrollment room suppression');
    }};
  }
  enrolledA=await enroll(a,ids.a,'PORTAL-ALPHA');enrolledB=await enroll(b,ids.b,'PORTAL-BETA');
  const A=enrolledA,B=enrolledB;
  eq(await A.post('rooms',{deviceId:A.deviceId,peerId:ids.c}),404,'real unrelated classroom room denied');
  const rr=await A.post('rooms',{deviceId:A.deviceId,peerId:ids.b});eq(rr,200,'real authorized Matrix room provisioned');actualRoom=rr.data.room.roomId;A.requestFullSync();B.requestFullSync();
  await A.syncWithEnrollmentFilter(actualRoom);await B.syncWithEnrollmentFilter(actualRoom);log('approved sync cannot inherit restricted enrollment filter IDs');
  for(const peer of [A,B]){const roster=await peer.post('session',{op:'room-device-roster',deviceId:peer.deviceId,roomId:actualRoom});eq(roster,200,'real approved device roster');assert.equal(roster.data.devices.length,2);peer.setRevision(roster.data.revision);}
  await waitFor(()=>A.client.getRoom(actualRoom)?.getJoinedMembers().length===2&&B.client.getRoom(actualRoom)?.getMyMembership()==='join','signed authorized room sync');
  assert.ok(await A.crypto.isEncryptionEnabledInRoom(actualRoom));
  const incoming=new Promise(resolve=>B.client.once(sdkCrypto.CryptoEvent.VerificationRequestReceived,resolve));
  const ar=await A.crypto.requestDeviceVerification(B.mxid,B.deviceId),br=await Promise.race([incoming,delay(45000).then(()=>{throw Error('No signed SAS request');})]);
  await br.accept();await waitFor(()=>ar.phase===VerificationPhase.Ready,'signed SAS ready');
  const av=await ar.startVerification('m.sas.v1'),bv=await waitFor(()=>br.verifier,'signed remote verifier');
  const ap=av.verify(),bp=bv.verify();const aa=await waitFor(()=>av.getShowSasCallbacks(),'signed SAS A'),bb=await waitFor(()=>bv.getShowSasCallbacks(),'signed SAS B');assert.deepEqual(aa.sas.decimal,bb.sas.decimal);await Promise.all([aa.confirm(),bb.confirm(),ap,bp]);
  await waitFor(async()=>(await A.crypto.getUserVerificationStatus(B.mxid)).isVerified()&&(await B.crypto.getUserVerificationStatus(A.mxid)).isVerified(),'signed mutual peer verification');
  log('real signed portal peer SAS verified');
  A.crypto.setDeviceIsolationMode(new sdkCrypto.OnlySignedDevicesIsolationMode());B.crypto.setDeviceIsolationMode(new sdkCrypto.OnlySignedDevicesIsolationMode());
  const message='Synthetic signed portal lesson: refraction';
  const sent=await A.client.sendEvent(actualRoom,'m.room.message',{msgtype:'m.text',body:message},'synthetic-portal-txn-1');actualEvent=sent.event_id;
  const event=await waitFor(async()=>{const e=B.client.getRoom(actualRoom)?.findEventById(actualEvent);if(!e)return false;await B.client.decryptEventIfNeeded(e);return e.isDecryptionFailure()||e.getType()!=='m.room.message'?false:e;},'signed recipient decryption');
  assert.equal(event.getContent().body,message);assert.ok(event.isEncrypted());
  log('real authenticated portal through broker + Synapse encrypted send and recipient decrypt');
 }else{
  // Trusted database fixture for the auth-only test; no delivery claim.
  await db.$executeRaw`INSERT INTO "SeniorsMessageRoom" ("tenantId","memberA","memberB","roomId") VALUES (${f.tenantId},${ids.a},${ids.b},${'!synthetic-auth:'+suffix})`;
 }
 const block=()=>request(policy(slug,'student'),{cookie:a,method:'POST',body:{op:'block',peerId:ids.b,block:true}});
 eq(await block(),200,'block persists through actual authenticated endpoint');eq(await block(),200,'repeat block idempotent');
 if(realUpstream){const report=await enrolledB.post('report',{deviceId:enrolledB.deviceId,roomId:actualRoom,eventId:actualEvent,reason:'bullying'});eq(report,200,'actual encrypted event metadata report after block');for(const client of sdkClients)client.stopClient();}
 eq(await share(b,ids.a,f.topic.id),404,'blocked relation denies material even in reverse');
 const recent=await request(policy(slug,'student','op=recent'),{cookie:b});eq(recent,200,'real recent metadata directory');assert.equal(recent.data.rooms[0].blocked,true);
 await db.seniorsStudentProfile.update({where:{studentId:ids.b},data:{classId:f.otherClass}});
 eq(await request(policy(slug,'student','op=room&peerId='+ids.b),{cookie:a}),404,'class reassignment revokes existing room lookup without new login');
 const after=await request(policy(slug,'student','op=recent'),{cookie:a});eq(after,200,'recent list rechecks relationship');assert.equal(after.data.rooms.length,0);
 // Matrix routes use the same actual auth cookie/role guard, then require device proof.
 const proof=randomBytes(32).toString('hex'),deviceId='SYNTHETIC-DEVICE',session=endpoint(slug,'student','session');
 const start={op:'request-enrollment',deviceId};
 eq(await request(session,{method:'POST',body:start,headers:{'X-Seniors-Device-Proof':proof}}),401,'Matrix session unauthenticated denied');
 eq(await request(endpoint(slug,'teacher','session'),{cookie:a,method:'POST',body:start,headers:{'X-Seniors-Device-Proof':proof}}),401,'Matrix role spoof denied');
 eq(await request(session,{cookie:a,method:'POST',body:start,reqOrigin:'https://untrusted.invalid',headers:{'X-Seniors-Device-Proof':proof}}),403,'Matrix cross-origin enrollment denied');
 eq(await request(session,{cookie:a,method:'POST',body:start}),503,'device possession missing, enrollment denied');
 if(!realUpstream){assert.equal(brokerHits,0);log('unauthorized routes did not reach private broker');}
 else{
  const pending=await request(session,{cookie:a,method:'POST',body:start,headers:{'X-Seniors-Device-Proof':proof}});
  eq(pending,200,'actual login cookie reaches real private broker/Synapse pending enrollment');
  assert.equal(pending.data.pending,true);assert.equal(pending.data.accessToken,'seniors-gateway-only');assert.equal(pending.data.upstreamAccessToken,undefined);
  eq(await request(session,{cookie:a,method:'POST',body:{op:'open',deviceId},headers:{'X-Seniors-Device-Proof':proof}}),503,'pending device cannot open normal session');
  eq(await request(session,{cookie:a,method:'POST',body:start,headers:{'X-Seniors-Device-Proof':randomBytes(32).toString('hex')}}),503,'known device ID with incorrect possession proof denied');
 }
 await db.seniorsUserSuspension.create({data:{tenantId:f.tenantId,userId:ids.a}});
 eq(await contacts(a,'student'),401,'suspension invalidates old signed login cookie');
 eq(await request(session,{cookie:a,method:'POST',body:start,headers:{'X-Seniors-Device-Proof':proof}}),401,'suspended account cannot request Matrix enrollment');
 }
 console.log('TOTAL '+pass+' PASS. '+(process.env.SENIORS_PORTAL_BROWSER_MODULE?'Actual signed browser UI integration tested.':realUpstream?'Real signed portal, private broker and SDK encryption verified; browser integration remains separate.':'Broker unavailable deliberately; no crypto or Matrix delivery tested.'));
 console.log('Secure additional-device recovery, independent reviewer and full E2EE/browser integration remain separate release gates.');
}catch(e){console.error(e?.message||'Portal integration failed');process.exitCode=1;}
finally{
 tearingDown=true;
 for(const client of sdkClients)client.stopClient();
 if(next){const closed=new Promise(r=>next.once('exit',r));next.kill('SIGTERM');await Promise.race([closed,delay(5000)]);}
 if(server)await new Promise(r=>{server.close(r);server.closeAllConnections?.();});
 await db?.$disconnect().catch(()=>{});await pool?.end().catch(()=>{});await brokerPool?.end().catch(()=>{});await pg.stop().catch(()=>{console.error('Disposable PostgreSQL stop failed');process.exitCode=1;});await rm(runRoot,{recursive:true,force:true}).catch(()=>{console.error('Synthetic run directory cleanup failed');process.exitCode=1;});
}
