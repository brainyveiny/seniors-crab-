/** Gate for Matrix HTTP client-server traffic. Deny unknown paths by default.
 * The real upstream must be inaccessible from browsers; caller must bind
 * cookie session + device and never expose the upstream Matrix access token.
 */
type Json = Record<string, unknown>;
type Room = { roomId: string; peerId: string; blocked: boolean; matrixMemberIds?: string[] };
export interface MatrixGatewayPolicy {
  ownMatrixId: string;
  ownDeviceId: string;
  /** Resolves only a currently eligible peer (or this actor's own MXID). */
  mayExchangeKeys(mxid: string): Promise<boolean>;
  room(roomId: string): Promise<Room | null>;
  mayUseDevice?(mxid:string,deviceId:string):Promise<boolean>;
  /** Must fetch authoritative event and verify sender == actor and same room. */
  mayRedactOwnEvent(roomId: string, eventId: string): Promise<boolean>;
}
export type MatrixDecision = { allowed: true; roomId?: string; sync?: boolean } | { allowed: false };
const no: MatrixDecision = { allowed: false };
const ok: MatrixDecision = { allowed: true };
const obj=(v:unknown):v is Json=>!!v&&typeof v==="object"&&!Array.isArray(v);
const b64=(s:unknown,max=128_000):s is string=>typeof s==="string"&&s.length>=1&&s.length<=max&&/^[A-Za-z0-9+/_-]+={0,2}$/.test(s);
const token=(s:unknown):s is string=>typeof s==="string" && s.length>0&&s.length<=512&&!/[\u0000-\u001f\u007f]/.test(s);
async function permittedKeys(input: unknown,p:MatrixGatewayPolicy):Promise<boolean>{
 if(!obj(input)||Object.keys(input).length>50)return false;
 for(const u of Object.keys(input))if(!token(u)||!await p.mayExchangeKeys(u))return false;
 return true;
}
function isEncryptedContent(body: unknown): boolean {
 if(!obj(body)||body.algorithm!=="m.megolm.v1.aes-sha2"||!token(body.session_id)||!token(body.sender_key))return false;
 if(!b64(body.ciphertext)||body.ciphertext.length<16)return false;
 return Object.keys(body).every(k=>["algorithm","ciphertext","device_id","sender_key","session_id","m.relates_to"].includes(k))
   // cleartext relation metadata can be used for SDK replies/edits but cannot
   // include arbitrary message material.
   && (body["m.relates_to"]===undefined||safeRelation(body["m.relates_to"]));
}
function safeRelation(value:unknown):boolean{
 if(!obj(value)||Object.keys(value).some(k=>!["rel_type","event_id","m.in_reply_to","is_falling_back"].includes(k)))return false;
 if(value.event_id!==undefined&&!(token(value.event_id)&&value.event_id.startsWith("$")))return false;
 if(value.rel_type!==undefined&&!["m.replace","m.annotation","m.thread","m.reference"].includes(String(value.rel_type)))return false;
 if(value.is_falling_back!==undefined&&typeof value.is_falling_back!=="boolean")return false;
 if(value["m.in_reply_to"]!==undefined){
  const r=value["m.in_reply_to"];if(!obj(r)||Object.keys(r).length!==1||!token(r.event_id)||!r.event_id.startsWith("$"))return false;
 }
 return true;
}
function safeVerification(kind:string,value:unknown,ownDevice:string):boolean{
 if(!obj(value)||!token(value.transaction_id)||!b64(value.transaction_id,128))return false;
 const allowed:Record<string,string[]>={
  request:["from_device","methods","timestamp"],ready:["from_device","methods"],
  start:["from_device","method","key_agreement_protocols","hashes","message_authentication_codes","short_authentication_string"],
  accept:["method","key_agreement_protocol","hash","message_authentication_code","short_authentication_string","commitment"],
  key:["key"],mac:["keys","mac"],done:[],cancel:["code","reason"]
 };
 if(!Object.hasOwn(allowed,kind)||Object.keys(value).some(k=>k!=="transaction_id"&&!allowed[kind].includes(k)))return false;
 if(value.from_device!==undefined&&value.from_device!==ownDevice)return false;
 if(value.timestamp!==undefined&&(!Number.isSafeInteger(value.timestamp)||Number(value.timestamp)<0))return false;
 if(value.method!==undefined&&value.method!=="m.sas.v1")return false;
 const enums:Record<string,string[]>={
  methods:["m.sas.v1"],key_agreement_protocols:["curve25519-hkdf-sha256","curve25519"],hashes:["sha256"],
  // MSC3783 pre-stable wire alias is still advertised by pinned Matrix Rust WASM.
  message_authentication_codes:["hkdf-hmac-sha256.v2","org.matrix.msc3783.hkdf-hmac-sha256","hkdf-hmac-sha256","hmac-sha256"],short_authentication_string:["decimal","emoji"]
 };
 for(const [field,list] of Object.entries(enums)){
  if(value[field]!==undefined&&(!Array.isArray(value[field])||!value[field].length||value[field].length>5||!(value[field] as unknown[]).every(x=>typeof x==="string"&&list.includes(x))))return false;
 }
 for(const field of ["key_agreement_protocol","hash","message_authentication_code"]){
  const list=enums[field==="hash"?"hashes":field+"s"];if(value[field]!==undefined&&(!list||!list.includes(String(value[field]))))return false;
 }
 for(const field of ["commitment","key","keys"])if(value[field]!==undefined&&!b64(value[field],512))return false;
 if(value.mac!==undefined&&(!obj(value.mac)||Object.keys(value.mac).length>20||Object.entries(value.mac).some(([k,v])=>!/^ed25519:[A-Za-z0-9+/_=-]{1,128}$/.test(k)||!b64(v,512))))return false;
 if(value.code!==undefined&&(!token(value.code)||!/^m\.[a-z_]+$/.test(value.code)))return false;
 // A verification cancellation reason is UI-supplied by the SDK and can
 // be free-form. Refuse arbitrary text in this gateway lane.
 if(value.reason!==undefined&&(typeof value.reason!=="string"||value.reason.length>64||!["Cancelled by user","User canceled","Canceled by user","Cancelled","Timeout","Timed out","User cancelled"].includes(value.reason)))return false;
 return true;
}
export async function authorizeMatrixRequest(method:string,path:string[],body:unknown,p:MatrixGatewayPolicy):Promise<MatrixDecision>{
 if(path.some(s=>!token(s)||s==="."||s===".."||s.includes("/")||s.includes("\\")))return no;
 if(method==="GET"&&path.join("/") === "_matrix/client/versions")return ok;
 if(method==="GET"&&path.join("/")==="_matrix/client/v1/rtc/transports")return ok;
 if(path[0]!=="_matrix"||path[1]!=="client"||!["v3","r0"].includes(path[2]))return no;
 const rest=path.slice(3);
 if(method==="GET"&&rest.length===1&&rest[0]==="sync")return {allowed:true,sync:true};
 if(method==="GET"&&["account/whoami","capabilities","pushrules","room_keys/version"].includes(rest.join("/")))return ok;
 if(method==="POST"&&rest.length===3&&rest[0]==="user"&&rest[1]===p.ownMatrixId&&rest[2]==="filter"&&obj(body))return ok;
 if(method==="GET"&&rest.length===4&&rest[0]==="user"&&rest[1]===p.ownMatrixId&&rest[2]==="filter"&&/^\d{1,20}$/.test(rest[3]))return ok;
 if(method==="POST"&&rest.join("/")==="keys/signatures/upload"&&obj(body)&&await permittedKeys(body,p))return ok;
 if(method==="POST"&&rest.length===2&&rest[0]==="keys"&&obj(body)){
  if(rest[1]==="query")return Object.keys(body).every(k=>["device_keys","timeout","token"].includes(k))&&await permittedKeys(body.device_keys,p)?ok:no;
  if(rest[1]==="claim"){
   if(!Object.keys(body).every(k=>["one_time_keys","timeout"].includes(k))||!obj(body.one_time_keys)||!await permittedKeys(body.one_time_keys,p))return no;
   for(const [user,devices] of Object.entries(body.one_time_keys)){
    if(!obj(devices)||Object.keys(devices).length>20)return no;
    for(const [device,algorithm] of Object.entries(devices))if(algorithm!=="signed_curve25519"||!p.mayUseDevice||!await p.mayUseDevice(user,device))return no;
   }
   return ok;
  }
  if(rest[1]==="upload") {
   if(body.device_keys!==undefined&&(!obj(body.device_keys)||body.device_keys.user_id!==p.ownMatrixId||body.device_keys.device_id!==p.ownDeviceId))return no;
   return Object.keys(body).every(k=>["device_keys","one_time_keys","fallback_keys"].includes(k))?ok:no;
  }
 }
 if(method==="PUT"&&rest.length===3&&rest[0]==="sendToDevice"&&rest[1].startsWith("m.key.verification.")&&obj(body)){
  if(Object.keys(body).length!==1||!obj(body.messages)||Object.keys(body.messages).length!==1||!await permittedKeys(body.messages,p))return no;
  for(const [user,devices] of Object.entries(body.messages)){
   if(!obj(devices)||Object.keys(devices).length!==1)return no;
   for(const [device,v] of Object.entries(devices))if(device==="*"||!p.mayUseDevice||!await p.mayUseDevice(user,device)||!safeVerification(rest[1].slice("m.key.verification.".length),v,p.ownDeviceId))return no;
  }
  return ok;
 }
 if(method==="PUT"&&rest.length===3&&rest[0]==="sendToDevice"&&rest[1]==="m.room.encrypted"&&obj(body)){
  if(Object.keys(body).length!==1||!obj(body.messages)||!await permittedKeys(body.messages,p))return no;
  // Only opaque Olm-encrypted to-device content (no plaintext keys).
  for(const [user,devices] of Object.entries(body.messages)){
   if(!obj(devices)||Object.keys(devices).length>20||Object.hasOwn(devices,"*"))return no;
   for(const [device,d] of Object.entries(devices)){
    if(!p.mayUseDevice||!await p.mayUseDevice(user,device)||!obj(d)||d.algorithm!=="m.olm.v1.curve25519-aes-sha2"||!obj(d.ciphertext)||!b64(d.sender_key,128)||Object.keys(d).some(k=>!["algorithm","ciphertext","sender_key","org.matrix.msgid"].includes(k)))return no;
    // The pinned Matrix Rust SDK adds this bounded diagnostic identifier to Olm events.
    // Synapse recognizes it as TO_DEVICE_MSGID; it is not a plaintext chat field.
    if(d["org.matrix.msgid"]!==undefined&&(typeof d["org.matrix.msgid"]!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(d["org.matrix.msgid"])))return no;
    if(Object.keys(d.ciphertext).length!==1)return no;
    for(const [key,c] of Object.entries(d.ciphertext))if(!b64(key,128)||!obj(c)||!b64(c.body)||![0,1].includes(Number(c.type))||Object.keys(c).some(k=>!["body","type"].includes(k)))return no;
   }
  }
  return ok;
 }
 if(rest[0]!=="rooms"||rest.length<3)return no;
 const room=await p.room(rest[1]);if(!room||room.blocked)return no;
 const r=rest.slice(2);
 if(method==="GET"&&r.length===1&&["messages","joined_members","members"].includes(r[0]))return {allowed:true,roomId:room.roomId};
 if(method==="GET"&&r.length===2&&r[0]==="event"&&r[1].startsWith("$"))return {allowed:true,roomId:room.roomId};
 if(method==="GET"&&r.length>=2&&r.length<=3&&r[0]==="state"&&["m.room.encryption","m.room.member","m.room.power_levels","m.room.join_rules"].includes(r[1]))return {allowed:true,roomId:room.roomId};
 if(method==="PUT"&&r.length===3&&r[0]==="send"&&r[1]==="m.room.encrypted"&&isEncryptedContent(body))return {allowed:true,roomId:room.roomId};
 if(method==="PUT"&&r.length===3&&r[0]==="redact"&&obj(body)&&Object.keys(body).length===0&&r[1].startsWith("$")&&await p.mayRedactOwnEvent(room.roomId,r[1]))return {allowed:true,roomId:room.roomId};
 return no;
}
export function validateMatrixRoomSnapshot(expectedIds:string[],members:unknown,encryption:unknown,join:unknown,creation:unknown,history:unknown):boolean {
 if(expectedIds.length!==2||new Set(expectedIds).size!==2||!obj(members)||!Array.isArray(members.chunk)||members.chunk.length!==2||!obj(encryption)||encryption.algorithm!=="m.megolm.v1.aes-sha2"||!obj(join)||join.join_rule!=="invite"||!obj(creation)||creation["m.federate"]!==false||!obj(history)||history.history_visibility!=="joined")return false;
 const remaining=new Set(expectedIds);
 for(const e of members.chunk)if(!obj(e)||!token(e.state_key)||!remaining.delete(e.state_key)||!obj(e.content)||e.content.membership!=="join")return false;
 return remaining.size===0;
}
const stateTypes=new Set(["m.room.member","m.room.create","m.room.encryption","m.room.join_rules","m.room.history_visibility","m.room.power_levels","m.room.guest_access"]);
// Metadata-only historical reporting; no ciphertext or plaintext is returned.
export function isReportableMatrixEvent(event:unknown,peerMatrixId:string,roomId:string,cutoff:number):event is Json{
 return obj(event)&&token(event.event_id)&&event.event_id.startsWith("$")&&event.type==="m.room.encrypted"&&event.sender===peerMatrixId&&typeof event.origin_server_ts==="number"&&Number.isFinite(event.origin_server_ts)&&event.origin_server_ts<=cutoff&&(!event.room_id||event.room_id===roomId);
}
export function validRoomEvent(e:unknown,ids:string[]):boolean{
 if(!obj(e)||!token(e.sender)||!ids.includes(e.sender))return false;
 if(e.type==="m.room.encrypted")return isEncryptedContent(e.content);
 if(e.type==="m.room.redaction")return true;
 if(!stateTypes.has(String(e.type)))return false;
 return e.type!=="m.room.member"||(token(e.state_key)&&ids.includes(e.state_key));
}
function filterEventLists(v:unknown,ids:string[]):unknown{
 if(!obj(v))return {};
 const out:Json={};
 for(const k of ["timeline","state"]){
  const part=v[k];
  if(obj(part)&&Array.isArray(part.events))out[k]={...part,events:part.events.filter(e=>validRoomEvent(e,ids))};
 }
 // Ephemeral/account_data/presence are not needed for encrypted messages.
 return out;
}
/** Never forward unauthorized rooms, invites, left history, presence or
 * unchecked to-device/device list updates. A lost authorization is an
 * omission, not permission based on an earlier cached policy decision. */
export async function filterMatrixSync(input:unknown,p:MatrixGatewayPolicy):Promise<Json>{
 if(!obj(input)||!token(input.next_batch))throw Error("Unexpected Matrix sync response");
 const out:Json={next_batch:input.next_batch};
 const rooms:Json={join:{}};
 if(obj(input.rooms)&&obj(input.rooms.join)){
  const joined:Json={};
  for(const [id,value] of Object.entries(input.rooms.join)){const room=await p.room(id);if(room&&!room.blocked&&room.matrixMemberIds?.length===2)joined[id]=filterEventLists(value,room.matrixMemberIds);}
  rooms.join=joined;
 }
 out.rooms=rooms;
 if(obj(input.to_device)&&Array.isArray(input.to_device.events)){
  const safe:unknown[]=[];
  for(const e of input.to_device.events)if(obj(e)&&token(e.sender)&&await p.mayExchangeKeys(e.sender)){
   if(e.type==="m.room.encrypted")safe.push(e);
   else if(typeof e.type==="string"&&e.type.startsWith("m.key.verification.")&&obj(e.content)){
    if(e.content.from_device!==undefined&&(!token(e.content.from_device)||!p.mayUseDevice||!await p.mayUseDevice(e.sender,e.content.from_device)))continue;
    if(safeVerification(e.type.slice("m.key.verification.".length),e.content,typeof e.content.from_device==="string"?e.content.from_device:""))safe.push(e);
   }
  }
  out.to_device={events:safe};
 }
 if(obj(input.device_lists)){
  const safe:Json={};
  for(const field of ["changed","left"])if(Array.isArray(input.device_lists[field])){
   const users:string[]=[];for(const u of input.device_lists[field])if(token(u)&&await p.mayExchangeKeys(u))users.push(u);safe[field]=users;
  }
  out.device_lists=safe;
 }
 if(obj(input.device_one_time_keys_count))out.device_one_time_keys_count=input.device_one_time_keys_count;
 if(Array.isArray(input.device_unused_fallback_key_types))out.device_unused_fallback_key_types=input.device_unused_fallback_key_types;
 return out;
}

/** Before a trusted-device ceremony exists, enrollment may bootstrap public
 * crypto keys but must never deliver room history or any to-device payload.
 * An Olm envelope from this same account can carry a private room key; sender
 * identity alone is not authorization for a pending device to receive it. */
export function filterMatrixEnrollmentSync(input: unknown, ownMatrixId: string): Json {
 if(!obj(input)||!token(input.next_batch))throw Error("Unexpected Matrix enrollment sync response");
 const out:Json={next_batch:input.next_batch,rooms:{join:{}},to_device:{events:[]}};
 if(obj(input.device_lists)){
  const lists:Json={};
  for(const field of ["changed","left"])if(Array.isArray(input.device_lists[field])){
   lists[field]=input.device_lists[field].filter(u=>u===ownMatrixId);
  }
  out.device_lists=lists;
 }
 if(obj(input.device_one_time_keys_count))out.device_one_time_keys_count=input.device_one_time_keys_count;
 if(Array.isArray(input.device_unused_fallback_key_types))out.device_unused_fallback_key_types=input.device_unused_fallback_key_types;
 return out;
}
