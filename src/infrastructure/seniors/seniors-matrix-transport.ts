import { NextResponse, type NextRequest } from "next/server";
import { requireStudentApi, requireTeacherApi, requireParentApi, requireSchoolAdminApi, isApiError } from "@/infrastructure/seniors/seniors-api-auth";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
import { mayContact, getAuthorizedRoom, getRoomForPeer, bindProvisionedRoom, mayShareTopic, type MessageActor } from "@/infrastructure/seniors/seniors-messages-policy";
import { authorizeMatrixRequest, filterMatrixSync, filterMatrixEnrollmentSync, validateMatrixRoomSnapshot, validRoomEvent, isReportableMatrixEvent, type MatrixGatewayPolicy } from "@/infrastructure/seniors/seniors-matrix-gateway";

// Private enrollment authority owns Matrix credentials and verified identity
// directory. It must never be accessible from browsers; see deployment gate.
type EnrolledDevice={userId:string;deviceId:string;upstreamAccessToken:string;deviceProof:string};
type Obj=Record<string,unknown>;
const object=(v:unknown):v is Obj=>!!v&&typeof v==="object"&&!Array.isArray(v);
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
const small=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=512&&!/[\u0000-\u001f\u007f]/.test(v);
export const matrixJson=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
function privateOrigin(name:string){
 const v=process.env[name];if(!v)throw Error("Not configured");
 const u=new URL(v);
 if(u.username||u.password||u.pathname!=="/"||u.search||u.hash||
   (u.protocol!=="https:"&&!(process.env.SENIORS_ISOLATED_TEST_DB==="1"&&u.protocol==="http:"&&["127.0.0.1","localhost"].includes(u.hostname))))throw Error("Invalid private service origin");
 return u.origin;
}
function settings(){
 if(!messagesReleaseEnabled())throw Error("Unavailable");
 const secret=process.env.SENIORS_MATRIX_BROKER_TOKEN;
 if(!secret||secret.length<32)throw Error("Not configured");
 return {upstream:privateOrigin("SENIORS_MATRIX_UPSTREAM_URL"),broker:privateOrigin("SENIORS_MATRIX_BROKER_URL"),secret};
}
async function broker(path:string,data:Obj):Promise<Obj>{
 const s=settings();
 const response=await fetch(s.broker+path,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+s.secret},body:JSON.stringify(data),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(process.env.SENIORS_ISOLATED_TEST_DB==="1"?90000:path==="/v1/rooms/dispatch"||path==="/v1/rooms/provision"?30000:15000)});
 if(!response.ok)throw Error("Enrollment authority unavailable");
 const out=await readBounded(response,256_000);
 if(!object(out))throw Error("Invalid enrollment authority response");return out;
}
async function readBounded(input:Request|Response,max:number):Promise<unknown>{
 if(!input.body)throw Error("Missing body");
 const r=input.body.getReader();let length=0;const chunks:Uint8Array[]=[];
 while(true){const {done,value}=await r.read();if(done)break;length+=value.byteLength;if(length>max){await r.cancel();throw Error("Body too large");}chunks.push(value);}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function scope(a:MessageActor){return {tenantId:a.tenantId,userId:a.userId,role:a.role};}
function sameActor(a:MessageActor,b:MessageActor){return a.tenantId===b.tenantId&&a.userId===b.userId&&a.role===b.role;}
function proveDevice(request:Request):string {
 const proof=request.headers.get("X-Seniors-Device-Proof");
 if(!proof||!(/^[a-f0-9]{64}$/).test(proof))throw Error("Device possession proof required");
 return proof;
}
async function currentDevice(a:MessageActor,deviceId:string,deviceProof:string):Promise<EnrolledDevice>{
 if(!validId(deviceId)||!(/^[a-f0-9]{64}$/).test(deviceProof))throw Error("Invalid device");
 const d=await broker("/v1/enrollment/session",{actor:scope(a),deviceId,deviceProof});
 if(d.approved!==true||d.deviceId!==deviceId||!small(d.userId)||!d.userId.startsWith("@")||!small(d.upstreamAccessToken))throw Error("Device enrollment required");
 return {userId:d.userId,deviceId,upstreamAccessToken:d.upstreamAccessToken,deviceProof};
}
async function peerForMxid(a:MessageActor,mxid:string):Promise<string|null>{
 if(!small(mxid)||!mxid.startsWith("@"))return null;
 const d=await broker("/v1/enrollment/resolve",{actor:scope(a),matrixUserId:mxid});
 if(d.approved!==true||!small(d.peerId)||!await mayContact(a,d.peerId))return null;
 // Cross-user key exchange only after a registered, non-blocked room exists.
 const room=await getRoomForPeer(a,d.peerId);
 return room&&!room.blocked?d.peerId:null;
}
async function upstream(device:EnrolledDevice,method:string,path:string[],search:URLSearchParams,body?:unknown):Promise<{status:number;data:Obj}>{
 const url=new URL(settings().upstream+"/"+path.map(encodeURIComponent).join("/")+(path.at(-1)==="pushrules"?"/":""));
 for(const [k,v] of search)url.searchParams.append(k,v);
 const res=await fetch(url,{method,headers:{Authorization:"Bearer "+device.upstreamAccessToken,...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(process.env.SENIORS_ISOLATED_TEST_DB==="1"?90000:35000)});
 const parsed=await readBounded(res,4_000_000);
 if(!object(parsed))throw Error("Invalid Matrix response");
 if(!res.ok)return {status:res.status,data:{errcode:res.status===404?"M_NOT_FOUND":res.status===403?"M_FORBIDDEN":res.status===429?"M_LIMIT_EXCEEDED":"M_UNKNOWN",error:"Message service rejected operation"}};
 return {status:res.status,data:parsed};
}
export async function requireMatrixActor(request:NextRequest,slug:string,role:string):Promise<MessageActor|NextResponse>{
 try{settings();}catch{return matrixJson({error:"Messaging is not available"},503);}
 if(role!=="student"&&role!=="teacher"&&role!=="parent")return matrixJson({error:"Forbidden"},403);
 const a=await (role==="student"?requireStudentApi:role==="teacher"?requireTeacherApi:requireParentApi)(request,slug);
 if(isApiError(a)){a.headers.set("Cache-Control","private, no-store");return a;}
 const limit=await enforceDistributedRateLimit([{key:"seniors-matrix:"+a.tenantId+":"+a.session.userId,maxRequests:300,windowMs:60_000}]);
 if(limit){limit.headers.set("Cache-Control","private, no-store");return limit;}
 if(request.method!=="GET"&&request.headers.get("origin")!==request.nextUrl.origin)return matrixJson({error:"Invalid origin"},403);
 return {tenantId:a.tenantId,userId:a.session.userId,role};
}
const roomSyncFilter={room:{timeline:{limit:50,types:["m.room.encrypted","m.room.redaction","m.room.member","m.room.encryption","m.room.join_rules","m.room.create","m.room.history_visibility"]}},presence:{types:[]},account_data:{types:[]}};
const enrollmentSyncFilter={room:{rooms:[],timeline:{limit:0}},presence:{types:[]},account_data:{types:[]}};
function safeQuery(path:string[],source:URLSearchParams,enrollment=false):URLSearchParams{
 const out=new URLSearchParams();
 const allowed=["since","timeout","full_state","set_presence","from","to","dir","limit","start","end","filter","at","membership","not_membership"];
 // All arbitrary Matrix filters, access_token, user_id and impersonation/AS
 // parameters are denied. The gateway derives identity from Seniors auth.
 for(const [k,v] of source){
   if(k==="_cacheBuster"){if(!/^\d{1,20}$/.test(v))throw Error("Invalid cachebuster");continue;}
   if(k==="use_state_after"){if(!["true","false"].includes(v))throw Error("Invalid sync option");continue;} // omit; filter legacy state+timeline safely
   if(!allowed.includes(k)||v.length>8192)throw Error("Invalid Matrix query");
   if(k==="timeout")out.set(k,String(Math.min(25000,Math.max(0,Number(v)||0))));
   else if(k==="limit")out.set(k,String(Math.min(100,Math.max(1,Number(v)||20))));
   else if(k==="set_presence")out.set(k,"offline");
   else if(k==="filter"){
    if(/^\d{1,20}$/.test(v)){/* Server owns the sync filter, not a stale enrollment filter ID. */}
    else {let parsed:unknown;try{parsed=JSON.parse(v);}catch{throw Error("Invalid sync filter");}if(!object(parsed))throw Error("Invalid sync filter");
      /* Validated; the server-owned filter is used below. */}
   }
   else out.set(k,v);
 }
 if(path.join("/") === "_matrix/client/v3/sync")out.set("filter",JSON.stringify(enrollment?enrollmentSyncFilter:roomSyncFilter));
 return out;
}
async function verifiedRoom(a:MessageActor,d:EnrolledDevice,roomId:string,historicalReport=false){
 const room=await getAuthorizedRoom(a,roomId);if(!room)return null;
 const peer=await broker(historicalReport?"/v1/enrollment/peer-history":"/v1/enrollment/peer",{actor:scope(a),peerId:room.peerId});
 if((historicalReport?peer.historicallyApproved!==true:peer.approved!==true)||!small(peer.matrixUserId)||peer.matrixUserId===d.userId)return null;
 const expected=[d.userId,peer.matrixUserId];
 const read=(...path:string[])=>upstream(d,"GET",["_matrix","client","v3","rooms",roomId,...path],new URLSearchParams());
 const [members,encryption,join,creation,history]=await Promise.all([read("members"),read("state","m.room.encryption"),read("state","m.room.join_rules"),read("state","m.room.create"),read("state","m.room.history_visibility")]);
 if([members,encryption,join,creation,history].some(x=>x.status!==200)||!validateMatrixRoomSnapshot(expected,members.data,encryption.data,join.data,creation.data,history.data))return null;
 return {...room,matrixMemberIds:expected};
}
function policy(a:MessageActor,d:EnrolledDevice):MatrixGatewayPolicy{
 const mayExchange=async(mxid:string)=>{
  if(mxid===d.userId)return true;
  const peer=await peerForMxid(a,mxid);if(!peer)return false;
  const room=await getRoomForPeer(a,peer);if(!room||room.blocked)return false;const current=await verifiedRoom(a,d,room.roomId);return !!current&&!current.blocked;
 };
 return {ownMatrixId:d.userId,ownDeviceId:d.deviceId,
  mayExchangeKeys:mayExchange,
  mayUseDevice:async(mxid,device)=>{
   if(!await mayExchange(mxid))return false;
   const proof=await broker("/v1/enrollment/approved-device",{actor:scope(a),matrixUserId:mxid,targetDeviceId:device});
   return proof.approved===true;
  },
  room:async room=>verifiedRoom(a,d,room),
  mayRedactOwnEvent:async (room,event)=>{
    const result=await upstream(d,"GET",["_matrix","client","v3","rooms",room,"event",event],new URLSearchParams());
    return result.status===200&&result.data.sender===d.userId&&result.data.event_id===event&&result.data.type==="m.room.encrypted"&&(!result.data.room_id||result.data.room_id===room);
  }};
}
async function filterKeyResponse(a:MessageActor,p:MatrixGatewayPolicy,data:Obj){
 const result:Obj={device_keys:{},master_keys:{},self_signing_keys:{},user_signing_keys:{}};
 if(!object(data.device_keys))return result;
 for(const [user,devices] of Object.entries(data.device_keys)){
  if(!object(devices)||!await p.mayExchangeKeys(user))continue;
  let masterKey:string|undefined;const validDevices:Obj={};
  for(const [id,k] of Object.entries(devices)){
   if(!object(k)||k.user_id!==user||k.device_id!==id||!object(k.keys))continue;
   const proof=await broker("/v1/enrollment/approved-device",{actor:scope(a),matrixUserId:user,targetDeviceId:id});
   if(proof.approved!==true||k.keys["ed25519:"+id]!==proof.ed25519Key||k.keys["curve25519:"+id]!==proof.curve25519Key||!small(proof.masterKey))continue;
   if(masterKey&&masterKey!==proof.masterKey)continue;masterKey=proof.masterKey;validDevices[id]=k;
  }
  if(!masterKey||!Object.keys(validDevices).length)continue;
  const master=object(data.master_keys)?data.master_keys[user]:null;
  if(!object(master)||!object(master.keys)||Object.values(master.keys).length!==1||Object.values(master.keys)[0]!==masterKey)continue;
  (result.device_keys as Obj)[user]=validDevices;
  (result.master_keys as Obj)[user]=master;
  for(const f of ["self_signing_keys","user_signing_keys"])if(object(data[f])&&object(data[f][user]))(result[f] as Obj)[user]=data[f][user];
 }
 return result;
}
export async function matrixProxy(request:NextRequest,slug:string,role:string,deviceId:string,path:string[]){
 try{
  const actor=await requireMatrixActor(request,slug,role);if(actor instanceof NextResponse)return actor;
  const d=await currentDevice(actor,deviceId,proveDevice(request)),p=policy(actor,d);
  if(request.method==="GET"&&path.length===7&&path[0]==="_matrix"&&path[1]==="client"&&path[2]==="v3"&&path[3]==="user"&&path[4]===d.userId&&path[5]==="filter"&&/^\d{1,20}$/.test(path[6]))return matrixJson({errcode:"M_NOT_FOUND",error:"Filter refresh required"},404);
  if(request.method==="GET"&&path.join("/")==="_matrix/client/v3/voip/turnServer")return matrixJson({uris:[],ttl:0});
  const body=request.method==="GET"?undefined:await readBounded(request,256_000);
  const decision=await authorizeMatrixRequest(request.method,path,body,p);
  if(!decision.allowed)return matrixJson({errcode:"M_FORBIDDEN",error:"Operation unavailable"},403);
  if(decision.roomId&&request.method==="PUT"&&path[5]==="send"&&path[6]==="m.room.encrypted"){
   const revision=request.headers.get("X-Seniors-Device-Roster");
   if(!revision||!(/^[a-f0-9]{64}$/).test(revision))return matrixJson({errcode:"M_FORBIDDEN",error:"Device roster refresh required"},403);
   const room=await p.room(decision.roomId);if(!room||room.blocked)return matrixJson({errcode:"M_FORBIDDEN",error:"Room unavailable"},403);
   const sent=await broker("/v1/rooms/dispatch",{actor:scope(actor),deviceId,deviceProof:d.deviceProof,roomId:decision.roomId,txId:path[7],revision,envelope:body});
   if(!small(sent.event_id))return matrixJson({errcode:"M_UNAVAILABLE",error:"Send unavailable"},503);
   return matrixJson({event_id:sent.event_id});
  }
  const query=safeQuery(path,request.nextUrl.searchParams);
  const safeBody=path.slice(3).join("/")===("user/"+d.userId+"/filter")?roomSyncFilter:body;
  const reply=await upstream(d,request.method,path,query,safeBody);
  // Recheck account enrollment/portal and room permission after long poll,
  // in case account or authorization was revoked during upstream processing.
  const reauth=await requireMatrixActor(request,slug,role);
  if(reauth instanceof NextResponse)return reauth;
  if(!sameActor(actor,reauth))return matrixJson({error:"Session changed"},403);
  await currentDevice(actor,deviceId,proveDevice(request));
  if(decision.roomId){
   const current=await p.room(decision.roomId);
   if(!current||current.blocked||current.matrixMemberIds?.length!==2)return matrixJson({errcode:"M_FORBIDDEN",error:"Room unavailable"},403);
   if(reply.status===200&&path[5]==="messages"){
    const ids=current.matrixMemberIds;
    if(Array.isArray(reply.data.chunk))reply.data.chunk=reply.data.chunk.filter(e=>validRoomEvent(e,ids));
    if(Array.isArray(reply.data.state))reply.data.state=reply.data.state.filter(e=>validRoomEvent(e,ids));
   }
   if(reply.status===200&&path[5]==="event"&&!validRoomEvent(reply.data,current.matrixMemberIds))return matrixJson({errcode:"M_FORBIDDEN",error:"Event unavailable"},403);
  }
  if(reply.status===200&&path.slice(3).join("/")==="keys/query")return matrixJson(await filterKeyResponse(actor,p,reply.data));
  return matrixJson(decision.sync&&reply.status===200?await filterMatrixSync(reply.data,p):reply.data,reply.status);
 }catch{return matrixJson({errcode:"M_UNAVAILABLE",error:"Messaging service unavailable"},503);}
}
export async function matrixSession(request:NextRequest,slug:string,role:string){
 try {
  const a=await requireMatrixActor(request,slug,role);if(a instanceof NextResponse)return a;
  const body=await readBounded(request,4096);if(!object(body)||!validId(body.deviceId))return matrixJson({error:"Invalid device"},400);
  if(body.op==="request-enrollment"){
    const d=await broker("/v1/enrollment/request",{actor:scope(a),deviceId:body.deviceId,deviceProof:proveDevice(request)});
    if(!small(d.userId)||d.deviceId!==body.deviceId||(!d.pending&&!d.approved))return matrixJson({error:"Enrollment unavailable"},503);
    return matrixJson({pending:d.pending===true,approved:d.approved===true,userId:d.userId,deviceId:d.deviceId,baseUrl:request.nextUrl.origin+"/api/tenants/"+encodeURIComponent(slug)+"/seniors/messages/enrollment/"+role+"/"+d.deviceId,accessToken:"seniors-gateway-only"});
  }
  const d=await currentDevice(a,body.deviceId,proveDevice(request));
  if(body.op==="room-device-roster"){
   if(!small(body.roomId))return matrixJson({error:"Room unavailable"},404);
   const current=await verifiedRoom(a,d,body.roomId);if(!current||current.blocked)return matrixJson({error:"Room unavailable"},404);
   const roster=await broker("/v1/rooms/roster",{actor:scope(a),deviceId:d.deviceId,deviceProof:d.deviceProof,roomId:body.roomId});
   if(!Array.isArray(roster.devices)||!small(roster.revision)||!(/^[a-f0-9]{64}$/).test(roster.revision))return matrixJson({error:"Roster unavailable"},503);
   return matrixJson({devices:roster.devices,revision:roster.revision});
  }
  if(body.op==="peer-identity"){
   if(!small(body.roomId)||!small(body.userId)||body.userId===d.userId)return matrixJson({error:"Invalid peer"},400);
   const room=await verifiedRoom(a,d,body.roomId);
   if(!room||room.blocked||!room.matrixMemberIds.includes(body.userId))return matrixJson({error:"Peer unavailable"},404);
   const roster=await broker("/v1/rooms/roster",{actor:scope(a),deviceId:d.deviceId,deviceProof:d.deviceProof,roomId:body.roomId});
   if(!Array.isArray(roster.devices))return matrixJson({error:"Roster unavailable"},503);
   const devices=roster.devices.filter(k=>object(k)&&k.userId===body.userId);
   if(!devices.length||devices.length>20)return matrixJson({error:"Peer unavailable"},404);
   let masterKey:string|undefined;
   for(const item of devices){
    if(!object(item)||!small(item.deviceId))return matrixJson({error:"Roster unavailable"},503);
    const proof=await broker("/v1/enrollment/approved-device",{actor:scope(a),matrixUserId:body.userId,targetDeviceId:item.deviceId});
    if(proof.approved!==true||!small(proof.masterKey)||(masterKey&&masterKey!==proof.masterKey))return matrixJson({error:"Peer unavailable"},404);
    masterKey=proof.masterKey;
   }
   return matrixJson({userId:body.userId,masterKey,devices});
  }
  if(body.op==="verify-session")return matrixJson({verified:body.userId===d.userId});
  if(body.op==="verify-enrollment"){
    if(!small(body.ed25519Key)||!small(body.curve25519Key)||!small(body.masterKey)||body.userId!==d.userId)return matrixJson({verified:false});
    const checked=await broker("/v1/enrollment/verify",{actor:scope(a),matrixUserId:d.userId,deviceId:d.deviceId,deviceProof:d.deviceProof,ed25519Key:body.ed25519Key,curve25519Key:body.curve25519Key,masterKey:body.masterKey});
    return matrixJson({verified:checked.verified===true});
  }
  if(body.op==="verify-sender"){
    if(!small(body.roomId)||!small(body.sender))return matrixJson({verified:false});
    const room=await getAuthorizedRoom(a,body.roomId);if(!room||room.blocked)return matrixJson({verified:false});
    const check=await broker("/v1/enrollment/resolve",{actor:scope(a),matrixUserId:body.sender});
    if((body.sender!==d.userId&&check.peerId!==room?.peerId)||check.approved!==true)return matrixJson({verified:false});
    if(body.ed25519Key!==undefined&&!small(body.ed25519Key))return matrixJson({verified:false});
    const verified=await broker("/v1/enrollment/verify-sender",{actor:scope(a),deviceId:d.deviceId,deviceProof:d.deviceProof,roomId:body.roomId,matrixUserId:body.sender,ed25519Key:body.ed25519Key});
    return matrixJson({verified:verified.verified===true});
  }
  if(body.op!==undefined && body.op!=="open")return matrixJson({error:"Invalid operation"},400);
  return matrixJson({baseUrl:request.nextUrl.origin+"/api/tenants/"+encodeURIComponent(slug)+"/seniors/messages/matrix/"+role+"/"+d.deviceId,userId:d.userId,deviceId:d.deviceId,accessToken:"seniors-gateway-only",cryptoDatabasePrefix:"seniors-matrix:"+d.userId+":"+d.deviceId});
 }catch{return matrixJson({error:"Secure device enrollment required"},503);}
}
export async function matrixRoom(request:NextRequest,slug:string,role:string){
 try{
  const a=await requireMatrixActor(request,slug,role);if(a instanceof NextResponse)return a;
  const b=await readBounded(request,4096);if(!object(b)||!small(b.peerId)||!validId(b.deviceId)||!await mayContact(a,b.peerId))return matrixJson({error:"Contact unavailable"},404);
  const d=await currentDevice(a,b.deviceId,proveDevice(request));
  let room=await getRoomForPeer(a,b.peerId);
  if(room){const verified=await verifiedRoom(a,d,room.roomId);return verified?matrixJson({room:verified}):matrixJson({error:"Room membership verification failed"},503);}
  // Broker must be idempotent by canonical pair, create encrypted invite-only,
  // non-federated room with just these two pre-enrolled users, no public joins.
  const created=await broker("/v1/rooms/provision",{actor:scope(a),deviceId:d.deviceId,deviceProof:d.deviceProof,peerId:b.peerId});
  if(!small(created.roomId)||!small(created.peerMatrixId)||created.peerMatrixId===d.userId)return matrixJson({error:"Room unavailable"},503);
  const checked=await broker("/v1/enrollment/resolve",{actor:scope(a),matrixUserId:created.peerMatrixId});
  if(checked.approved!==true||checked.peerId!==b.peerId)return matrixJson({error:"Room unavailable"},503);
  const state=await upstream(d,"GET",["_matrix","client","v3","rooms",created.roomId,"state","m.room.encryption"],new URLSearchParams());
  const members=await upstream(d,"GET",["_matrix","client","v3","rooms",created.roomId,"joined_members"],new URLSearchParams());
  if(state.status!==200||state.data.algorithm!=="m.megolm.v1.aes-sha2"||members.status!==200||!object(members.data.joined)||Object.keys(members.data.joined).length!==2||!(d.userId in members.data.joined)||!(created.peerMatrixId in members.data.joined))return matrixJson({error:"Room membership verification failed"},503);
  if(!await bindProvisionedRoom(a,b.peerId,created.roomId))return matrixJson({error:"Room unavailable"},503);
  room=await verifiedRoom(a,d,created.roomId);
  return room?matrixJson({room}):matrixJson({error:"Room unavailable"},404);
 }catch{return matrixJson({error:"Messaging service unavailable"},503);}
}
export async function matrixReport(request:NextRequest,slug:string,role:string){
 try{
  const a=await requireMatrixActor(request,slug,role);if(a instanceof NextResponse)return a;
  const b=await readBounded(request,4096);if(!object(b)||!validId(b.deviceId)||!small(b.roomId))return matrixJson({error:"Invalid report"},400);
  const d=await currentDevice(a,b.deviceId,proveDevice(request));
  // Current Seniors actor/relationship and exact historical pair membership
  // remain mandatory. Revocation of peer devices doesn't erase report metadata.
  const room=await verifiedRoom(a,d,b.roomId,true);if(!room)return matrixJson({error:"Room unavailable"},404);
  const peer=room.matrixMemberIds.find(x=>x!==d.userId);if(!peer)return matrixJson({error:"Peer unavailable"},404);
  const cutoff=room.blockedAt?new Date(room.blockedAt).getTime():Number.POSITIVE_INFINITY;
  if(room.blocked&&!Number.isFinite(cutoff))return matrixJson({error:"Historical report unavailable"},503);
  const roomId=b.roomId;const eligibleEvent=(event:unknown):event is Obj=>isReportableMatrixEvent(event,peer,roomId,cutoff);
  if(b.op==="list"&&Object.keys(b).every(k=>["op","deviceId","roomId","from"].includes(k))){
   const query=new URLSearchParams({dir:"b",limit:"30"});if(b.from!==undefined){if(!small(b.from))return matrixJson({error:"Invalid page"},400);query.set("from",b.from);}
   const history=await upstream(d,"GET",["_matrix","client","v3","rooms",b.roomId,"messages"],query);
   if(history.status!==200||!Array.isArray(history.data.chunk))return matrixJson({error:"History unavailable"},503);
   return matrixJson({events:history.data.chunk.filter(eligibleEvent).map(e=>({eventId:e.event_id,timestamp:e.origin_server_ts,senderPeerId:room.peerId})),next:small(history.data.end)?history.data.end:null});
  }
  if(!small(b.eventId)||!b.eventId.startsWith("$")||!["bullying","inappropriate","harassment","unsafe","other"].includes(String(b.reason))||Object.keys(b).some(k=>!["deviceId","roomId","eventId","reason"].includes(k)))return matrixJson({error:"Invalid report"},400);
  const event=await upstream(d,"GET",["_matrix","client","v3","rooms",b.roomId,"event",b.eventId],new URLSearchParams());
  if(event.status!==200||event.data.event_id!==b.eventId||!eligibleEvent(event.data))return matrixJson({error:"Event unavailable"},404);
  // Metadata only, no plaintext or explicit evidence. Broker must route to
  // designated safeguarding reviewer, deduplicate actor+event, audit access.
  const result=await broker("/v1/reports/metadata",{actor:scope(a),deviceId:d.deviceId,deviceProof:d.deviceProof,peerId:room.peerId,roomId:b.roomId,eventId:b.eventId,reason:b.reason});
  return result.accepted===true?matrixJson({ok:true}):matrixJson({error:"Report unavailable"},503);
 }catch{return matrixJson({error:"Report unavailable"},503);}
}
// Restricted enrollment lane. Never sync, read rooms, or obtain other users' keys.
export async function matrixEnrollmentProxy(request:NextRequest,slug:string,role:string,deviceId:string,path:string[]){
 try {
  const a=await requireMatrixActor(request,slug,role);if(a instanceof NextResponse)return a;
  if(!validId(deviceId))return matrixJson({error:"Invalid device"},400);
  const pending=await broker("/v1/enrollment/request",{actor:scope(a),deviceId,deviceProof:proveDevice(request)});
  if(pending.pending!==true||pending.deviceId!==deviceId||!small(pending.userId)||!small(pending.upstreamAccessToken))return matrixJson({error:"Enrollment closed"},403);
  const d={userId:pending.userId,deviceId,upstreamAccessToken:pending.upstreamAccessToken,deviceProof:proveDevice(request)};
  const p:MatrixGatewayPolicy={ownMatrixId:d.userId,ownDeviceId:deviceId,mayExchangeKeys:async id=>id===d.userId,room:async()=>null,mayRedactOwnEvent:async()=>false};
  if(path.some(seg=>seg.includes("/")||seg.includes("\\")||seg==="."||seg===".."))return matrixJson({error:"Invalid request"},403);
  if(request.method==="GET"&&path.length===7&&path[0]==="_matrix"&&path[1]==="client"&&path[2]==="v3"&&path[3]==="user"&&path[4]===d.userId&&path[5]==="filter"&&/^\d{1,20}$/.test(path[6]))return matrixJson({errcode:"M_NOT_FOUND",error:"Filter refresh required"},404);
  if(request.method==="GET"&&path.join("/")==="_matrix/client/v3/voip/turnServer")return matrixJson({uris:[],ttl:0});
  const body=request.method==="GET"?undefined:await readBounded(request,256_000);
  const name=path.join("/");
  const safe=["_matrix/client/versions","_matrix/client/v3/account/whoami","_matrix/client/v3/keys/upload","_matrix/client/v3/keys/query","_matrix/client/v3/room_keys/version","_matrix/client/v3/capabilities","_matrix/client/v3/pushrules","_matrix/client/v1/rtc/transports"].includes(name);
  if(request.method==="GET"&&name==="_matrix/client/v3/sync"){
   const result=await upstream(d,"GET",path,safeQuery(path,request.nextUrl.searchParams,true));
   // The private broker may have revoked or approved the device while sync
   // was waiting. Drop this response rather than expose stale enrollment data.
   const reauth=await requireMatrixActor(request,slug,role);
   if(reauth instanceof NextResponse)return reauth;
   if(!sameActor(a,reauth))return matrixJson({error:"Session changed"},403);
   const latest=await broker("/v1/enrollment/request",{actor:scope(a),deviceId,deviceProof:d.deviceProof});
   if(latest.pending!==true||latest.deviceId!==deviceId||latest.userId!==d.userId)return matrixJson({error:"Enrollment closed"},403);
   return matrixJson(result.status===200?filterMatrixEnrollmentSync(result.data,d.userId):{error:"Enrollment sync unavailable"},result.status);
  }
  if(request.method==="POST"&&path.slice(3).join("/")===("user/"+d.userId+"/filter")){
   const result=await upstream(d,"POST",path,new URLSearchParams(),enrollmentSyncFilter);
   return matrixJson(result.data,result.status);
  }
  if(safe && (await authorizeMatrixRequest(request.method,path,body,p)).allowed){
   const result=await upstream(d,request.method,path,new URLSearchParams(),body);return matrixJson(result.data,result.status);
  }
  // Only write one's own cross-signing public keys or signatures; UIA may be
  // required by the homeserver. No server-side automatic approval.
  if(request.method==="POST"&&name==="_matrix/client/v3/keys/device_signing/upload"&&object(body)){
   if(Object.keys(body).some(k=>!["master_key","self_signing_key","user_signing_key"].includes(k)))return matrixJson({error:"Forbidden"},403);
   for(const key of Object.values(body))if(!object(key)||key.user_id!==d.userId)return matrixJson({error:"Forbidden"},403);
   const result=await broker("/v1/enrollment/cross-sign",{actor:scope(a),deviceId,deviceProof:d.deviceProof,keys:body});return result.uploaded===true?matrixJson({}):matrixJson({error:"Enrollment unavailable"},503);
  }
  if(request.method==="POST"&&name==="_matrix/client/v3/keys/signatures/upload"&&object(body)&&Object.keys(body).length===1&&Object.hasOwn(body,d.userId)){
   const result=await upstream(d,"POST",path,new URLSearchParams(),body);return matrixJson(result.data,result.status);
  }
  return matrixJson({error:"Enrollment operation forbidden"},403);
 }catch{return matrixJson({error:"Enrollment unavailable"},503);}
}


// This metadata-only endpoint requires both a current school-admin portal
// session and separate active safeguarding designation in private broker.
export async function matrixReviewerReports(request:NextRequest,slug:string){
 try{
  settings();
  const auth=await requireSchoolAdminApi(request,slug);
  if(isApiError(auth)){auth.headers.set("Cache-Control","private, no-store");return auth;}
  if(auth.session.impersonatedBy)return matrixJson({error:"Reviewer access unavailable"},403);
  const limit=await enforceDistributedRateLimit([{key:"seniors-matrix-review:"+auth.tenantId+":"+auth.session.userId,maxRequests:15,windowMs:60_000}]);
  if(limit)return matrixJson({error:"Please retry later"},429);
  const result=await broker("/v1/reports/reviewer-list",{actor:{tenantId:auth.tenantId,userId:auth.session.userId,role:"school-admin"}});
  return Array.isArray(result.reports)?matrixJson({reports:result.reports}):matrixJson({error:"Reviewer access unavailable"},503);
 }catch{return matrixJson({error:"Reviewer access unavailable"},503);}
}
