import {createServer} from 'node:http';
import {createHash,createHmac,randomBytes,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';

const json=(v)=>JSON.stringify(v);
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const valid=(v,n=512)=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
const proofDigest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v)?createHash("sha256").update(Buffer.from(v,"hex")).digest("hex"):null;
const deviceIdValid=v=>valid(v,128)&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
const validActor=a=>a&&valid(a.tenantId,160)&&valid(a.userId,160)&&['student','teacher','parent'].includes(a.role);
const authFail=()=>Object.assign(Error('Not authorized'),{status:403});
const fail=()=>Object.assign(Error('Unavailable'),{status:503});
function validatedConfig(env){
 const url=new URL(env.SENIORS_MATRIX_UPSTREAM_URL);
 if(url.protocol!=='https:'&&!(env.SENIORS_MATRIX_ISOLATED==='1'&&url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))throw Error('Invalid upstream');
 if(url.pathname!=='/'||url.username||url.password||url.hash||url.search)throw Error('Invalid upstream');
 const key=Buffer.from(env.SENIORS_MATRIX_TOKEN_WRAP_KEY||'','base64');
 if(key.length!==32||!(env.SENIORS_MATRIX_BROKER_TOKEN?.length>=32)||!(env.SENIORS_MATRIX_ID_SECRET?.length>=32)||!env.SENIORS_MATRIX_ADMIN_TOKEN||!env.SENIORS_MATRIX_SERVER_NAME||!env.SENIORS_MATRIX_BROKER_DATABASE_URL)throw Error('Missing private broker configuration');
 if(!/^[a-z0-9.-]+(?::[0-9]+)?$/i.test(env.SENIORS_MATRIX_SERVER_NAME))throw Error('Invalid server name');
 return {upstream:url.origin,key,secret:env.SENIORS_MATRIX_ID_SECRET,admin:env.SENIORS_MATRIX_ADMIN_TOKEN,bearer:env.SENIORS_MATRIX_BROKER_TOKEN,server:env.SENIORS_MATRIX_SERVER_NAME,dbUrl:env.SENIORS_MATRIX_BROKER_DATABASE_URL};
}
const boxAAD=(a,d)=>Buffer.from(json([a.tenantId,a.userId,d]));
function wrap(cfg,a,d,t){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',cfg.key,iv);c.setAAD(boxAAD(a,d));return Buffer.concat([iv,c.update(t,'utf8'),c.final(),c.getAuthTag()]).toString('base64')}
function unwrap(cfg,a,d,box){const z=Buffer.from(box,'base64');const c=createDecipheriv('aes-256-gcm',cfg.key,z.subarray(0,12));c.setAAD(boxAAD(a,d));c.setAuthTag(z.subarray(-16));return Buffer.concat([c.update(z.subarray(12,-16)),c.final()]).toString('utf8')}
const pseudonym=(cfg,a)=>'seniors_'+createHmac('sha256',cfg.secret).update(json([a.tenantId,a.userId])).digest('hex');
const password=(cfg,a)=>createHmac('sha256',cfg.secret).update(json(['password',a.tenantId,a.userId])).digest('base64url');
const mxid=(cfg,a)=>'@'+pseudonym(cfg,a)+':'+cfg.server;
const keyValues=(keys,m,d)=>{
 const k=keys?.device_keys?.[m]?.[d]?.keys,master=keys?.master_keys?.[m];
 if(!k||master?.user_id!==m||!Array.isArray(master.usage)||master.usage.length!==1||master.usage[0]!=='master')return null;
 const ed=k['ed25519:'+d],cv=k['curve25519:'+d],mk=Object.values(master.keys||{});
 if(!valid(ed,128)||!valid(cv,128)||mk.length!==1||!valid(mk[0],128))return null;
 return {ed25519Key:ed,curve25519Key:cv,masterKey:mk[0]};
};
async function matrix(cfg,token,method,path,body){
 const res=await fetch(cfg.upstream+'/'+path.map(encodeURIComponent).join('/'),{method,headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:json(body),redirect:'error',signal:AbortSignal.timeout(cfg.timeoutMs||((path.at(-1)==="createRoom"||path.at(-2)==="join")?30000:15000))});
 if(!res.ok){const e=fail();e.matrixStatus=res.status;throw e}
 const result=await res.json();return result;
}
async function txn(pool,fn){const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}}
async function lock(c,key){await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key])}
async function row(db,a,d){return (await db.query('SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND role=$3 AND device_id=$4',[a.tenantId,a.userId,a.role,d])).rows[0]}
async function approvedByMatrix(db,tenant,m){return (await db.query("SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND matrix_user_id=$2 AND status='approved' ORDER BY approved_at DESC LIMIT 1",[tenant,m])).rows[0]}
// The gateway (not browser) calls this: a pending device gets only a dedicated
// key-enrollment-token path and cannot access rooms or other users' keys.
async function requestEnrollment(cfg,pool,a,d,deviceProof){
 const digest=proofDigest(deviceProof);if(!digest)throw authFail();
 return txn(pool,async c=>{
  await lock(c,json([a.tenantId,a.userId]));
  const existing=await row(c,a,d);
  if(existing){if(existing.status==='revoked'||!eq(existing.device_digest,digest))throw authFail();return {approved:existing.status==='approved',pending:existing.status==='pending',userId:existing.matrix_user_id,deviceId:d,upstreamAccessToken:unwrap(cfg,a,d,existing.token_box)}}
  const pending=(await c.query("SELECT count(*)::integer AS n FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND status='pending'",[a.tenantId,a.userId])).rows[0];
  if(Number(pending?.n??0)>=2)throw authFail();
  const userId=mxid(cfg,a),adminPath=['_synapse','admin','v2','users',userId];
  try{const account=await matrix(cfg,cfg.admin,'GET',adminPath);if(account.deactivated||account.admin)throw authFail()}catch(e){if(e.matrixStatus!==404)throw e;await matrix(cfg,cfg.admin,'PUT',adminPath,{password:password(cfg,a),displayname:'Seniors account',admin:false,deactivated:false,logout_devices:false})}
  const result=await matrix(cfg,cfg.admin,'POST',['_matrix','client','v3','login'],{type:'m.login.password',identifier:{type:'m.id.user',user:userId},password:password(cfg,a),device_id:d,initial_device_display_name:'Seniors device'});
  if(result.user_id!==userId||result.device_id!==d||!valid(result.access_token))throw fail();
  await c.query('INSERT INTO matrix_enrollment (tenant_id,seniors_user_id,role,matrix_user_id,device_id,token_box,device_digest) VALUES ($1,$2,$3,$4,$5,$6,$7)',[a.tenantId,a.userId,a.role,userId,d,wrap(cfg,a,d,result.access_token),digest]);
  return {approved:false,pending:true,userId,deviceId:d,upstreamAccessToken:result.access_token};
 });
}
async function getKeys(cfg,a,r){
 return keyValues(await matrix(cfg,unwrap(cfg,a,r.device_id,r.token_box),'POST',['_matrix','client','v3','keys','query'],{device_keys:{[r.matrix_user_id]:[r.device_id]}}),r.matrix_user_id,r.device_id);
}
const proofEquals=(r,p)=>r&&p&&eq(r.ed25519,p.ed25519Key)&&eq(r.curve25519,p.curve25519Key)&&eq(r.master_key,p.masterKey);
// Local management CLI only; this is deliberately not an HTTP endpoint.
// Reviewer must independently compare actual device fingerprints in person
// under the school's approved enrollment policy. This verifies the actual
// homeserver key material matches the reviewed values, and records the who.
export async function approveDevice(cfg,pool,a,d,p,reviewer){
 if(!validActor(a)||!deviceIdValid(d)||!valid(reviewer,160)||reviewer===a.userId||!valid(p?.ed25519Key,128)||!valid(p?.curve25519Key,128)||!valid(p?.masterKey,128))throw authFail();
 return txn(pool,async c=>{await lock(c,json([a.tenantId,a.userId]));const r=await row(c,a,d);if(!r||r.status!=='pending')throw authFail();
  const actual=await getKeys(cfg,a,r);if(!actual||!eq(actual.ed25519Key,p.ed25519Key)||!eq(actual.curve25519Key,p.curve25519Key)||!eq(actual.masterKey,p.masterKey))throw authFail();
  // A later enrollment must preserve the independently approved long-term master.
  const prior=(await c.query("SELECT master_key FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND master_key IS NOT NULL LIMIT 1",[a.tenantId,a.userId])).rows[0];
  // A matching *public* master is not proof the pending device was
  // cross-signed by an already-trusted device. Until the supported own-device
  // verification and independent signature-chain approval flow is built,
  // additional/recovery device approval is strictly disabled.
  if(prior)throw authFail();
  await c.query("UPDATE matrix_enrollment SET status='approved',ed25519=$1,curve25519=$2,master_key=$3,approved_by=$4,approved_at=now() WHERE tenant_id=$5 AND seniors_user_id=$6 AND device_id=$7",[p.ed25519Key,p.curve25519Key,p.masterKey,reviewer,a.tenantId,a.userId,d]);
  await c.query("INSERT INTO matrix_enrollment_audit(tenant_id,seniors_user_id,device_id,action,reviewer_id) VALUES($1,$2,$3,'approved',$4)",[a.tenantId,a.userId,d,reviewer]);
  return {approved:true};
 });
}
// Revocation disables gateway immediately. No key reset/reapproval under same ID.
export async function revokeDevice(cfg,pool,a,d,reviewer){
 if(!validActor(a)||!deviceIdValid(d)||!valid(reviewer,160)||reviewer===a.userId)throw authFail();
 const r=await txn(pool,async c=>{await lock(c,json([a.tenantId,a.userId]));const r=await row(c,a,d);if(!r)throw authFail();
  if(r.status!=='revoked'){await c.query("UPDATE matrix_enrollment SET status='revoked',token_box='' WHERE tenant_id=$1 AND seniors_user_id=$2 AND device_id=$3",[a.tenantId,a.userId,d]);await c.query("INSERT INTO matrix_enrollment_audit(tenant_id,seniors_user_id,device_id,action,reviewer_id) VALUES($1,$2,$3,'revoked',$4)",[a.tenantId,a.userId,d,reviewer]);}
  return r;
 });
 // Commit gateway revocation before contacting upstream. On failure leave
 // upstream_revoked_at NULL and re-run this command to retry deletion.
 if(r.upstream_revoked_at)return {revoked:true,upstreamRevoked:true};
 try{await matrix(cfg,cfg.admin,'DELETE',['_synapse','admin','v2','users',r.matrix_user_id,'devices',d]);}
 catch(e){if(e.matrixStatus!==404)return {revoked:true,upstreamRevoked:false};}
 await pool.query("UPDATE matrix_enrollment SET upstream_revoked_at=now() WHERE tenant_id=$1 AND seniors_user_id=$2 AND device_id=$3 AND status='revoked'",[a.tenantId,a.userId,d]);
 return {revoked:true,upstreamRevoked:true};
}
async function approvedRoster(cfg,db,a,roomId){
 const pair=(await db.query('SELECT * FROM matrix_room_registry WHERE tenant_id=$1 AND room_id=$2',[a.tenantId,roomId])).rows[0];
 if(!pair||![pair.member_a,pair.member_b].includes(a.userId))throw authFail();
 const rows=(await db.query("SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id IN ($2,$3) AND status='approved' ORDER BY matrix_user_id,device_id",[a.tenantId,pair.member_a,pair.member_b])).rows;
 if(!rows.length||!rows.some(r=>r.seniors_user_id===pair.member_a)||!rows.some(r=>r.seniors_user_id===pair.member_b)||rows.length>20)throw authFail();
 const devices=[];
 for(const r of rows){const owner={tenantId:r.tenant_id,userId:r.seniors_user_id,role:r.role};if(!proofEquals(r,await getKeys(cfg,owner,r)))throw authFail();
  devices.push({userId:r.matrix_user_id,deviceId:r.device_id,ed25519Key:r.ed25519,curve25519Key:r.curve25519});
 }
 const revision=createHash('sha256').update(json([a.tenantId,roomId,devices])).digest('hex');
 return {devices,revision,pair};
}
async function reportsForReviewer(pool,a){
 if(!a||a.role!=="school-admin"||!valid(a.tenantId,160)||!valid(a.userId,160))throw authFail();
 return txn(pool,async c=>{
  const grant=(await c.query("SELECT active FROM matrix_safeguarding_reviewer WHERE tenant_id=$1 AND reviewer_id=$2 AND active FOR SHARE",[a.tenantId,a.userId])).rows[0];
  if(!grant)throw authFail();
  const rows=(await c.query("SELECT reporter_id,subject_id,room_id,event_id,reason,created_at FROM matrix_metadata_report WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 50",[a.tenantId])).rows;
  for(const entry of rows)await c.query("INSERT INTO matrix_report_access_audit(tenant_id,reviewer_id,reporter_id,event_id) VALUES($1,$2,$3,$4)",[a.tenantId,a.userId,entry.reporter_id,entry.event_id]);
  return {reports:rows};
 });
}
export async function handleBroker(path,b,cfg,pool){
 const a=b?.actor,d=b?.deviceId;
 if(path==="/v1/reports/reviewer-list")return reportsForReviewer(pool,a);
 if(!validActor(a))throw authFail();
 if(path==='/v1/enrollment/request'&&deviceIdValid(d))return requestEnrollment(cfg,pool,a,d,b.deviceProof);
 const proofRoutes=new Set(['/v1/enrollment/cross-sign','/v1/enrollment/session','/v1/enrollment/verify','/v1/enrollment/verify-sender','/v1/rooms/provision','/v1/rooms/roster','/v1/rooms/dispatch','/v1/reports/metadata']);
 if(proofRoutes.has(path)){
  const digest=proofDigest(b.deviceProof);
  if(!deviceIdValid(d)||!digest)throw authFail();
  const own=await row(pool,a,d);if(!own||!eq(own.device_digest,digest)||own.status==='revoked'||(!['/v1/enrollment/session','/v1/enrollment/cross-sign'].includes(path)&&own.status!=='approved'))throw authFail();
 }
 if(path==='/v1/enrollment/cross-sign'&&deviceIdValid(d)){
  return txn(pool,async c=>{await lock(c,json([a.tenantId,a.userId]));
  const r=await row(c,a,d),keys=b.keys;
  if(!r||r.status!=='pending'||!keys||typeof keys!=='object'||Array.isArray(keys)||
    Object.keys(keys).some(k=>!['master_key','self_signing_key','user_signing_key'].includes(k))||
    Object.values(keys).some(k=>!k||k.user_id!==r.matrix_user_id))throw authFail();
  // Never reset an enrolled user's master through the new-device workflow.
  const old=(await c.query("SELECT 1 FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND master_key IS NOT NULL LIMIT 1",[a.tenantId,a.userId])).rows[0];
  if(old)throw authFail();
  const token=unwrap(cfg,a,d,r.token_box),url=cfg.upstream+'/_matrix/client/v3/keys/device_signing/upload';
  const send=async payload=>fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:json(payload),redirect:'error',signal:AbortSignal.timeout(cfg.timeoutMs||15000)});
  let response=await send(keys);
  if(response.status===401){
   const challenge=await response.json();
   if(!valid(challenge.session,1024)||!Array.isArray(challenge.flows)||!challenge.flows.some(f=>Array.isArray(f.stages)&&f.stages.length===1&&f.stages[0]==='m.login.password'))throw fail();
   response=await send({...keys,auth:{type:'m.login.password',identifier:{type:'m.id.user',user:r.matrix_user_id},password:password(cfg,a),session:challenge.session}});
  }
  if(!response.ok)throw fail();return {uploaded:true};
  });
 }
 if(path==='/v1/enrollment/session'&&deviceIdValid(d)){
  const r=await row(pool,a,d);if(!r||r.status!=='approved')return {approved:false};
  const actual=await getKeys(cfg,a,r);if(!proofEquals(r,actual))return {approved:false};
  return {approved:true,userId:r.matrix_user_id,deviceId:d,upstreamAccessToken:unwrap(cfg,a,d,r.token_box)};
 }
 if(path==='/v1/enrollment/peer-history'&&valid(b.peerId,160)){
  const r=(await pool.query("SELECT matrix_user_id FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND master_key IS NOT NULL LIMIT 1",[a.tenantId,b.peerId])).rows[0];
  return r?{historicallyApproved:true,matrixUserId:r.matrix_user_id}:{historicallyApproved:false};
 }
 if(path==='/v1/enrollment/peer'&&valid(b.peerId,160)){
  const r=(await pool.query("SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND status='approved' LIMIT 1",[a.tenantId,b.peerId])).rows[0];
  return r?{approved:true,matrixUserId:r.matrix_user_id}:{approved:false};
 }
 if(path==='/v1/enrollment/approved-device'&&valid(b.matrixUserId)&&deviceIdValid(b.targetDeviceId)){
  const r=(await pool.query("SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND matrix_user_id=$2 AND device_id=$3 AND status='approved'",[a.tenantId,b.matrixUserId,b.targetDeviceId])).rows[0];
  if(!r)return {approved:false};
  const owner={tenantId:r.tenant_id,userId:r.seniors_user_id,role:r.role};
  return proofEquals(r,await getKeys(cfg,owner,r))?{approved:true,ed25519Key:r.ed25519,curve25519Key:r.curve25519,masterKey:r.master_key}:{approved:false};
 }
 if(path==='/v1/enrollment/resolve'&&valid(b.matrixUserId)){
  const r=await approvedByMatrix(pool,a.tenantId,b.matrixUserId);
  return r?{approved:true,peerId:r.seniors_user_id}:{approved:false};
 }
 if(path==='/v1/enrollment/verify'&&deviceIdValid(d)){
  const r=await row(pool,a,d);
  return {verified:!!r&&r.status==='approved'&&r.matrix_user_id===b.matrixUserId&&proofEquals(r,b)&&proofEquals(r,await getKeys(cfg,a,r))};
 }
 if(path==='/v1/enrollment/verify-sender'&&valid(b.roomId)&&valid(b.matrixUserId)){
  const r=await approvedByMatrix(pool,a.tenantId,b.matrixUserId);if(!r)return {verified:false};
  const pair=(await pool.query('SELECT * FROM matrix_room_registry WHERE tenant_id=$1 AND room_id=$2',[a.tenantId,b.roomId])).rows[0];
  if(!pair||![pair.member_a,pair.member_b].includes(a.userId)||![pair.member_a,pair.member_b].includes(r.seniors_user_id))return {verified:false};
  const rows=b.ed25519Key?(await pool.query("SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND matrix_user_id=$2 AND ed25519=$3 AND status='approved'",[a.tenantId,b.matrixUserId,b.ed25519Key])).rows:[r];
  // exact key match is required when decrypting; call without key only checks mapping.
  for(const item of rows){const peer={tenantId:item.tenant_id,userId:item.seniors_user_id,role:item.role};if(proofEquals(item,await getKeys(cfg,peer,item)))return {verified:true}}
  return {verified:false};
 }
 if(path==='/v1/rooms/roster'&&deviceIdValid(d)&&valid(b.roomId)){
  const own=await row(pool,a,d);if(!own||own.status!=='approved')throw authFail();
  const {devices,revision}=await approvedRoster(cfg,pool,a,b.roomId);
  return {devices,revision};
 }
 if(path==='/v1/rooms/dispatch'&&deviceIdValid(d)&&valid(b.roomId)&&valid(b.txId,128)&&valid(b.revision,64)&&b.envelope?.algorithm==='m.megolm.v1.aes-sha2'&&typeof b.envelope.ciphertext==='string'&&b.envelope.ciphertext.length<=128000&&/^[A-Za-z0-9+/_-]+={0,2}$/.test(b.envelope.ciphertext)){
  return txn(pool,async c=>{
   const pair=(await c.query('SELECT * FROM matrix_room_registry WHERE tenant_id=$1 AND room_id=$2',[a.tenantId,b.roomId])).rows[0];
   if(!pair||![pair.member_a,pair.member_b].includes(a.userId))throw authFail();
   // Lock in canonical order, identically to approval/revocation locks.
   for(const u of [pair.member_a,pair.member_b].sort())await lock(c,json([a.tenantId,u]));
   const own=await row(c,a,d);if(!own||own.status!=='approved'||!eq(own.device_digest,proofDigest(b.deviceProof)))throw authFail();
   const {revision}=await approvedRoster(cfg,c,a,b.roomId);
   if(!eq(revision,b.revision))throw authFail();
   const sent=await matrix(cfg,unwrap(cfg,a,d,own.token_box),'PUT',['_matrix','client','v3','rooms',b.roomId,'send','m.room.encrypted',b.txId],b.envelope);
   if(!valid(sent.event_id))throw fail();
   return {event_id:sent.event_id};
  });
 }
 if(path==='/v1/rooms/provision'&&deviceIdValid(d)&&valid(b.peerId,160)&&b.peerId!==a.userId){
  return txn(pool,async c=>{
   const pair=[a.userId,b.peerId].sort();
   await lock(c,json([a.tenantId,...pair]));
   const first=await row(c,a,d),other=(await c.query("SELECT * FROM matrix_enrollment WHERE tenant_id=$1 AND seniors_user_id=$2 AND status='approved' ORDER BY approved_at DESC LIMIT 1",[a.tenantId,b.peerId])).rows[0];
   if(!first||first.status!=='approved'||!other)throw authFail();
   const existing=(await c.query('SELECT room_id FROM matrix_room_registry WHERE tenant_id=$1 AND member_a=$2 AND member_b=$3',[a.tenantId,...pair])).rows[0];
   if(existing)return {roomId:existing.room_id,peerMatrixId:other.matrix_user_id};
   const peer={tenantId:a.tenantId,userId:b.peerId,role:other.role};
   if(!proofEquals(first,await getKeys(cfg,a,first))||!proofEquals(other,await getKeys(cfg,peer,other)))throw authFail();
   const senderToken=unwrap(cfg,a,d,first.token_box),peerToken=unwrap(cfg,peer,other.device_id,other.token_box);
   // Matrix createRoom has no transaction-ID variant. A deterministic private
   // alias makes retries recover the same room on ambiguous upstream timeout.
   const aliasName='seniors_dm_'+createHmac('sha256',cfg.secret).update(json(['dm',a.tenantId,...pair])).digest('hex');
   const alias='#'+aliasName+':'+cfg.server;
   const lookup=async()=>{
    try{const r=await matrix(cfg,senderToken,'GET',['_matrix','client','v3','directory','room',alias]);if(!valid(r.room_id))throw fail();return r.room_id;}
    catch(e){if(e.matrixStatus===404)return null;throw e;}
   };
   let roomId=await lookup();
   if(!roomId){
    try{
     const created=await matrix(cfg,senderToken,'POST',['_matrix','client','v3','createRoom'],{
      room_alias_name:aliasName,visibility:'private',preset:'private_chat',is_direct:true,invite:[other.matrix_user_id],creation_content:{'m.federate':false},
      initial_state:[{type:'m.room.encryption',state_key:'',content:{algorithm:'m.megolm.v1.aes-sha2'}},{type:'m.room.history_visibility',state_key:'',content:{history_visibility:'joined'}}]
     });
     if(!valid(created.room_id))throw fail();roomId=created.room_id;
    }catch{
     // Do not issue a second create. Recover via alias once; if not ready,
     // caller retries the whole operation after timeout.
     roomId=await lookup();if(!roomId)throw fail();
    }
   }
   const expected=new Map([[first.matrix_user_id,senderToken],[other.matrix_user_id,peerToken]]);
   // Opposite-direction retry might not be joined yet. Fetch state using
   // either approved participant, never an admin token/third-party.
   const snapshot=async()=>{
    for(const token of expected.values()){
     try{
      const read=(...path)=>matrix(cfg,token,'GET',['_matrix','client','v3','rooms',roomId,...path]);
      const [members,encryption,join,creation,history]=await Promise.all([read('members'),read('state','m.room.encryption'),read('state','m.room.join_rules'),read('state','m.room.create'),read('state','m.room.history_visibility')]);
      if(!Array.isArray(members.chunk)||members.chunk.length!==2||encryption.algorithm!=='m.megolm.v1.aes-sha2'||join.join_rule!=='invite'||creation['m.federate']!==false||history.history_visibility!=='joined')throw authFail();
      const states=new Map();
      for(const m of members.chunk){if(!expected.has(m.state_key)||states.has(m.state_key)||!['join','invite'].includes(m.content?.membership))throw authFail();states.set(m.state_key,m.content.membership);}
      return states;
     }catch(e){if(e.status===403&&e.matrixStatus!==403)throw e;if(![403,404].includes(e.matrixStatus))throw e;}
    }
    throw authFail();
   };
   let state=await snapshot();
   for(const [user,token] of expected)if(state.get(user)==='invite')await matrix(cfg,token,'POST',['_matrix','client','v3','join',roomId],{});
   state=await snapshot();if([...state.values()].some(m=>m!=='join'))throw fail();
   await c.query('INSERT INTO matrix_room_registry (tenant_id,member_a,member_b,room_id) VALUES($1,$2,$3,$4)',[a.tenantId,...pair,roomId]);
   return {roomId,peerMatrixId:other.matrix_user_id};
  });
 }
 if(path==='/v1/reports/metadata'&&valid(b.peerId,160)&&valid(b.roomId)&&valid(b.eventId)&&['bullying','inappropriate','harassment','unsafe','other'].includes(b.reason)){
  const pair=(await pool.query('SELECT * FROM matrix_room_registry WHERE tenant_id=$1 AND room_id=$2',[a.tenantId,b.roomId])).rows[0];
  if(!pair||![pair.member_a,pair.member_b].includes(a.userId)||![pair.member_a,pair.member_b].includes(b.peerId)||a.userId===b.peerId)throw authFail();
  await pool.query('INSERT INTO matrix_metadata_report(tenant_id,reporter_id,subject_id,room_id,event_id,reason) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[a.tenantId,a.userId,b.peerId,b.roomId,b.eventId,b.reason]);
  return {accepted:true};
 }
 throw authFail();
}
export function makeBrokerServer(cfg,pool){
 return createServer(async(req,res)=>{
  const send=(status,result)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private,no-store'});res.end(json(result));};
  try{
   if(req.method!=='POST'||!eq(req.headers.authorization,'Bearer '+cfg.bearer)||!req.url?.startsWith('/v1/')||req.url.includes('?'))return send(403,{error:'Forbidden'});
   let size=0;const chunks=[];for await(const part of req){size+=part.length;if(size>(req.url==='/v1/rooms/dispatch'?256_000:8192))return send(413,{error:'Too large'});chunks.push(part);}
   return send(200,await handleBroker(req.url,JSON.parse(Buffer.concat(chunks).toString('utf8')),cfg,pool));
  }catch(e){return send(e.status||503,{error:'Broker operation unavailable'});}
 });
}
if(import.meta.url===new URL('file:'+process.argv[1]).href){
 const cfg=validatedConfig(process.env),pool=new Pool({connectionString:cfg.dbUrl,connectionTimeoutMillis:5000});
 // pg emits asynchronous errors for idle clients on database restarts.
 // Its pool discards the broken socket; do not crash or log sensitive details.
 pool.on('error',()=>{console.error('Seniors Messages broker database connection interrupted');});
 if(process.argv[2]==='migrate'){await pool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));await pool.end();}
 else if(['approve','revoke'].includes(process.argv[2])){
  // Read reviewer values from standard input, never command-line args.
  let body='';for await(const c of process.stdin){body+=c;if(body.length>8192)throw Error('Too large')}
  const {actor,deviceId,proof,reviewerId}=JSON.parse(body);
  const result=await (process.argv[2]==='approve'?approveDevice(cfg,pool,actor,deviceId,proof,reviewerId):revokeDevice(cfg,pool,actor,deviceId,reviewerId));
  console.log(result);await pool.end();
  // Local gateway revocation is committed; report incomplete upstream removal
  // to operators and automation so they can retry without restoring access.
  if(process.argv[2]==='revoke'&&!result.upstreamRevoked)process.exitCode=2;
 }else{const server=makeBrokerServer(cfg,pool);server.listen(Number(process.env.PORT||8765),process.env.BIND_ADDRESS||'127.0.0.1');}
}
