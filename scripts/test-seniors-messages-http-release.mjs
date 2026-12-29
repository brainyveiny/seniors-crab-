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
const context=createContext({process:{env},NextResponse,Response,Request,Headers,
 URL,URLSearchParams,Buffer,AbortSignal,fetch:forbidden('network')});
const stubs={
 'next/server':{NextResponse},
 '@/infrastructure/database/prisma':{getPrismaClient:forbidden('db')},
 '@/infrastructure/seniors/seniors-api-auth':{
   requireStudentApi:forbidden('auth'),requireTeacherApi:forbidden('auth'),
   requireParentApi:forbidden('auth'),requireSchoolAdminApi:forbidden('auth'),
   isApiError:()=>false
 },
 '@/infrastructure/seniors/rate-limit':{enforceDistributedRateLimit:forbidden('rate')}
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
 {context,identifier:id});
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
for(const {path,method,handler} of routes){
 const role=path==='reports'?'school-admin':'student';
 const url=new URL('https://seniors.synthetic.invalid/api/messages?role='+role+'&op=contacts&q=student');
 const req=new Request(url,{method,headers:{origin:url.origin},...(method==='GET'?{}:{body:'{}'})});
 Object.defineProperty(req,'nextUrl',{value:url});
 await handler(req,{params:Promise.resolve({slug:'test-school',role,deviceId:'device_test',path:['_matrix','client','v3','sync']})});
}
assert.deepEqual(calls,{auth:routes.length,db:0,rate:0,network:0});
console.log('PASS:',routes.length,'positive-control invocations reached authorization with every flag enabled.');
