// Executes the real Route Handler modules under each disabled flag combination.
// Only external NextResponse/auth/DB/rate-limit/network boundaries are stubbed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import {createContext,SourceTextModule,SyntheticModule} from 'node:vm';

const root=resolve(import.meta.dirname,'..');
const env={};
const calls={auth:0,db:0,rate:0,network:0};
const forbidden=name=>()=>{calls[name]++;throw Error('Unexpected '+name+' access');};
class NextResponse extends Response {
 static json(data,options){return new this(JSON.stringify(data),options);}
}
let enrollmentScenario=null, positiveAuthControl=false, consentScenario=null;
const syntheticActor={tenantId:'test-school',session:{userId:'student-test'}};
const own='@student-test:matrix.synthetic.invalid';
const context=createContext({process:{env},NextResponse,Response,Request,Headers,
 URL,URLSearchParams,Buffer,AbortSignal,fetch:async(url,options)=>{
 if(!enrollmentScenario)return forbidden('network')();
 const u=new URL(url);
 if(u.hostname==='broker.synthetic.invalid'){
  assert.equal(u.pathname,'/v1/enrollment/request');
  const body=JSON.parse(options.body);assert.equal(body.deviceProof,'a'.repeat(64));assert.equal(body.actor.userId,'student-test');
  enrollmentScenario.brokerCalls++;
  if(enrollmentScenario.brokerCalls>1&&enrollmentScenario.revoke)return new Response('{}',{status:403});
  return Response.json({pending:true,deviceId:'device_test',userId:own,upstreamAccessToken:'synthetic-token'});
 }
 assert.equal(u.hostname,'matrix.synthetic.invalid');
 assert.equal(u.pathname,'/_matrix/client/v3/sync');
 assert.equal(options.headers.Authorization,'Bearer synthetic-token');
 assert.deepEqual(JSON.parse(u.searchParams.get('filter')).room.rooms,[]);
 enrollmentScenario.upstreamCalls++;
 return Response.json({next_batch:'n1',rooms:{join:{'!private:matrix.synthetic.invalid':{timeline:{events:[{type:'m.room.encrypted',content:{ciphertext:'secret'}}]}}}},to_device:{events:[{type:'m.room.encrypted',sender:own,content:{ciphertext:'private-room-key'}},{type:'m.key.verification.done',sender:own,content:{transaction_id:'tx123'}},{type:'m.room.encrypted',sender:'@outsider:matrix.synthetic.invalid'}]},device_lists:{changed:[own,'@outsider:matrix.synthetic.invalid']},device_one_time_keys_count:{signed_curve25519:3},device_unused_fallback_key_types:['signed_curve25519']});
}});
const denyPositiveAuth=()=>{if(!positiveAuthControl)return forbidden('auth')();calls.auth++;return NextResponse.json({error:'Unauthorized'},{status:401});};
const stubs={
 'next/server':{NextResponse},
 '@/infrastructure/database/prisma':{getPrismaClient:forbidden('db')},
 '@/infrastructure/seniors/seniors-api-auth':{
   requireStudentApi:()=>{if(consentScenario){consentScenario.authCalls++;return syntheticActor;}if(!enrollmentScenario)return denyPositiveAuth();enrollmentScenario.authCalls++;if(enrollmentScenario.upstreamCalls&&enrollmentScenario.portalChange==='revoked')return NextResponse.json({error:'Session revoked'},{status:401});if(enrollmentScenario.upstreamCalls&&enrollmentScenario.portalChange==='different-user')return {...syntheticActor,session:{userId:'different-student'}};if(enrollmentScenario.upstreamCalls&&enrollmentScenario.portalChange==='different-school')return {...syntheticActor,tenantId:'different-school'};return syntheticActor;},requireTeacherApi:denyPositiveAuth,
   requireParentApi:denyPositiveAuth,requireSchoolAdminApi:denyPositiveAuth,
   isApiError:v=>v instanceof NextResponse
 },
 '@/infrastructure/seniors/guardian-consent':{requireGuardianConsent:async(tenantId,userId,feature)=>{
   assert.ok(consentScenario,'Unexpected guardian consent access');
   assert.equal(tenantId,'test-school');assert.equal(userId,'student-test');assert.equal(feature,'messaging');
   consentScenario.checks++;
   // The actual service returns false both for absent and unavailable consent.
   return false;
 }},
 '@/infrastructure/seniors/rate-limit':{enforceDistributedRateLimit:()=>enrollmentScenario?null:forbidden('rate')()}
};
const modules=new Map();
function load(specifier,ref){
 const id=specifier in stubs?specifier:specifier.startsWith('@/')?
  resolve(root,'src',specifier.slice(2))+'.ts':
  specifier.startsWith('.')?resolve(dirname(ref),specifier)+'.ts':specifier;
 if(modules.has(id))return modules.get(id);
 const stub=stubs[id];
 const m=stub?new SyntheticModule(Object.keys(stub),function(){
   for(const [key,value] of Object.entries(stub))this.setExport(key,value);
 },{context,identifier:id}):new SourceTextModule(
 stripTypeScriptTypes(readFileSync(id,'utf8'),{mode:'strip'}),
 {context,identifier:id,importModuleDynamically:async(specifier,referrer)=>{
   const dependency=load(specifier,referrer.identifier);
   if(dependency.status==='unlinked')await dependency.link((s,r)=>load(s,r.identifier));
   if(dependency.status==='linked')await dependency.evaluate();
   return dependency;
 }});
 modules.set(id,m);return m;
}
const pathBase=resolve(root,'src/app/api/tenants/[slug]/seniors/messages');
const entries=[
 ['policy','GET'],['policy','POST'],['session','POST'],
 ['rooms','POST'],['report','POST'],['reports','GET'],
 ...['matrix','enrollment'].flatMap(lane=>['GET','POST','PUT'].map(method=>[lane+'/[role]/[deviceId]/[...path]',method]))
];
const routes=[];
for(const [path,method] of entries){
 const id=resolve(pathBase,path,'route.ts');
 const m=load(id);
 if(m.status==='unlinked')await m.link((s,r)=>load(s,r.identifier));
 if(m.status==='linked')await m.evaluate();
 routes.push({path,method,handler:m.namespace[method]});
}
const keys=['SENIORS_MESSAGES_RELEASE_APPROVED','SENIORS_MESSAGES_POLICY_ENABLED','SENIORS_MATRIX_GATEWAY_ENABLED'];
let checks=0;
for(const a of [undefined,'0','1','true',''])for(const p of [undefined,'0','1','true',''])for(const g of [undefined,'0','1','true','']){
 const values=[a,p,g];
 if(values.every(v=>v==='1'))continue;
 for(const [i,key] of keys.entries()){if(values[i]===undefined)delete env[key]; else env[key]=values[i];}
 // Isolation/fully configured broker must not bypass the release gate.
 Object.assign(env,{SENIORS_ISOLATED_TEST_DB:'1',SENIORS_MATRIX_BROKER_TOKEN:'x'.repeat(64),
 SENIORS_MATRIX_UPSTREAM_URL:'https://matrix.synthetic.invalid',SENIORS_MATRIX_BROKER_URL:'https://broker.synthetic.invalid'});
 for(const {path,method,handler} of routes){
  for(const role of path==='reports'?['school-admin']:['student','teacher','parent']){
   const nextUrl=new URL('https://seniors.synthetic.invalid/api/messages?role='+role+'&op=contacts&q=student');
   const req=new Request(nextUrl,{method,headers:{origin:nextUrl.origin},...(method==='GET'?{}:{body:'{}'})});
   Object.defineProperty(req,'nextUrl',{value:nextUrl});
   const response=await handler(req,{params:Promise.resolve({slug:'test-school',role,deviceId:'device_test',path:['_matrix','client','v3','sync']})});
   assert.equal(response.status,503,path+' '+method+' '+role+' '+values);
   assert.equal(response.headers.get('cache-control'),'private, no-store');
   const body=await response.json();assert.equal(typeof body.error,'string');
   checks++;
  }
 }
}
assert.deepEqual(calls,{auth:0,db:0,rate:0,network:0});
console.log('PASS:',checks,'real disabled-route invocations; no auth, database, rate-limit or network access.');
// Positive control: all exact enable flags must allow the code to reach its
// authorization boundary, not simply return a permanent 503.
for(const key of keys)env[key]='1';
positiveAuthControl=true;
for(const {path,method,handler} of routes){
 const role=path==='reports'?'school-admin':'student';
 const url=new URL('https://seniors.synthetic.invalid/api/messages?role='+role+'&op=contacts&q=student');
 const req=new Request(url,{method,headers:{origin:url.origin},...(method==='GET'?{}:{body:'{}'})});
 Object.defineProperty(req,'nextUrl',{value:url});
 const response=await handler(req,{params:Promise.resolve({slug:'test-school',role,deviceId:'device_test',path:['_matrix','client','v3','sync']})});
 assert.equal(response.status,401,path+' authorization boundary');
}
positiveAuthControl=false;
assert.deepEqual(calls,{auth:routes.length,db:0,rate:0,network:0});
console.log('PASS:',routes.length,'positive-control invocations reached authorization with every flag enabled.');

// With enabled flags, an authenticated synthetic student without active guardian
// consent (including unavailable consent store) cannot start a messaging session.
const sessionRoute=routes.find(r=>r.path==='session'&&r.method==='POST');
for(const kind of ['missing','unavailable']){
 consentScenario={kind,authCalls:0,checks:0};
 const url=new URL('https://seniors.synthetic.invalid/api/messages?role=student');
 const req=new Request(url,{method:'POST',body:'{}',headers:{origin:url.origin}});
 Object.defineProperty(req,'nextUrl',{value:url});
 const denied=await sessionRoute.handler(req,{params:Promise.resolve({slug:'test-school'})});
 assert.equal(denied.status,403);
 assert.equal(denied.headers.get('cache-control'),'private, no-store');
 assert.equal((await denied.json()).consentRequired,'messaging');
 assert.equal(consentScenario.authCalls,1);assert.equal(consentScenario.checks,1);
}
consentScenario=null;
assert.deepEqual(calls,{auth:routes.length,db:0,rate:0,network:0});
console.log('PASS: 2 student messaging consent-denial checks; no broker calls.');

// Enabled pending enrollment route: fake authorization and upstream boundaries,
// real route handler and real filter. Never disclose room/key/SAS payloads
// before the reviewed trusted-device ceremony is implemented.
const pendingRoute=routes.find(r=>r.path.startsWith('enrollment/')&&r.method==='GET');
async function pendingSync(revoke,portalChange){
 enrollmentScenario={brokerCalls:0,upstreamCalls:0,authCalls:0,revoke,portalChange};
 const url=new URL('https://seniors.synthetic.invalid/api/messages?timeout=100');
 const req=new Request(url,{headers:{'X-Seniors-Device-Proof':'a'.repeat(64)}});
 Object.defineProperty(req,'nextUrl',{value:url});
 return pendingRoute.handler(req,{params:Promise.resolve({slug:'test-school',role:'student',deviceId:'device_test',path:['_matrix','client','v3','sync']})});
}
let response=await pendingSync(false);
assert.equal(response.status,200);
let data=await response.json();
assert.deepEqual(data.rooms,{join:{}});
assert.deepEqual(data.to_device,{events:[]});
assert.deepEqual(data.device_lists,{changed:[own]});
assert.deepEqual(data.device_one_time_keys_count,{signed_curve25519:3});
assert.deepEqual(data.device_unused_fallback_key_types,['signed_curve25519']);
assert.equal(enrollmentScenario.brokerCalls,2);
assert.equal(enrollmentScenario.upstreamCalls,1);
response=await pendingSync(true);
assert.equal(response.status,503);
data=await response.json();
assert.equal(data.to_device,undefined);
assert.equal(data.rooms,undefined);
assert.equal(enrollmentScenario.brokerCalls,2);
assert.equal(enrollmentScenario.upstreamCalls,1);
console.log('PASS: 13 enabled pending-route sync checks: own-account ciphertext, unsolicited SAS, foreign device list and revoked long-poll response withheld; public crypto key counts retained.');

for(const [change,status] of [['revoked',401],['different-user',403],['different-school',403]]){
 response=await pendingSync(false,change);
 assert.equal(response.status,status,change+' must drop pending sync response');
 data=await response.json();
 assert.equal(data.next_batch,undefined);
 assert.equal(data.device_one_time_keys_count,undefined);
 assert.equal(enrollmentScenario.authCalls,2);
 assert.equal(enrollmentScenario.brokerCalls,1);
}
console.log('PASS: 15 additional portal-session expiry/identity-change long-poll checks.');
