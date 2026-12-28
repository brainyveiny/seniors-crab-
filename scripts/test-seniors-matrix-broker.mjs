import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {handleBroker,approveDevice,revokeDevice,makeBrokerServer} from '../services/seniors-matrix-broker/broker.mjs';
const {PGlite}=await import(process.env.SENIORS_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite(); const pool={query:(q,v)=>db.query(q,v),connect:async()=>({query:(q,v)=>db.query(q,v),release(){}})};
const cfg={upstream:'https://matrix.synthetic.invalid',key:randomBytes(32),secret:'s'.repeat(64),admin:'admin-private',bearer:'b'.repeat(64),server:'matrix.synthetic.invalid'};
const accounts=new Map(),devs=new Map(),tokens=new Map(),rooms=new Map(),aliases=new Map();let simulateAmbiguousCreate=false;
const oldFetch=globalThis.fetch;
let fetchCalls=0,checks=0;
function respond(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}})}
const devKey=(user,device)=>user+'|'+device;
globalThis.fetch=async (url,options)=>{
 fetchCalls++;
 const u=new URL(url),p=u.pathname.split('/').filter(Boolean).map(decodeURIComponent),body=options.body?JSON.parse(options.body):{},tok=options.headers.Authorization.slice(7),user=tokens.get(tok);
 assert.equal(u.origin,cfg.upstream);
 if(p.slice(0,4).join('/')==='_synapse/admin/v2/users'){
  if(options.method==='DELETE'&&p[5]==='devices'){assert.equal(tok,cfg.admin);devs.delete(devKey(p[4],p[6]));return respond({});}
  assert.equal(tok,cfg.admin);if(options.method==='GET')return accounts.has(p[4])?respond({admin:false,deactivated:false}):respond({},404);
  accounts.set(p[4],body);return respond({},201);
 }
 if(p.at(-1)==='login'){
  const id=body.identifier.user;assert.equal(body.password,accounts.get(id).password);const token='TOKEN_'+randomBytes(8).toString('hex');tokens.set(token,id);
  devs.set(devKey(id,body.device_id),{ed25519Key:'ed_'+body.device_id,curve25519Key:'curve_'+body.device_id,masterKey:'master_'+id});
  return respond({user_id:id,device_id:body.device_id,access_token:token});
 }
 if(p.at(-1)==='query'){
  assert.ok(user);
  const device_keys={},master_keys={};
  for(const [id,devices] of Object.entries(body.device_keys)){
   device_keys[id]={};for(const d of devices){const proof=devs.get(devKey(id,d));if(!proof)continue;device_keys[id][d]={keys:{['ed25519:'+d]:proof.ed25519Key,['curve25519:'+d]:proof.curve25519Key}};master_keys[id]={user_id:id,usage:['master'],keys:{['ed25519:'+proof.masterKey]:proof.masterKey}}}
  }
  return respond({device_keys,master_keys});
 }
 if(p.includes('directory')&&p.at(-2)==='room'){
  const id=aliases.get(p.at(-1));return id?respond({room_id:id}):respond({},404);
 }
 if(p.at(-1)==='createRoom'){
  assert.ok(user);assert.equal(body.visibility,'private');assert.equal(body.creation_content['m.federate'],false);assert.equal(body.invite.length,1);assert.equal(body.initial_state.find(x=>x.type==='m.room.encryption').content.algorithm,'m.megolm.v1.aes-sha2');
  const id='!room'+(rooms.size+1)+':synthetic.invalid';rooms.set(id,{members:[user],invited:body.invite[0]});
  assert.ok(body.room_alias_name);aliases.set('#'+body.room_alias_name+':'+cfg.server,id);
  if(simulateAmbiguousCreate){simulateAmbiguousCreate=false;throw new DOMException('synthetic timeout','TimeoutError');}
  return respond({room_id:id});
 }
 if(p.at(-3)==='send'){assert.ok(user);assert.equal(p.at(-2),'m.room.encrypted');return respond({event_id:'$encrypted'});}
 if(p[3]==='rooms'&&p.at(-1)==='members'){
  const r=rooms.get(p[4]);if(!r||!r.members.includes(user))return respond({},403);
  return respond({chunk:[...r.members.map(id=>({state_key:id,content:{membership:'join'}})),...(!r.members.includes(r.invited)?[{state_key:r.invited,content:{membership:'invite'}}]:[])]});
 }
 if(p[3]==='rooms'&&p[5]==='state'){
  const r=rooms.get(p[4]);if(!r||!r.members.includes(user))return respond({},403);
  const states={'m.room.encryption':{algorithm:'m.megolm.v1.aes-sha2'},'m.room.join_rules':{join_rule:'invite'},'m.room.create':{'m.federate':false},'m.room.history_visibility':{history_visibility:'joined'}};return respond(states[p[6]]);
 }
 if(p.at(-2)==='join'){const r=rooms.get(p.at(-1));assert.equal(user,r.invited);r.members.push(user);return respond({room_id:p.at(-1)});}
 return respond({},404);
};
const secrets=new Map();
const secret=(actor,d)=>{const k=actor.userId+'|'+d;if(!secrets.has(k))secrets.set(k,randomBytes(32).toString('hex'));return secrets.get(k)};
const call=(path,actor,extra={})=>{
 const d=extra.deviceId||({'student-a':'device_aaa','student-b':'device_bbb','foreign':'device_ccc'}[actor.userId]);
 return handleBroker(path,{actor,deviceId:d,...(d?{deviceProof:secret(actor,d)}:{}),...extra},cfg,pool);
};
try{
 await db.exec(await readFile('services/seniors-matrix-broker/schema.sql','utf8'));
 const a={tenantId:'school-a',userId:'student-a',role:'student'}, b={tenantId:'school-a',userId:'student-b',role:'student'}, foreign={tenantId:'school-b',userId:'foreign',role:'student'};
 const da='device_aaa',dbb='device_bbb',dc='device_ccc';
 const p=await call('/v1/enrollment/request',a,{deviceId:da});assert.equal(p.pending,true);checks++;
 assert.equal((await call('/v1/enrollment/session',a,{deviceId:da})).approved,false);checks++;
 await assert.rejects(call('/v1/enrollment/session',b,{deviceId:da}));checks++;
 const raw=(await db.query('SELECT * FROM matrix_enrollment')).rows[0];assert.ok(!raw.token_box.includes(p.upstreamAccessToken));checks++;
 assert.notEqual(raw.device_digest,secret(a,da));checks++;
 assert.equal(raw.device_digest.length,64);checks++;
 await assert.rejects(call('/v1/enrollment/session',a,{deviceId:da,deviceProof:undefined}));checks++;
 await assert.rejects(call('/v1/enrollment/session',a,{deviceId:da,deviceProof:'f'.repeat(64)}));checks++;
 await assert.rejects(call('/v1/enrollment/request',a,{deviceId:da,deviceProof:'f'.repeat(64)}));checks++;
 await db.query("UPDATE matrix_enrollment SET device_digest=NULL WHERE device_id=$1",[da]);
 await assert.rejects(call('/v1/enrollment/session',a,{deviceId:da}));checks++;
 await db.query("UPDATE matrix_enrollment SET device_digest=$1 WHERE device_id=$2",[raw.device_digest,da]);
 await assert.rejects(approveDevice(cfg,pool,a,da,{...devs.get(devKey(p.userId,da)),masterKey:'fake'},'reviewer'));checks++;
 await assert.rejects(approveDevice(cfg,pool,a,da,devs.get(devKey(p.userId,da)),a.userId));checks++;
 await approveDevice(cfg,pool,a,da,devs.get(devKey(p.userId,da)),'reviewer');
 assert.equal((await call('/v1/enrollment/session',a,{deviceId:da})).approved,true);checks++;
 await assert.rejects(call('/v1/enrollment/session',a,{deviceId:da,deviceProof:'e'.repeat(64)}));checks++;
 await assert.rejects(call('/v1/enrollment/request',a,{deviceId:da,deviceProof:undefined}));checks++;
 assert.equal((await call('/v1/enrollment/verify',a,{deviceId:da,matrixUserId:p.userId,...devs.get(devKey(p.userId,da))})).verified,true);checks++;
 assert.equal((await call('/v1/enrollment/verify',a,{deviceId:da,matrixUserId:p.userId,...devs.get(devKey(p.userId,da)),ed25519Key:'forged'})).verified,false);checks++;
 // A second device can know the public master. Without actual trusted
 // device ceremony and independent cross-signature verification, no approval.
 const extra=await call('/v1/enrollment/request',a,{deviceId:'device_extra'});
 const previousMaster=devs.get(devKey(p.userId,da)).masterKey;
 devs.get(devKey(extra.userId,'device_extra')).masterKey=previousMaster;
 await assert.rejects(approveDevice(cfg,pool,a,'device_extra',devs.get(devKey(extra.userId,'device_extra')),'reviewer'));checks++;
 assert.equal((await call('/v1/enrollment/session',a,{deviceId:'device_extra'})).approved,false);checks++;
 await assert.rejects(call('/v1/enrollment/cross-sign',a,{deviceId:'device_extra',keys:{master_key:{user_id:extra.userId}}}));checks++;
 await assert.rejects(call('/v1/rooms/provision',a,{deviceId:'device_extra',peerId:b.userId}));checks++;
 const pending2=await call('/v1/enrollment/request',a,{deviceId:'device_pending2'});assert.equal(pending2.pending,true);checks++;
 await assert.rejects(call('/v1/enrollment/request',a,{deviceId:'device_flood'}));checks++;
 const q=await call('/v1/enrollment/request',b,{deviceId:dbb});await approveDevice(cfg,pool,b,dbb,devs.get(devKey(q.userId,dbb)),'reviewer');
 const foreignDevice=await call('/v1/enrollment/request',foreign,{deviceId:dc});await approveDevice(cfg,pool,foreign,dc,devs.get(devKey(foreignDevice.userId,dc)),'reviewer');
 assert.equal((await call('/v1/enrollment/resolve',a,{matrixUserId:foreignDevice.userId})).approved,false);checks++;
 await assert.rejects(call('/v1/rooms/provision',a,{deviceId:da,peerId:foreign.userId}));checks++;
 simulateAmbiguousCreate=true;
 const r=await call('/v1/rooms/provision',a,{deviceId:da,peerId:b.userId});assert.equal(rooms.get(r.roomId).members.length,2);checks++;assert.equal(rooms.size,1);checks++;
 const again=await call('/v1/rooms/provision',b,{deviceId:dbb,peerId:a.userId});assert.equal(again.roomId,r.roomId);checks++;
 assert.equal((await call('/v1/enrollment/verify-sender',a,{roomId:r.roomId,matrixUserId:q.userId,ed25519Key:devs.get(devKey(q.userId,dbb)).ed25519Key})).verified,true);checks++;
 assert.equal((await call('/v1/enrollment/verify-sender',a,{roomId:r.roomId,matrixUserId:q.userId,ed25519Key:'forged'})).verified,false);checks++;
 const roster=await call('/v1/rooms/roster',a,{deviceId:da,roomId:r.roomId});assert.equal(roster.devices.length,2);checks++;
 const envelope={algorithm:'m.megolm.v1.aes-sha2',ciphertext:'QUJDREVGR0hJSktM'};
 await assert.rejects(call('/v1/rooms/dispatch',a,{deviceId:da,roomId:r.roomId,txId:'first-tx',revision:'wrong',envelope}));checks++;
 assert.equal((await call('/v1/rooms/dispatch',a,{deviceId:da,roomId:r.roomId,txId:'first-tx',revision:roster.revision,envelope})).event_id,'$encrypted');checks++;
 assert.equal((await call('/v1/reports/metadata',a,{peerId:b.userId,roomId:r.roomId,eventId:'$event',reason:'bullying'})).accepted,true);checks++;
 await call('/v1/reports/metadata',a,{peerId:b.userId,roomId:r.roomId,eventId:'$event',reason:'bullying'});
 assert.equal((await db.query('SELECT * FROM matrix_metadata_report')).rows.length,1);checks++;
 const reviewer={tenantId:'school-a',userId:'school-reviewer',role:'school-admin'}, outsider={tenantId:'school-b',userId:'school-reviewer',role:'school-admin'};
 await assert.rejects(call('/v1/reports/reviewer-list',reviewer));checks++;
 await db.query("INSERT INTO matrix_safeguarding_reviewer(tenant_id,reviewer_id,assigned_by) VALUES($1,$2,$3)",[reviewer.tenantId,reviewer.userId,'school-operator']);
 const reports=await call('/v1/reports/reviewer-list',reviewer);assert.equal(reports.reports.length,1);checks++;assert.equal(reports.reports[0].reason,'bullying');checks++;
 assert.equal((await db.query('SELECT * FROM matrix_report_access_audit')).rows.length,1);checks++;
 await assert.rejects(call('/v1/reports/reviewer-list',outsider));checks++;
 await assert.rejects(call('/v1/reports/reviewer-list',a));checks++;
 await db.query("UPDATE matrix_safeguarding_reviewer SET active=false");await assert.rejects(call('/v1/reports/reviewer-list',reviewer));checks++;
 devs.get(devKey(p.userId,da)).masterKey='changed';
 assert.equal((await call('/v1/enrollment/session',a,{deviceId:da})).approved,false);checks++;
 assert.deepEqual(await revokeDevice(cfg,pool,b,dbb,'reviewer'),{revoked:true,upstreamRevoked:true});checks++;
 assert.equal(devs.has(devKey(q.userId,dbb)),false);checks++;
 await assert.rejects(call('/v1/enrollment/session',b,{deviceId:dbb}));checks++;
 await assert.rejects(call('/v1/enrollment/request',b,{deviceId:dbb}));checks++;
 assert.equal((await call('/v1/enrollment/resolve',a,{matrixUserId:q.userId})).approved,false);checks++;
 assert.deepEqual(await call('/v1/enrollment/peer-history',a,{peerId:b.userId}),{historicallyApproved:true,matrixUserId:q.userId});checks++;
 assert.equal((await call('/v1/enrollment/peer-history',a,{peerId:foreign.userId})).historicallyApproved,false);checks++;
 await assert.rejects(call('/v1/rooms/dispatch',a,{deviceId:da,roomId:r.roomId,txId:'stale',revision:roster.revision,envelope}));checks++;
 const second=await call('/v1/enrollment/request',b,{deviceId:'device_new'});
 devs.get(devKey(second.userId,'device_new')).masterKey=devs.get(devKey(q.userId,dbb))?.masterKey||'master_'+q.userId;
 await assert.rejects(approveDevice(cfg,pool,b,'device_new',devs.get(devKey(second.userId,'device_new')),'reviewer'));checks++;
 devs.get(devKey(second.userId,'device_new')).masterKey='new-master';
 await assert.rejects(approveDevice(cfg,pool,b,'device_new',devs.get(devKey(second.userId,'device_new')),'reviewer'));checks++;
 const server=makeBrokerServer(cfg,pool);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try {const port=server.address().port;const res=await oldFetch('http://127.0.0.1:'+port+'/v1/enrollment/session',{method:'POST',body:JSON.stringify({actor:a,deviceId:da})});assert.equal(res.status,403);checks++} finally {await new Promise(r=>server.close(r));}
 console.log('PASS: '+checks+' broker assertions with actual PostgreSQL-compatible storage and fake Synapse upstream; '+fetchCalls+' Matrix API calls. No real homeserver or production enrollment tested.');
}finally{globalThis.fetch=oldFetch;await db.close();}
