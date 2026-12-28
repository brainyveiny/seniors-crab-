import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {handleBroker,approveDevice,revokeDevice} from '../services/seniors-matrix-broker/broker.mjs';
const {PGlite}=await import(process.env.SENIORS_PGLITE_MODULE||'@electric-sql/pglite');
const {createClient,SyncState}=await import(process.env.SENIORS_MATRIX_SDK_MODULE||'matrix-js-sdk');
const db=new PGlite(),pool={query:(q,v)=>db.query(q,v),connect:async()=>({query:(q,v)=>db.query(q,v),release(){}})};
const upstream='http://127.0.0.1:8397';
const adminPassword='SyntheticBrokerAdmin1!';
const response=await fetch(upstream+'/_matrix/client/v3/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'m.login.password',identifier:{type:'m.id.user',user:'syntheticbrokeradmin'},password:adminPassword})});
assert.ok(response.ok);const auth=await response.json();
const cfg={upstream,key:randomBytes(32),secret:randomBytes(48).toString('base64url'),admin:auth.access_token,bearer:randomBytes(48).toString('base64url'),server:'broker.synthetic.invalid',timeoutMs:60000};
const quiet={debug(){},info(){},warn(){},error(){},log(){},trace(){},getChild(){return this;}};
const clients=[];
async function wait(fn,label,timeout=60000){const t=Date.now();while(Date.now()-t<timeout){try{if(await fn())return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(label+' timed out')}
async function enrollment(a,d){
 const deviceProof=randomBytes(32).toString('hex');
 const request=(path,extra)=>handleBroker(path,{actor:a,deviceId:d,deviceProof,...extra},cfg,pool);
 const pending=await request('/v1/enrollment/request');
 assert.ok(pending.pending);
 assert.equal((await request('/v1/enrollment/session')).approved,false);
 let crossSigningBrokerCalls=0;
 const fetchFn=async (input,init)=>{
  const u=new URL(typeof input==='string'?input:input.url??String(input));
  assert.equal(u.origin,upstream);
  if(u.pathname.endsWith('/keys/device_signing/upload')){
   crossSigningBrokerCalls++;
   const keys=JSON.parse(init.body);
   const result=await request('/v1/enrollment/cross-sign',{keys});
   return new Response('{}',{status:result.uploaded===true?200:503,headers:{'Content-Type':'application/json'}});
  }
  return fetch(input,init);
 };
 const client=createClient({baseUrl:upstream,userId:pending.userId,deviceId:d,accessToken:pending.upstreamAccessToken,logger:quiet,fetchFn});
 clients.push(client);
 await client.initRustCrypto({useIndexedDB:false});await client.startClient({initialSyncLimit:1});
 await wait(()=>[SyncState.Prepared,SyncState.Syncing].includes(client.getSyncState()),'sync');
 const cryptoApi=client.getCrypto();
 await cryptoApi.bootstrapCrossSigning({authUploadDeviceSigningKeys:async cb=>cb(null)});
 await wait(()=>cryptoApi.isCrossSigningReady(),'cross signing');
 const k=await cryptoApi.getOwnDeviceKeys(),master=await cryptoApi.getCrossSigningKeyId();assert.ok(k.ed25519&&k.curve25519&&master);
 assert.ok(crossSigningBrokerCalls>=1);
 const proof={ed25519Key:k.ed25519,curve25519Key:k.curve25519,masterKey:master};
 await assert.rejects(approveDevice(cfg,pool,a,d,{...proof,masterKey:'wrong'},'synthetic-reviewer'));
 await approveDevice(cfg,pool,a,d,proof,'synthetic-reviewer');
 assert.equal((await request('/v1/enrollment/session')).approved,true);
 assert.equal((await request('/v1/enrollment/verify',{matrixUserId:pending.userId,...proof})).verified,true);
 console.log('PASS actual Synapse user/device creation and SDK cross signing through broker-held UIA, independent approval of exact public key fingerprints');
 return {pending,proof,client,request};
}
try {
 await db.exec(await readFile('services/seniors-matrix-broker/schema.sql','utf8'));
 const a={tenantId:'school-real',userId:'student-one',role:'student'},b={tenantId:'school-real',userId:'student-two',role:'student'};
 const da='DEVICE-ALPHA',dbb='DEVICE-BETA';
 const aa=await enrollment(a,da),bb=await enrollment(b,dbb);
 console.log('Starting private room provision');
 const room=await aa.request('/v1/rooms/provision',{peerId:b.userId});
 console.log('Actual room provision returned');
 const again=await bb.request('/v1/rooms/provision',{peerId:a.userId});assert.equal(again.roomId,room.roomId);
 await wait(()=>aa.client.getRoom(room.roomId)?.getJoinedMembers().length===2&&bb.client.getRoom(room.roomId)?.getMyMembership()==='join','room membership');
 assert.ok(await aa.client.getCrypto().isEncryptionEnabledInRoom(room.roomId));
 assert.equal((await aa.request('/v1/enrollment/verify-sender',{roomId:room.roomId,matrixUserId:bb.pending.userId,ed25519Key:bb.proof.ed25519Key})).verified,true);
 assert.equal((await aa.request('/v1/enrollment/verify-sender',{roomId:room.roomId,matrixUserId:bb.pending.userId,ed25519Key:'forged'})).verified,false);
 console.log('PASS actual Synapse non-federated encrypted two-member room, canonical idempotent provisioning, exact approved sender device check');
 const revocation=await revokeDevice(cfg,pool,b,dbb,'synthetic-reviewer');assert.equal(revocation.upstreamRevoked,true);
 await assert.rejects(bb.request('/v1/enrollment/session'));
 console.log('PASS broker enrollment revoked and future access denied; past delivered plaintext cannot be erased');
}finally{for(const c of clients)c.stopClient();await db.close();}
