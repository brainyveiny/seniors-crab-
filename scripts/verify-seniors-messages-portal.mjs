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
import {makeBrokerServer} from '../services/seniors-matrix-broker/broker.mjs';
setDefaultResultOrder('ipv4first');
const cwd=resolve(process.argv[2]||process.cwd());
const require=createRequire(join(cwd,'package.json'));
const {PrismaClient}=require('@prisma/client'),{PrismaPg}=require('@prisma/adapter-pg'),{Pool}=require('pg'),bcrypt=require('bcryptjs');
const {default:EmbeddedPostgres}=await import(pathToFileURL(resolve(process.env.SENIORS_EMBEDDED_PG_MODULE||'node_modules/embedded-postgres/dist/index.js')).href);
const suffix=randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),port=5548,appPort=3359;
const origin='http://localhost:'+appPort,uri='postgresql://synthetic:'+password+'@127.0.0.1:'+port+'/synthetic';
const runRoot=await mkdtemp(join(tmpdir(),'seniors-messages-auth-'));
const pg=new EmbeddedPostgres({databaseDir:join(runRoot,'db'),user:'synthetic',password,port,persistent:false,autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});
const brokerSecret=randomBytes(48).toString('base64url');
const realUpstream=process.env.SENIORS_PORTAL_TEST_SYNAPSE_ORIGIN;
if(realUpstream){const u=new URL(realUpstream);assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');assert.equal(u.pathname,'/');assert.ok(!u.username&&!u.password&&!u.search&&!u.hash);assert.ok(process.env.SENIORS_PORTAL_TEST_SYNAPSE_ADMIN_TOKEN);assert.ok(/\.synthetic\.invalid$/.test(process.env.SENIORS_PORTAL_TEST_SYNAPSE_SERVER||''));}
let server,next,pool,brokerPool,db,pass=0,brokerHits=0;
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
 const env={...process.env,DATABASE_URL:uri,DIRECT_URL:uri,AUTH_SECRET:randomBytes(48).toString('hex'),SENIORS_ISOLATED_TEST_DB:'1',SENIORS_MESSAGES_POLICY_ENABLED:'1',SENIORS_MATRIX_GATEWAY_ENABLED:'1',SENIORS_MATRIX_BROKER_TOKEN:brokerSecret,SENIORS_MATRIX_UPSTREAM_URL:realUpstream||'http://127.0.0.1:1'};
 delete env.DATABASE_SSL_CA;delete env.DATABASE_SSL_CA_PATH;delete env.VERCEL_ENV;delete env.VERCEL_URL;
 if(realUpstream){
  brokerPool=new Pool({connectionString:uri.replace(/\/synthetic$/,'/matrix_broker')});
  await brokerPool.query(await readFile(join(cwd,'services/seniors-matrix-broker/schema.sql'),'utf8'));
  server=makeBrokerServer({upstream:realUpstream,key:randomBytes(32),secret:randomBytes(48).toString('base64url'),admin:process.env.SENIORS_PORTAL_TEST_SYNAPSE_ADMIN_TOKEN,bearer:brokerSecret,server:process.env.SENIORS_PORTAL_TEST_SYNAPSE_SERVER,timeoutMs:90000},brokerPool);
 }else{
  // Not a fake success path: deliberate unavailable broker used only to assert
  // that denied or malformed requests do not reach services at all.
  server=createServer((_req,res)=>{brokerHits++;res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');});
 }
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 env.SENIORS_MATRIX_BROKER_URL='http://127.0.0.1:'+server.address().port;
 await run(['node_modules/prisma/build/index.js','migrate','deploy'],env);
 pool=new Pool({connectionString:uri});db=new PrismaClient({adapter:new PrismaPg(pool)});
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
 // Trusted database fixture, not a fabricated Matrix room or live delivery claim.
 await db.$executeRaw`INSERT INTO "SeniorsMessageRoom" ("tenantId","memberA","memberB","roomId") VALUES (${f.tenantId},${ids.a},${ids.b},${'!synthetic-auth:'+suffix})`;
 const block=()=>request(policy(slug,'student'),{cookie:a,method:'POST',body:{op:'block',peerId:ids.b,block:true}});
 eq(await block(),200,'block persists through actual authenticated endpoint');eq(await block(),200,'repeat block idempotent');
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
 console.log('TOTAL '+pass+' PASS. '+(realUpstream?'Real broker pending enrollment only.':'Broker unavailable deliberately; no crypto or Matrix delivery tested.'));
 console.log('Secure additional-device recovery, independent reviewer and full E2EE/browser integration remain separate release gates.');
}catch(e){console.error(e?.message||'Portal integration failed');process.exitCode=1;}
finally{
 if(next){const closed=new Promise(r=>next.once('exit',r));next.kill('SIGTERM');await Promise.race([closed,delay(5000)]);}
 if(server)await new Promise(r=>{server.close(r);server.closeAllConnections?.();});
 await db?.$disconnect().catch(()=>{});await pool?.end().catch(()=>{});await brokerPool?.end().catch(()=>{});await pg.stop().catch(()=>{});await rm(runRoot,{recursive:true,force:true}).catch(()=>{});
}
