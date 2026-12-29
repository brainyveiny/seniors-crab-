// Real Synapse, real SDK + broker and actual HTTP requests through compiled
// gateway. Seniors auth and policy injected synthetic fixtures for isolation;
// SQL policy independently covered in test-seniors-messages-policy.mjs.
import assert from 'node:assert/strict';import {createServer} from 'node:http';import {randomBytes} from 'node:crypto';import {readFile} from 'node:fs/promises';import {createRequire} from 'node:module';
import {handleBroker,approveDevice,revokeDevice,makeBrokerServer} from '../services/seniors-matrix-broker/broker.mjs';
const require=createRequire(import.meta.url);const ts=require('typescript');const {NextRequest,NextResponse}=require('next/server');
const {PGlite}=await import(process.env.SENIORS_PGLITE_MODULE||'@electric-sql/pglite');const {createClient,SyncState}=await import(process.env.SENIORS_MATRIX_SDK_MODULE||'matrix-js-sdk');
const sdkCrypto=await import(process.env.SENIORS_MATRIX_CRYPTO_MODULE||'matrix-js-sdk/lib/crypto-api/index.js');const verif=await import(process.env.SENIORS_MATRIX_VERIFICATION_MODULE||'matrix-js-sdk/lib/crypto-api/verification.js');
const db=new PGlite(),pool={query:(q,v)=>db.query(q,v),connect:async()=>({query:(q,v)=>db.query(q,v),release(){}})};
const upstream='http://127.0.0.1:8397',adminPassword='SyntheticBrokerAdmin1!';
const admin=await fetch(upstream+'/_matrix/client/v3/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'m.login.password',identifier:{type:'m.id.user',user:'syntheticbrokeradmin'},password:adminPassword})});
assert.ok(admin.ok);const adminAuth=await admin.json();
const cfg={upstream,key:randomBytes(32),secret:randomBytes(48).toString('base64url'),admin:adminAuth.access_token,bearer:randomBytes(48).toString('base64url'),server:'broker.synthetic.invalid',timeoutMs:60000};
await db.exec(await readFile('services/seniors-matrix-broker/schema.sql','utf8'));
const broker=makeBrokerServer(cfg,pool);await new Promise(r=>broker.listen(0,'127.0.0.1',r));
const actorA={tenantId:'test-school',userId:'student-a',role:'student'},actorB={tenantId:'test-school',userId:'student-b',role:'student'},actorC={tenantId:'test-school',userId:'stranger',role:'student'};
const byId=new Map([actorA,actorB,actorC].map(a=>[a.userId,a]));let allowed=true,blocked=false;const roomBindings=new Map();
const eligible=(a,b)=>allowed&&[a.userId,b].sort().join('|')==='student-a|student-b';
const find=(a,roomId)=>{const room=roomBindings.get(roomId);if(!room||!room.members.includes(a.userId))return null;const peer=room.members.find(x=>x!==a.userId);return eligible(a,peer)?{roomId,peerId:peer,blocked,blockedAt:blocked?new Date():null}:null;};
const policy={messagesPolicyEnabled:()=>true,mayContact:async(a,b)=>eligible(a,b),getAuthorizedRoom:async(a,r)=>find(a,r),getRoomForPeer:async(a,b)=>[...roomBindings.keys()].map(r=>find(a,r)).find(x=>x?.peerId===b)||null,bindProvisionedRoom:async(a,b,r)=>{if(!eligible(a,b)||blocked)return false;roomBindings.set(r,{members:[a.userId,b]});return true},mayShareTopic:async()=>false};
function auth(req){const a=byId.get(req.headers.get('x-synthetic-account'));return a?{tenantId:a.tenantId,session:{userId:a.userId,tenant:'test-school',role:'student'}}:NextResponse.json({error:'Unauthenticated'},{status:401});}
const modules={'@/infrastructure/seniors/seniors-api-auth':{requireStudentApi:auth,requireTeacherApi:()=>NextResponse.json({}, {status:401}),requireParentApi:()=>NextResponse.json({}, {status:401}),isApiError:v=>v instanceof NextResponse},'@/infrastructure/seniors/rate-limit':{enforceDistributedRateLimit:async()=>null},'@/infrastructure/seniors/seniors-messages-policy':policy};
function load(file){const code=ts.transpileModule(require('fs').readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;const mod={exports:{}};new Function('require','module','exports',code)((name)=>modules[name]??require(name),mod,mod.exports);return mod.exports;}
const rules=load('src/infrastructure/seniors/seniors-matrix-gateway.ts');modules['@/infrastructure/seniors/seniors-matrix-gateway']=rules;
modules['@/infrastructure/seniors/seniors-messages-release']=load('src/infrastructure/seniors/seniors-messages-release.ts');
const transport=load('src/infrastructure/seniors/seniors-matrix-transport.ts');
Object.assign(process.env,{SENIORS_MESSAGES_RELEASE_APPROVED:'1',SENIORS_MESSAGES_POLICY_ENABLED:'1',SENIORS_MATRIX_GATEWAY_ENABLED:'1',SENIORS_ISOLATED_TEST_DB:'1',SENIORS_MATRIX_UPSTREAM_URL:upstream,SENIORS_MATRIX_BROKER_URL:'http://127.0.0.1:'+broker.address().port,SENIORS_MATRIX_BROKER_TOKEN:cfg.bearer});
let gatewayOrigin;const traces=new Set();
const gateway=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,gatewayOrigin),parts=url.pathname.split('/').filter(Boolean).map(decodeURIComponent),operation=parts[5]; // /api/tenants/test-school/seniors/messages/session
  const method=req.method,headers=new Headers(req.headers);let buf=Buffer.alloc(0);for await(const chunk of req)buf=Buffer.concat([buf,chunk]);
  const r=new NextRequest(url,{method,headers,...(method!=='GET'&&method!=='HEAD'?{body:buf}: {})});
  const role=url.searchParams.get('role')||parts[6]||'student',slug=parts[2];
  let out;
  if(operation==='session')out=await transport.matrixSession(r,slug,role);
  else if(operation==='rooms')out=await transport.matrixRoom(r,slug,role);
  else if(operation==='report')out=await transport.matrixReport(r,slug,role);
  else if(operation==='matrix'||operation==='enrollment'){
   const path=parts.slice(8);
   traces.add(method+' '+path.map(x=>x.startsWith('@')?':user':x.startsWith('!')?':room':x.startsWith('$')?':event':x).join('/'));
   out=await (operation==='matrix'?transport.matrixProxy:transport.matrixEnrollmentProxy)(r,slug,parts[6],parts[7],path);
  }else out=NextResponse.json({error:'Missing'},{status:404});
  res.writeHead(out.status,Object.fromEntries(out.headers));res.end(await out.text());
 }catch{res.writeHead(500);res.end('{}');}
});
await new Promise(r=>gateway.listen(0,'127.0.0.1',r));gatewayOrigin='http://localhost:'+gateway.address().port;
const prefix=gatewayOrigin+'/api/tenants/test-school/seniors/messages';
const proofMap=new Map([actorA,actorB,actorC].map(a=>[a.userId,randomBytes(32).toString("hex")]));
const post=async(actor,path,body)=>{const r=await fetch(prefix+'/'+path+'?role=student',{method:'POST',headers:{'Content-Type':'application/json','x-synthetic-account':actor.userId,'X-Seniors-Device-Proof':proofMap.get(actor.userId),Origin:gatewayOrigin},body:JSON.stringify(body)});const data=await r.json();return {status:r.status,data};};
const quiet={debug(){},info(){},warn(){},error(){},log(){},trace(){},getChild(){return this;}};
let clients=[];async function waitFor(fn,label,timeout=90000){const start=Date.now();while(Date.now()-start<timeout){try{const v=await fn();if(v)return v}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(label+' timed out');}
async function enroll(a,d){
 const r=await post(a,'session',{op:'request-enrollment',deviceId:d});assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.pending,true);assert.equal(r.data.accessToken,'seniors-gateway-only');assert.equal(r.data.upstreamAccessToken,undefined);
 const base=r.data.baseUrl;let activeBase=base,revision='';
 const fetchFn=async(input,options={})=>{
  const src=new URL(typeof input==='string'?input:input.url??String(input));
  assert.equal(src.origin,gatewayOrigin);
  const routed=new URL(activeBase+src.pathname.slice(new URL(base).pathname.length)+src.search);
  const headers=new Headers(options.headers);headers.set('x-synthetic-account',a.userId);headers.set('Origin',gatewayOrigin);headers.set('X-Seniors-Device-Proof',proofMap.get(a.userId));
  if(routed.pathname.includes('/send/m.room.encrypted/'))headers.set('X-Seniors-Device-Roster',revision);
  const result=await fetch(routed,{...options,headers});
  if(!result.ok&&![404,429].includes(result.status))console.log('Gateway upstream status',result.status,options.method||'GET',routed.pathname.split('/').slice(8,13).join('/').replace(/[@!][^/]+/g,':id'));
  return result;
 };
 const client=createClient({baseUrl:base,userId:r.data.userId,deviceId:d,accessToken:r.data.accessToken,logger:quiet,fetchFn,verificationMethods:['m.sas.v1']});clients.push(client);
 await client.initRustCrypto({useIndexedDB:false});await client.startClient({initialSyncLimit:1});
 await waitFor(()=>[SyncState.Prepared,SyncState.Syncing].includes(client.getSyncState()),'enrollment restricted sync');
 const crypto=client.getCrypto();await crypto.bootstrapCrossSigning({authUploadDeviceSigningKeys:async cb=>cb(null)});
 await waitFor(()=>crypto.isCrossSigningReady(),'enrollment cross signing');
 const k=await crypto.getOwnDeviceKeys(),master=await crypto.getCrossSigningKeyId();
 const proof={ed25519Key:k.ed25519,curve25519Key:k.curve25519,masterKey:master};
 await approveDevice(cfg,pool,a,d,proof,'synthetic-reviewer');
 const normal=await post(a,'session',{op:'open',deviceId:d});assert.equal(normal.status,200);assert.equal(normal.data.accessToken,'seniors-gateway-only');
 activeBase=normal.data.baseUrl; // same live crypto instance; production adapter uses encrypted key store.
 const verify=await post(a,'session',{op:'verify-enrollment',deviceId:d,userId:r.data.userId,...proof});assert.deepEqual(verify.data,{verified:true});
 return {a,d,client,crypto,mxid:r.data.userId,setRevision:r=>revision=r,normal:activeBase};
}
try {
 const a=await enroll(actorA,'DEVICE-ALPHA'),b=await enroll(actorB,'DEVICE-BETA');
 console.log('PASS real HTTP enrollment gate, restricted SDK bootstrap, no exposed upstream token, actual approved proof');
 const forbidden=await post(actorA,'rooms',{deviceId:a.d,peerId:actorC.userId});assert.equal(forbidden.status,404);
 let rr=await post(actorA,'rooms',{deviceId:a.d,peerId:actorB.userId});assert.equal(rr.status,200,JSON.stringify(rr));const room=rr.data.room.roomId;
 await waitFor(()=>a.client.getRoom(room)?.getJoinedMembers().length===2&&b.client.getRoom(room)?.getMyMembership()==='join','authorized room sync');
 assert.ok(await a.crypto.isEncryptionEnabledInRoom(room));
 for(const peer of [a,b]){const out=await post(peer.a,'session',{op:'room-device-roster',deviceId:peer.d,roomId:room});assert.equal(out.status,200);assert.equal(out.data.devices.length,2);peer.setRevision(out.data.revision);}
 console.log('PASS actual HTTP room provision and filtered sync, live exact membership and current approved roster');
 const incoming=new Promise(resolve=>b.client.once(sdkCrypto.CryptoEvent.VerificationRequestReceived,resolve));
 const ar=await a.crypto.requestDeviceVerification(b.mxid,b.d),br=await Promise.race([incoming,new Promise((_,rej)=>setTimeout(()=>rej(Error('No SAS request')),45000))]);
 await br.accept();await waitFor(()=>ar.phase===verif.VerificationPhase.Ready,'SAS ready');
 const av=await ar.startVerification('m.sas.v1'),bv=await waitFor(()=>br.verifier,'remote verifier');
 const ap=av.verify(),bp=bv.verify();const aa=await waitFor(()=>av.getShowSasCallbacks(),'SAS A'),bb=await waitFor(()=>bv.getShowSasCallbacks(),'SAS B');assert.deepEqual(aa.sas.decimal,bb.sas.decimal);await Promise.all([aa.confirm(),bb.confirm(),ap,bp]);
 await waitFor(async()=>(await a.crypto.getUserVerificationStatus(b.mxid)).isVerified()&&(await b.crypto.getUserVerificationStatus(a.mxid)).isVerified(),'mutual verification');
 console.log('PASS one-time approved peer SAS through gateway');
 a.crypto.setDeviceIsolationMode(new sdkCrypto.OnlySignedDevicesIsolationMode());b.crypto.setDeviceIsolationMode(new sdkCrypto.OnlySignedDevicesIsolationMode());
 const message='Synthetic message only: refraction';
 const sent=await a.client.sendEvent(room,'m.room.message',{msgtype:'m.text',body:message},'synthetic-txn-1');
 const event=await waitFor(async()=>{const e=b.client.getRoom(room)?.findEventById(sent.event_id);if(!e)return false;await b.client.decryptEventIfNeeded(e);return e.isDecryptionFailure()||e.getType()!=='m.room.message'?false:e;},'recipient decryption');
 assert.equal(event.getContent().body,message);
 assert.ok(event.isEncrypted());
 console.log('PASS actual encrypted message traversed policy HTTP gateway + broker epoch dispatch + Synapse, recipient SDK decrypts');
 // A second device can provision public keys but must not receive any
 // existing conversation or unsolicited same-account to-device traffic.
 const secondId='DEVICE-SECOND', secondProof=randomBytes(32).toString('hex');
 const second=await fetch(prefix+'/session?role=student',{method:'POST',headers:{'Content-Type':'application/json','x-synthetic-account':a.a.userId,'X-Seniors-Device-Proof':secondProof,Origin:gatewayOrigin},body:JSON.stringify({op:'request-enrollment',deviceId:secondId})});
 assert.equal(second.status,200);const pending=await second.json();assert.equal(pending.pending,true);
 const approved=await handleBroker('/v1/enrollment/session',{actor:a.a,deviceId:a.d,deviceProof:proofMap.get(a.a.userId)},cfg,pool);
 assert.equal(approved.approved,true);
 async function inject(type,content,tx){
  const response=await fetch(upstream+'/_matrix/client/v3/sendToDevice/'+encodeURIComponent(type)+'/'+tx,{method:'PUT',headers:{Authorization:'Bearer '+approved.upstreamAccessToken,'Content-Type':'application/json'},body:JSON.stringify({messages:{[a.mxid]:{[secondId]:content}}})});
  assert.equal(response.status,200,'synthetic upstream fixture inject');
 }
 await inject('m.room.encrypted',{algorithm:'m.olm.v1.curve25519-aes-sha2',sender_key:'synthetic-key',ciphertext:{'synthetic-target':{body:'synthetic-ciphertext',type:0}}},'pending-cipher');
 await inject('m.key.verification.done',{transaction_id:'synthetic-unsolicited'},'pending-sas');
 const headers={'x-synthetic-account':a.a.userId,'X-Seniors-Device-Proof':secondProof};
 // Observe that both fixture events truly reached the upstream mailbox.
 const direct=await handleBroker('/v1/enrollment/request',{actor:a.a,deviceId:secondId,deviceProof:secondProof},cfg,pool);
 const upstreamRead=await fetch(upstream+'/_matrix/client/v3/sync?timeout=0',{headers:{Authorization:'Bearer '+direct.upstreamAccessToken}});
 assert.equal(upstreamRead.status,200);const raw=await upstreamRead.json();
 assert.ok(raw.to_device.events.some(e=>e.type==='m.room.encrypted'&&e.sender===a.mxid));
 assert.ok(raw.to_device.events.some(e=>e.type==='m.key.verification.done'&&e.sender===a.mxid));
 const read=await fetch(pending.baseUrl+'/_matrix/client/v3/sync?timeout=0',{headers});
 assert.equal(read.status,200);const synced=await read.json();
 assert.deepEqual(synced.rooms,{join:{}});assert.deepEqual(synced.to_device,{events:[]});
 const history=await fetch(pending.baseUrl+'/_matrix/client/v3/rooms/'+encodeURIComponent(room)+'/messages',{headers});
 assert.equal(history.status,403);
 const existingMaster=await a.crypto.getCrossSigningKeyId();
 const reset=await fetch(pending.baseUrl+'/_matrix/client/v3/keys/device_signing/upload',{method:'POST',headers:{...headers,'Content-Type':'application/json',Origin:gatewayOrigin},body:JSON.stringify({master_key:{user_id:a.mxid,usage:['master'],keys:{['ed25519:'+existingMaster]:existingMaster}}})});
 assert.notEqual(reset.status,200,'pending device cannot reset an established master');
 assert.equal(await a.crypto.getCrossSigningKeyId(),existingMaster);
 const normal=await fetch(prefix+'/session?role=student',{method:'POST',headers:{...headers,'Content-Type':'application/json',Origin:gatewayOrigin},body:JSON.stringify({op:'open',deviceId:secondId})});
 assert.notEqual(normal.status,200);
 await revokeDevice(cfg,pool,a.a,secondId,'synthetic-reviewer');
 const revoked=await fetch(pending.baseUrl+'/_matrix/client/v3/sync?timeout=0',{headers});
 assert.notEqual(revoked.status,200);
 console.log('PASS real Synapse pending second-device excludes room history and same-account to-device events; revoked device denied');

 const unauth=await fetch(a.normal+'/_matrix/client/v3/sync');assert.equal(unauth.status,401);
 const blockedSend=await fetch(a.normal+'/_matrix/client/v3/rooms/'+encodeURIComponent(room)+'/send/m.room.message/bad',{method:'PUT',headers:{Origin:gatewayOrigin,'x-synthetic-account':a.a.userId,'X-Seniors-Device-Proof':proofMap.get(a.a.userId),'Content-Type':'application/json'},body:'{"body":"bad"}'});assert.equal(blockedSend.status,403);
 blocked=true;
 const report=await post(b.a,'report',{deviceId:b.d,roomId:room,eventId:sent.event_id,reason:'bullying'});assert.equal(report.status,200);
 console.log('PASS direct no-auth/plaintext denied, metadata-only reporting after block');
 allowed=false;const noRoom=await fetch(a.normal+'/_matrix/client/v3/rooms/'+encodeURIComponent(room)+'/messages',{headers:{'x-synthetic-account':a.a.userId,'X-Seniors-Device-Proof':proofMap.get(a.a.userId)}});assert.equal(noRoom.status,403);
 console.log('PASS prior room denied immediately after synthetic school relationship revoked');
}catch(e){console.error(e?.stack||'HTTP integration failure');process.exitCode=1;}
finally{for(const c of clients)c.stopClient();await new Promise(r=>gateway.close(r));await new Promise(r=>broker.close(r));await db.close();}
