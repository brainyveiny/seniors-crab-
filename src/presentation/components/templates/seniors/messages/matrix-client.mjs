/** Client-only production candidate. Uses official Matrix JS SDK Rust WASM crypto.
 * Never import into SSR. School gateway owns access/membership and enrollment.
 * No test/mock transport or plaintext fallback exists here.
 */
import {createClient,ClientEvent,RoomEvent,MatrixEventEvent,SyncState} from 'matrix-js-sdk';
import {OnlySignedDevicesIsolationMode,EventShieldColour,CryptoEvent} from 'matrix-js-sdk/lib/crypto-api/index.js';
import {openReplayLedger} from './replay-ledger.mjs';
import {VerificationPhase,VerificationRequestEvent,VerifierEvent} from 'matrix-js-sdk/lib/crypto-api/verification.js';
const FIELD='com.seniors.message';
const isString=(x)=>typeof x==='string'&&x.length>0;
const goodText=(x)=>typeof x==='string'&&x.length<=2000;
const id=(v)=>isString(v)&&v.length<=512;
const optionsOf=(value)=>typeof value==='string'?{resourceId:value}:value??{};
const quietLogger={debug(){},info(){},warn(){},error(){},log(){},trace(){},getChild(){return this;}};
export async function createSeniorsMatrixClient(config) {
 if(typeof window==='undefined'||!globalThis.isSecureContext||!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('Secure browser storage required');
 const base=new URL(config.baseUrl,window.location.origin);
 if(base.origin!==window.location.origin||base.protocol!=='https:'&&base.hostname!=='localhost'&&base.hostname!=='127.0.0.1'||base.username||base.password||base.search||base.hash)throw Error('Invalid school messaging gateway');
 if(typeof config.deviceProof!=='string'||!(/^[a-f0-9]{64}$/).test(config.deviceProof))throw Error('Device proof unavailable');
 for(const key of ['userId','deviceId','accessToken','cryptoDatabasePrefix'])if(!isString(config[key]))throw Error('Missing authenticated device session');
 for(const key of ['authorizeRoom','isApprovedSender','authorizeResource'])if(typeof config[key]!=='function')throw Error('School authorization unavailable');
 for(const key of ['verifySession','verifyDeviceEnrollment','getCryptoStorageKey','getApprovedDeviceRoster'])if(typeof config[key]!=='function')throw Error('Authenticated device enrollment unavailable');
 if(!await config.verifySession({userId:config.userId,deviceId:config.deviceId}))throw Error('Device session invalid');
 const storeKey=await config.getCryptoStorageKey({userId:config.userId,deviceId:config.deviceId});
 if(!(storeKey instanceof Uint8Array)||storeKey.byteLength!==32)throw Error('Protected local crypto-store key unavailable');
 if(!navigator.locks?.request)throw Error('Exclusive secure storage is unavailable on this device');
 let unlock, acquired;
 const lockHeld=new Promise(resolve=>unlock=resolve), elected=new Promise(resolve=>acquired=resolve);
 void navigator.locks.request('seniors-crypto:'+config.cryptoDatabasePrefix,{ifAvailable:true},async lock=>{acquired(!!lock);if(lock)await lockHeld;}).catch(()=>acquired(false));
 if(!await elected)throw Error('Secure messaging is already open in another tab');
 let guard;try{guard=await openReplayLedger(JSON.stringify([config.userId,config.deviceId,config.cryptoDatabasePrefix]));}catch(e){unlock();throw e;}
 const pending=new Map(), rosterHashes=new Map(), roomSendQueues=new Map(), dispatchRevisions=new Map();let ingest=Promise.resolve();
 const listeners=new Set(), accepted=new Map(), opened=new Set(), enrollmentRequests=new Map(), sasActions=new Map(), sasPhaseWatchers=new Map(), sasVerifierCleanups=new Map(), sasInFlight=new Set();
 let closed=false,state='connecting',fullSyncRequested=false,lastEnrollmentCheck=0;
 let enrollmentCheck;
 const emit=(event)=>{if(closed)return;for(const l of listeners)try{l(event)}catch{}};
 const setState=(status)=>{if(state===status)return;state=status;emit({kind:'status',status})};
 const scopedFetch=(input,init={})=>{
  const url=new URL(typeof input==='string'?input:input.url??String(input),base);
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname.replace(/\/$/,'')+'/'))throw Error('Unexpected Matrix request destination');
  const headers=new Headers(init.headers??(typeof Request!=='undefined'&&input instanceof Request?input.headers:undefined));
  headers.set('X-Seniors-Device-Proof',config.deviceProof);
  const method=String(init.method??(typeof Request!=='undefined'&&input instanceof Request?input.method:'GET')).toUpperCase();
  const match=url.pathname.match(/\/rooms\/([^/]+)\/send\/m\.room\.encrypted\/[^/]+$/);
  if(method==='PUT'&&match){
   const rid=decodeURIComponent(match[1]), revision=dispatchRevisions.get(rid);
   if(!revision)throw Error('Missing current device roster authorization');
   headers.set('X-Seniors-Device-Roster',revision);
  }
  // Matrix SDK requests /pushrules/; Next canonicalizes it with a redirect.
  // Normalize this one read locally so redirect:error still protects all requests.
  if(method==='GET'&&url.pathname.endsWith('/_matrix/client/v3/pushrules/')){
   url.pathname=url.pathname.slice(0,-1);
   return fetch(url.toString(),{...init,headers,credentials:'same-origin',redirect:'error'});
  }
  if(method==='GET'&&fullSyncRequested&&url.pathname.endsWith('/_matrix/client/v3/sync')){
   fullSyncRequested=false;url.searchParams.set('full_state','true');url.searchParams.set('timeout','0');
   return fetch(url.toString(),{...init,headers,credentials:'same-origin',redirect:'error'});
  }
  // Matrix SDK omits cookies by default; our verified same-origin gateway requires the portal session.
  return fetch(input,{...init,headers,credentials:'same-origin',redirect:'error'});
 };
 const client=createClient({baseUrl:base.toString().replace(/\/$/,''),userId:config.userId,deviceId:config.deviceId,accessToken:config.accessToken,verificationMethods:['m.sas.v1'],logger:quietLogger,fetchFn:scopedFetch});
 let cryptoApi;
 const freshSession=async()=>!closed&&await config.verifySession({userId:config.userId,deviceId:config.deviceId});
 const enrolled=async()=>{
  if(!await freshSession()||!await cryptoApi.isCrossSigningReady())return false;
  const keys=await cryptoApi.getOwnDeviceKeys();
  const masterKey=await cryptoApi.getCrossSigningKeyId();
  const ownStatus=await cryptoApi.getUserVerificationStatus(config.userId);
  return !!masterKey&&ownStatus.isVerified()&&!ownStatus.needsUserApproval&&await config.verifyDeviceEnrollment({userId:config.userId,deviceId:config.deviceId,ed25519Key:keys.ed25519,curve25519Key:keys.curve25519,masterKey});
 };
 const roomState=async(roomId)=>{
  const room=client.getRoom(roomId);
  if(!room||room.getMyMembership()!=='join'||!await cryptoApi.isEncryptionEnabledInRoom(roomId))return null;
  const members=await room.getEncryptionTargetMembers();
  const ids=[...new Set(members.map(m=>m.userId))];
  if(ids.length!==2||!ids.includes(config.userId))return null;
  return room;
 };
 const prepareRoom=async(roomId)=>{
  if(!id(roomId)||!await enrolled()||!await config.authorizeRoom(roomId))throw Error('Conversation unavailable');
  let room=await roomState(roomId);
  if(!room){
   // An incremental sync can predate the policy binding. Recover only the state
   // of authorized rooms via the gateway-filtered full-state sync.
   fullSyncRequested=true;
   const deadline=Date.now()+35_000;
   while(!closed&&!room&&Date.now()<deadline){
    await new Promise(r=>setTimeout(r,300));
    room=await roomState(roomId);
   }
  }
  if(!room||closed||!await config.authorizeRoom(roomId))throw Error('Encrypted conversation is still synchronizing');
  return room;
 };
 const freshRoom=async(roomId)=>{
  if(!await enrolled()||!id(roomId)||!await config.authorizeRoom(roomId))throw Error('Conversation unavailable');
  const room=client.getRoom(roomId);
  if(!room||room.getMyMembership()!=='join'||!await cryptoApi.isEncryptionEnabledInRoom(roomId))throw Error('Encrypted room not ready');
  // No accidental extra participant or invitation receives keys.
  const members=await room.getEncryptionTargetMembers();
  const ids=[...new Set(members.map(m=>m.userId))];
  if(ids.length!==2||!ids.includes(config.userId))throw Error('Invalid conversation membership');
  for(const uid of ids){
   if(!await config.isApprovedSender({roomId,sender:uid}))throw Error('Unapproved conversation participant');
   const status=await cryptoApi.getUserVerificationStatus(uid);
   if(!status.isVerified()||status.needsUserApproval)throw Object.assign(Error('Identity enrollment or recovery required'),{code:'PEER_VERIFICATION_REQUIRED'});
  }
  if(!await config.authorizeRoom(roomId)||closed)throw Error('Conversation authorization changed');
  return room;
 };
 const publish=async(ev)=>{
  const roomId=ev.getRoomId();
  if(!opened.has(roomId)||!await enrolled())return;
  const sender=ev.getSender(),eventId=ev.getId();
  if(!id(sender)||!id(eventId)||!eventId.startsWith('$')||!ev.isEncrypted()||ev.isRedacted())return;
  if(!await config.authorizeRoom(roomId))return;
  // Explicitly wait for Rust crypto; never trust a wire-plaintext m.room.message.
  await client.decryptEventIfNeeded(ev);
  if(ev.isDecryptionFailure()||ev.isBeingDecrypted()||ev.getType()!=='m.room.message')return;
  const key=ev.getClaimedEd25519Key();
  const info=await cryptoApi.getEncryptionInfoForEvent(ev);
  if(!isString(key)||!info||info.shieldColour!==EventShieldColour.NONE||
     !await config.isApprovedSender({roomId,sender,ed25519Key:key}))return;
  const content=ev.getContent(), p=content[FIELD];
  if(!p||!['message','edit','delete'].includes(p.kind)||!goodText(content.body)||
     p.kind!=='message'&&!id(p.targetEventId)||p.kind==='message'&&p.targetEventId||
     p.kind==='delete'&&(content.body!==''||p.resourceId||p.replyTo))return;
  if(p.resourceId&&(!id(p.resourceId)||!await config.authorizeResource({roomId,resourceId:p.resourceId})))return;
  if(p.replyTo&&!id(p.replyTo))return;
  const entries=accepted.get(roomId)??new Map();
  if(p.kind!=='message'&&!entries.has(p.targetEventId)){
   if(pending.size<500&&id(eventId))pending.set(eventId,ev);
   return;
  }
  if(p.kind!=='message'&&(entries.get(p.targetEventId)?.sender!==sender||entries.get(p.targetEventId)?.deleted))return;
  if(!await config.authorizeRoom(roomId)||closed)return;
  if(!await guard.accept({roomId,sender,eventId,payload:p}))return;
  const result={roomId,eventId,messageId:p.messageId,sender,sentAt:ev.getTs(),text:content.body,resourceId:p.resourceId??null,replyTo:p.replyTo??null,kind:p.kind,targetEventId:p.targetEventId??null};
  if(p.kind==='message')entries.set(eventId,result);
  else if(p.kind==='delete')entries.set(p.targetEventId,{...entries.get(p.targetEventId),deleted:true});
  accepted.set(roomId,entries);
  emit(result);
  if(p.kind==='message'){
   const queued=[...pending.entries()].filter(([,x])=>x.getRoomId()===roomId&&x.getContent()?.[FIELD]?.targetEventId===eventId).sort((a,b)=>a[1].getTs()-b[1].getTs());
   for(const [k,e] of queued){pending.delete(k);await publish(e);}
  }
 };
 const observe=(ev)=>{ingest=ingest.catch(()=>{}).then(()=>publish(ev)).catch(()=>emit({kind:'error',code:'SECURE_EVENT_UNAVAILABLE'}));};
 const onVerificationRequest=(request)=>{
  if(closed||!request.transactionId||!request.otherUserId)return;
  // Do not auto-accept unexpected verification. UI must select a school-approved room.
  enrollmentRequests.set(request.transactionId,request);
  emit({kind:'verification-request',requestId:request.transactionId,userId:request.otherUserId,deviceId:request.otherDeviceId??null});
 };
 const sync=async(value)=>{
  if(value===SyncState.Prepared||value===SyncState.Syncing){
   if(enrollmentCheck||value===SyncState.Syncing&&state==='ready'&&Date.now()-lastEnrollmentCheck<15_000)return;
   enrollmentCheck=(async()=>{try{setState(await enrolled()?'ready':'enrollment_required')}catch{setState('enrollment_required')}finally{lastEnrollmentCheck=Date.now();enrollmentCheck=undefined;}})();
   await enrollmentCheck;
  }else setState(value===SyncState.Error?'error':'connecting');
 };
 try{
  await client.initRustCrypto({useIndexedDB:true,cryptoDatabasePrefix:config.cryptoDatabasePrefix,storageKey:new Uint8Array(storeKey)});
  cryptoApi=client.getCrypto();
  if(!cryptoApi)throw Error('Rust crypto unavailable');
  cryptoApi.setDeviceIsolationMode(new OnlySignedDevicesIsolationMode());
  cryptoApi.setTrustCrossSignedDevices(true);
  client.on(ClientEvent.Sync,sync);
  client.on(RoomEvent.Timeline,observe);
  client.on(MatrixEventEvent.Decrypted,observe);
  client.on(CryptoEvent.VerificationRequestReceived,onVerificationRequest);
  await client.startClient({initialSyncLimit:50});
 }catch(e){client.stopClient();guard.close();unlock();throw Error('Secure messaging initialization failed',{cause:e});}
 async function peerIdentity(roomId,userId,deviceId){
  if(!await enrolled()||!await config.authorizeRoom(roomId)||typeof config.getApprovedPeerIdentity!=='function')throw Error('Verified school enrollment required');
  const room=client.getRoom(roomId);
  if(!room||room.getMyMembership()!=='join'||!await cryptoApi.isEncryptionEnabledInRoom(roomId)||!room.getJoinedMembers().some(m=>m.userId===userId)||!await config.isApprovedSender({roomId,sender:userId}))throw Error('Verification not authorized for this peer');
  const approval=await config.getApprovedPeerIdentity({roomId,userId});
  if(!isString(approval?.masterKey)||!Array.isArray(approval.devices))throw Error('Independent identity proof unavailable');
  // Query known/uncached devices. The actual encrypted room must track this user;
  // SAS will refuse a device absent from the local crypto store.
  const keys=await cryptoApi.getUserDeviceInfo([userId],true);
  const master=(await cryptoApi.getUserCrossSigningKeys(userId))?.master_key;
  const entries=master?.user_id===userId&&master?.usage?.includes('master')?Object.values(master.keys):[];
  if(entries?.length!==1||entries[0]!==approval.masterKey)throw Error('Peer master identity does not match independently approved school pin');
  const d=keys.get(userId)?.get(deviceId);
  if(!d||!approval.devices.some(x=>x.deviceId===deviceId&&x.ed25519Key===d.getFingerprint()&&x.curve25519Key===d.getIdentityKey()))throw Error('Peer device not independently approved');
  return approval;
 }
 async function beginEnrollment(){
  if(!await freshSession()||typeof config.authorizeEnrollmentBootstrap!=='function'||typeof config.submitEnrollmentPublicKeys!=='function'||typeof config.authorizeSigningUpload!=='function')throw Error('Initial enrollment approval unavailable');
  if(await cryptoApi.isCrossSigningReady()){
   if(await enrolled())return {status:'ready'};
   const keys=await cryptoApi.getOwnDeviceKeys(),masterKey=await cryptoApi.getCrossSigningKeyId();
   if(!masterKey)throw Error('Existing identity recovery required');
   await config.submitEnrollmentPublicKeys({userId:config.userId,deviceId:config.deviceId,ed25519Key:keys.ed25519,curve25519Key:keys.curve25519,masterKey});
   return {status:'pending-review'};
  }
  // No silent reset: only first independent authority-approved initialization
  // can generate new keys. Existing published master requires recovery.
  await cryptoApi.getUserDeviceInfo([config.userId],true);
  const old=(await cryptoApi.getUserCrossSigningKeys(config.userId))?.master_key;
  if(old)throw Error('Existing identity found; use verified device recovery');
  if(!await config.authorizeEnrollmentBootstrap({userId:config.userId,deviceId:config.deviceId}))throw Error('Initial enrollment not authorized');
  await cryptoApi.bootstrapCrossSigning({setupNewCrossSigning:false,authUploadDeviceSigningKeys:async makeRequest=>{
   if(!await freshSession()||!await config.authorizeEnrollmentBootstrap({userId:config.userId,deviceId:config.deviceId}))throw Error('Enrollment session expired');
   return config.authorizeSigningUpload(makeRequest);
  }});
  const keys=await cryptoApi.getOwnDeviceKeys(),masterKey=await cryptoApi.getCrossSigningKeyId();
  if(!masterKey||!keys.ed25519||!keys.curve25519)throw Error('Enrollment keys unavailable');
  await config.submitEnrollmentPublicKeys({userId:config.userId,deviceId:config.deviceId,ed25519Key:keys.ed25519,curve25519Key:keys.curve25519,masterKey});
  return {status:'pending-review'};
 }
 // Matrix Rust verification callbacks can settle around a listener boundary.
 // Poll only the local phase (no network); enter the cryptographic start once
 // and recheck the school-approved identity immediately before it. Timeout
 // fails closed and permits an explicit new supervised attempt.
 function watchSasPhase(request,expected,action){
  const requestId=request.transactionId;if(!requestId||sasPhaseWatchers.has(requestId)||sasVerifierCleanups.has(requestId)||sasInFlight.has(requestId))throw Error('Verification already active');
  const deadline=Date.now()+90_000;let timer,finished=false;
  const cleanup=()=>{if(finished)return;finished=true;clearInterval(timer);request.removeListener(VerificationRequestEvent.Change,tick);sasPhaseWatchers.delete(requestId);};
  const failPhase=(code)=>{cleanup();enrollmentRequests.delete(requestId);if(!closed){emit({kind:'error',code});void request.cancel().catch(()=>{});}};
  const tick=()=>{
   if(closed){cleanup();return;}
   if(finished)return;
   if(request.phase===VerificationPhase.Cancelled||request.phase===VerificationPhase.Done){failPhase('VERIFICATION_TERMINATED');return;}
   if(Date.now()>=deadline){failPhase(request.phase===VerificationPhase.Ready?'VERIFICATION_READY_TIMEOUT':request.phase===VerificationPhase.Started?'VERIFICATION_STARTED_TIMEOUT':'VERIFICATION_WAIT_TIMEOUT');return;}
   if(request.phase!==expected||(expected===VerificationPhase.Started&&!request.verifier))return;
   // Mark handled synchronously before doing async identity checks.
   sasInFlight.add(requestId);cleanup();
   void action().catch(()=>{enrollmentRequests.delete(requestId);if(!closed){emit({kind:'error',code:'VERIFICATION_FAILED'});void request.cancel().catch(()=>{});}}).finally(()=>sasInFlight.delete(requestId));
  };
  sasPhaseWatchers.set(requestId,cleanup);
  request.on(VerificationRequestEvent.Change,tick);timer=setInterval(tick,300);tick();
  return cleanup;
 }
 function startSas(request,verifier,roomId,userId,deviceId){
  const requestId=request.transactionId;
  if(!requestId||sasVerifierCleanups.has(requestId))throw Error('Invalid verification session');
  const show=(callbacks)=>{
   if(closed||!callbacks||sasActions.has(requestId))return;
   sasActions.set(requestId,{callbacks,roomId,userId,deviceId,request});
   emit({kind:'verification-sas',requestId,roomId,userId,sas:callbacks.sas});
  };
  const cleanup=()=>{verifier.removeListener(VerifierEvent.ShowSas,show);sasActions.delete(requestId);enrollmentRequests.delete(requestId);sasVerifierCleanups.delete(requestId);};
  sasVerifierCleanups.set(requestId,cleanup);
  verifier.on(VerifierEvent.ShowSas,show);
  const current=verifier.getShowSasCallbacks();if(current)show(current);
  void verifier.verify().then(async()=>{
   cleanup();
   if(closed)return;
   await peerIdentity(roomId,userId,deviceId);
   if(!(await cryptoApi.getUserVerificationStatus(userId)).isVerified())throw Error('Peer verification incomplete');
   emit({kind:'verification-complete',requestId,roomId,userId});
  }).catch(()=>{cleanup();emit({kind:'error',code:'VERIFICATION_FAILED'});});
 }
 async function beginPeerVerification(roomId,userId,deviceId){
  await peerIdentity(roomId,userId,deviceId);
  if((await cryptoApi.getUserVerificationStatus(userId)).isVerified())return {status:'already-verified'};
  const request=await cryptoApi.requestDeviceVerification(userId,deviceId);
  watchSasPhase(request,VerificationPhase.Ready,async()=>{
   await peerIdentity(roomId,userId,deviceId);
   if(closed||request.phase!==VerificationPhase.Ready)throw Error('Verification phase changed');
   const verifier=await request.startVerification('m.sas.v1');
   if(closed)throw Error('Verification closed');
   startSas(request,verifier,roomId,userId,deviceId);
  });
  return {status:'pending',requestId:request.transactionId};
 }
 async function acceptPeerVerification(requestId,roomId){
  const request=enrollmentRequests.get(requestId);
  const uid=request?.otherUserId,did=request?.otherDeviceId;
  if(!request||!id(uid)||!id(did))throw Error('Verification request unavailable');
  await peerIdentity(roomId,uid,did);
  const cleanup=watchSasPhase(request,VerificationPhase.Started,async()=>{
   await peerIdentity(roomId,uid,did);
   if(closed||request.phase!==VerificationPhase.Started||!request.verifier)throw Error('Verification phase changed');
   startSas(request,request.verifier,roomId,uid,did);
  });
  try{await request.accept();}catch(e){cleanup();throw e;}
 }
 async function confirmPeerVerification(requestId,matched){
  const entry=sasActions.get(requestId);if(!entry)throw Error('Verification code unavailable');
  if(matched!==true){entry.callbacks.mismatch();sasActions.delete(requestId);return;}
  // A human must explicitly compare SAS through trusted channel; even matching
  // SAS is insufficient without the independent school pin refreshed here.
  await peerIdentity(entry.roomId,entry.userId,entry.deviceId);
  await entry.callbacks.confirm();sasActions.delete(requestId);
 }
 async function verifiedRoster(room){
  const roomId=room.roomId, ids=(await room.getEncryptionTargetMembers()).map(m=>m.userId).sort();
  const response=await config.getApprovedDeviceRoster({roomId}),approved=response?.devices,revision=response?.revision;
  if(!isString(revision)||revision.length>256||!Array.isArray(approved)||!approved.length||approved.length>100||new Set(ids).size!==2)throw Error('Device roster unavailable');
  const wanted=approved.map(d=>[d.userId,d.deviceId,d.ed25519Key,d.curve25519Key]);
  if(wanted.some(t=>t.some(x=>!isString(x))||!ids.includes(t[0]))||ids.some(u=>!wanted.some(t=>t[0]===u)))throw Error('Invalid approved device roster');
  const sdk=await cryptoApi.getUserDeviceInfo([...new Set(ids)],true), actual=[];
  for(const uid of [...new Set(ids)]){
   const devices=sdk.get(uid);
   if(!devices?.size)throw Error('Waiting for verified device keys');
   for(const d of devices.values()){
    const state=await cryptoApi.getDeviceVerificationStatus(uid,d.deviceId);
    if(!state?.signedByOwner||state.blocked||!state.isVerified())throw Error('Unverified or changed device roster');
    const row=[uid,d.deviceId,d.getFingerprint(),d.getIdentityKey()];
    if(row.some(x=>!isString(x)))throw Error('Device keys unavailable');
    actual.push(row);
   }
  }
  const canonical=(rows)=>JSON.stringify(rows.map(r=>JSON.stringify(r)).sort());
  if(canonical(wanted)!==canonical(actual)||new Set(wanted.map(d=>JSON.stringify(d.slice(0,2)))).size!==wanted.length)
     throw Error('Approved devices changed; waiting for fresh key synchronization');
  return {fingerprint:canonical(wanted),revision};
 }
 async function sendInner(roomId,kind,text,opts={},targetEventId){
  if(!goodText(text)||kind!=='delete'&&!text.trim()&&!opts.resourceId)throw Error('Invalid message');
  if(opts.resourceId&&!id(opts.resourceId))throw Error('Invalid material reference');
  if(opts.replyTo&&!id(opts.replyTo))throw Error('Invalid reply');
  if(kind!=='message'&&(accepted.get(roomId)?.get(targetEventId)?.sender!==config.userId||accepted.get(roomId)?.get(targetEventId)?.deleted))throw Error('Message unavailable');
  const room=await freshRoom(roomId);
  const roster=await verifiedRoster(room);
  // Always discard on first send after app startup, or after any membership,
  // identity or device roster change. No stale Megolm group key reuse.
  if(rosterHashes.get(roomId)!==roster.fingerprint){await cryptoApi.forceDiscardSession(roomId);rosterHashes.set(roomId,roster.fingerprint);}
  if(opts.resourceId&&!await config.authorizeResource({roomId,resourceId:opts.resourceId}))throw Error('Material unavailable');
  // Explicitly recheck encrypted room immediately before SDK send.
  if(!await enrolled()||!await config.authorizeRoom(room.roomId)||!await cryptoApi.isEncryptionEnabledInRoom(roomId)||closed)throw Error('Room authorization changed');
  const rechecked=await verifiedRoster(room);
  if(rechecked.fingerprint!==roster.fingerprint||rechecked.revision!==roster.revision){await cryptoApi.forceDiscardSession(roomId);rosterHashes.delete(roomId);throw Error('Device roster changed; retry securely');}
  const messageId=globalThis.crypto.randomUUID();
  const payload={v:1,kind,roomId,sender:config.userId,messageId,...(targetEventId?{targetEventId}:{}),...(opts.resourceId?{resourceId:opts.resourceId}:{}),...(opts.replyTo?{replyTo:opts.replyTo}:{})};
  dispatchRevisions.set(roomId,roster.revision);
  try{
    const response=await client.sendEvent(roomId,'m.room.message',{msgtype:'m.text',body:text,[FIELD]:payload},messageId);
    return {roomId,eventId:response.event_id,messageId};
  }finally{dispatchRevisions.delete(roomId);}
 }
 async function sendOperation(roomId,...args){
  const prev=roomSendQueues.get(roomId)??Promise.resolve();
  const next=prev.catch(()=>{}).then(()=>sendInner(roomId,...args));
  roomSendQueues.set(roomId,next);
  try{return await next}finally{if(roomSendQueues.get(roomId)===next)roomSendQueues.delete(roomId);}
 }
 return {
  subscribe(fn){if(typeof fn!=='function')throw Error('Expected subscriber');listeners.add(fn);fn({kind:'status',status:state});return ()=>listeners.delete(fn);},
  async open(roomId){await prepareRoom(roomId);const room=await freshRoom(roomId);opened.add(roomId);for(const ev of room.getLiveTimeline().getEvents())observe(ev);await ingest;return {roomId};},
  beginEnrollment,beginPeerVerification,acceptPeerVerification,confirmPeerVerification,
  send:(roomId,text,opts)=>sendOperation(roomId,'message',text,optionsOf(opts)),
  edit:(roomId,targetEventId,text,opts)=>sendOperation(roomId,'edit',text,optionsOf(opts),targetEventId),
  remove:(roomId,targetEventId)=>sendOperation(roomId,'delete','',{},targetEventId),
  close(){closed=true;listeners.clear();opened.clear();accepted.clear();client.removeListener(ClientEvent.Sync,sync);client.removeListener(RoomEvent.Timeline,observe);client.removeListener(MatrixEventEvent.Decrypted,observe);client.removeListener(CryptoEvent.VerificationRequestReceived,onVerificationRequest);for(const cleanup of sasPhaseWatchers.values())cleanup();for(const cleanup of sasVerifierCleanups.values())cleanup();sasInFlight.clear();enrollmentRequests.clear();sasActions.clear();client.stopClient();pending.clear();rosterHashes.clear();roomSendQueues.clear();dispatchRevisions.clear();guard.close();unlock();},
 };
}
