"use client";
import type { Conversation, MessageEvent, MessagesRole, MessagesTransport, SecureStatus, VerificationEvent, EnrollmentProof } from "./messages-model";
import { getLocalMessagingDevice } from "./local-device";
type Session = {pending?:boolean;approved?:boolean;baseUrl:string;userId:string;deviceId:string;accessToken:string;cryptoDatabasePrefix:string};
async function requestJson<T>(deviceProof:string,url:string,body?:unknown):Promise<T>{
  const result=await fetch(url,{method:body===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"X-Seniors-Device-Proof":deviceProof,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!result.ok)throw Error("Messaging operation unavailable");
  return result.json() as Promise<T>;
}
export async function connectMessaging(tenant:string,role:MessagesRole,actorId:string):Promise<MessagesTransport>{
  const local=await getLocalMessagingDevice(tenant,role,actorId);
  const prefix=`/api/tenants/${encodeURIComponent(tenant)}/seniors/messages`;
  const endpoint=(path:string)=>`${prefix}/${path}?role=${role}`;
  const {deviceId,deviceProof}=local;
  if(!/^[a-f0-9]{64}$/.test(deviceProof))throw Error("Secure device binding unavailable");
  const json=<T>(url:string,body?:unknown)=>requestJson<T>(deviceProof,url,body);
  let raw=local.storageKey;
  let closed=false;
  const rooms=new Map<string,Conversation>();
  const verified=async(op:string,fields:Record<string,unknown>)=>{
    if(closed)return false;
    try{return (await json<{verified:boolean}>(endpoint("session"),{op,...fields,deviceId})).verified===true;}
    catch{return false;}
  };
  const authorize=async(roomId:string)=>{
    const room=rooms.get(roomId);if(!room||closed)return false;
    try {
      const response=await json<{room:Conversation|null}>(endpoint("policy")+`&op=room&peerId=${encodeURIComponent(room.peerId)}`);
      return response.room?.roomId===roomId&&response.room.peerId===room.peerId&&!response.room.blocked;
    } catch{return false;}
  };
  const authorizeResource=async({roomId,resourceId}:{roomId:string;resourceId:string})=>{
    const room=rooms.get(roomId);if(!room||!await authorize(roomId))return false;
    try{return(await json<{allowed:boolean}>(endpoint("policy"),{op:"share",peerId:room.peerId,topicId:resourceId})).allowed===true;}
    catch{return false;}
  };
  try{
    const requestEnrollment=()=>json<Session>(endpoint("session"),{deviceId,op:"request-enrollment"});
    let session:Session;
    try{session=await json<Session>(endpoint("session"),{deviceId,op:"open"});}
    catch{const pending=await requestEnrollment();if(!pending.pending)throw Error("Secure device enrollment unavailable");session={...pending,cryptoDatabasePrefix:"seniors-matrix:"+pending.userId+":"+deviceId};}
    const pendingEnrollment=session.pending===true;
    let proof:EnrollmentProof|null=null;
    const pendingValid=async()=>{try{const d=await requestEnrollment();return d.userId===session.userId&&d.deviceId===deviceId&&(d.pending===true||d.approved===true);}catch{return false;}};
    if(session.deviceId!==deviceId||!session.userId.startsWith("@")||session.accessToken!=="seniors-gateway-only")throw Error("Device session unavailable");
    const sdk=await import("./matrix-client.mjs");
    const client=await sdk.createSeniorsMatrixClient({
      ...session,deviceProof,
      verifySession:(fields:Record<string,unknown>)=>pendingEnrollment?pendingValid():verified("verify-session",fields),
      authorizeEnrollmentBootstrap:async()=>pendingEnrollment&&await pendingValid(),
      authorizeSigningUpload:async(makeRequest:(auth:null)=>Promise<unknown>)=>{if(!pendingEnrollment||!await pendingValid())throw Error("Enrollment unavailable");return makeRequest(null);},
      submitEnrollmentPublicKeys:async(fields:EnrollmentProof)=>{if(fields.userId!==session.userId||fields.deviceId!==deviceId)throw Error("Invalid enrollment");proof=fields;},
      getApprovedDeviceRoster:(fields:Record<string,unknown>)=>json(endpoint("session"),{op:"room-device-roster",...fields,deviceId}),
      getApprovedPeerIdentity:(fields:Record<string,unknown>)=>json(endpoint("session"),{op:"peer-identity",...fields,deviceId}),
      verifyDeviceEnrollment:(fields:Record<string,unknown>)=>verified("verify-enrollment",fields),
      isApprovedSender:(fields:Record<string,unknown>)=>verified("verify-sender",fields),
      authorizeRoom:authorize,
      authorizeResource,
      getCryptoStorageKey:async()=>new Uint8Array(raw),
    });
    // The SDK has taken its copy; retain no extra raw wrapping secret.
    raw.fill(0);
    let status="connecting";
    const statusListeners=new Set<(value:SecureStatus)=>void>();
    const verificationListeners=new Set<(event:VerificationEvent)=>void>();
    const mapped=():SecureStatus=>status==="ready"&&!pendingEnrollment?"ready":status==="enrollment_required"||pendingEnrollment&&status==="ready"?"enrollment_required":status==="connecting"?"connecting":"unavailable";
    const announce=()=>{for(const fn of statusListeners)fn(mapped());};
    let resolveReady:(()=>void)|undefined,rejectReady:((reason:Error)=>void)|undefined;
    const ready=new Promise<void>((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
    const observer=client.subscribe((e:{kind:string;status?:string})=>{
      if(e.kind==="status"){status=e.status??"error";announce();if(status==="ready"||status==="enrollment_required")resolveReady?.();else if(status==="error")rejectReady?.(new Error("Secure connection unavailable"));}
      else if(["verification-request","verification-sas","verification-complete","error"].includes(e.kind))for(const fn of verificationListeners)fn(e as VerificationEvent);
    });
    const timer=setTimeout(()=>rejectReady?.(new Error("Secure connection unavailable")),60_000);
    try{await ready;}catch(e){observer();client.close();throw e;}finally{clearTimeout(timer);}
    const assertReady=()=>{if(closed||status!=="ready")throw Error("Secure session unavailable");};
    return {
      userId:session.userId,
      async open(peerId){
        assertReady();
        let room:Conversation;
        try{({room}=await json<{room:Conversation}>(endpoint("rooms"),{peerId,deviceId}));}
        catch{
          const existing=await json<{room:Conversation|null}>(endpoint("policy")+`&op=room&peerId=${encodeURIComponent(peerId)}`);
          if(!existing.room||existing.room.peerId!==peerId||!existing.room.roomId)throw Error("Conversation unavailable");
          room={...existing.room,historyOnly:true};rooms.set(room.roomId,room);return room;
        }
        if(!room||room.peerId!==peerId||!room.roomId)throw Error("Conversation unavailable");
        rooms.set(room.roomId,room);
        if(!room.blocked){
          try{await client.open(room.roomId);}
          catch(e){
            if(!await authorize(room.roomId))throw Error("Conversation unavailable");
            if(e&&typeof e==="object"&&"code" in e&&e.code==="PEER_VERIFICATION_REQUIRED")return {...room,verificationRequired:true};
            throw e;
          }
        }
        return room;
      },
      subscribe(listener){
        return client.subscribe((e:Record<string,unknown>)=>{
          if(closed||!["message","edit","delete"].includes(String(e.kind))||!rooms.has(String(e.roomId)))return;
          listener({kind:e.kind as MessageEvent["kind"],roomId:String(e.roomId),eventId:String(e.eventId),sender:String(e.sender),sentAt:Number(e.sentAt),text:typeof e.text==="string"?e.text:undefined,resourceId:typeof e.resourceId==="string"?e.resourceId:undefined,targetEventId:typeof e.targetEventId==="string"?e.targetEventId:undefined,replyToEventId:typeof e.replyTo==="string"?e.replyTo:undefined});
        });
      },
      subscribeStatus(listener){statusListeners.add(listener);listener(mapped());return()=>statusListeners.delete(listener);},
      async checkSession(){
        const valid=pendingEnrollment?await pendingValid():await verified("verify-session",{userId:session.userId});
        if(!valid){status="error";announce();}
        return valid;
      },
      async enroll(){if(closed||!pendingEnrollment)throw Error("Enrollment unavailable");await client.beginEnrollment();return proof;},
      subscribeVerification(listener){verificationListeners.add(listener);return()=>verificationListeners.delete(listener);},
      async verifyPeer(roomId){assertReady();const room=rooms.get(roomId);const userId=room?.matrixMemberIds?.find(id=>id!==session.userId);if(!userId||!await authorize(roomId))throw Error("Peer unavailable");
        const identity=await json<{devices:{deviceId:string}[]}>(endpoint("session"),{op:"peer-identity",deviceId,roomId,userId});
        if(!identity.devices[0])throw Error("Peer device unavailable");const result=await client.beginPeerVerification(roomId,userId,identity.devices[0].deviceId);
        if(result.status==="already-verified"){await client.open(roomId);for(const fn of verificationListeners)fn({kind:"verification-complete",roomId,userId});}},
      async acceptVerification(requestId,roomId){assertReady();await client.acceptPeerVerification(requestId,roomId);},
      async confirmVerification(requestId,matched){assertReady();await client.confirmPeerVerification(requestId,matched);},
      async send(roomId,text,resourceId,replyToEventId){assertReady();await client.send(roomId,text,{resourceId,replyTo:replyToEventId});},
      async edit(roomId,eventId,text){assertReady();await client.edit(roomId,eventId,text);},
      async remove(roomId,eventId){assertReady();await client.remove(roomId,eventId);},
      async block(peerId,blocked){
        assertReady();await json(endpoint("policy"),{op:"block",peerId,block:blocked});
        for(const [id,room] of rooms)if(room.peerId===peerId)rooms.set(id,{...room,blocked});
      },
      async reportHistory(roomId,from){
        assertReady();if(!rooms.has(roomId))throw Error("Room unavailable");
        return json(endpoint("report"),{op:"list",deviceId,roomId,...(from?{from}:{})});
      },
      async report(roomId,eventId,reason){
        assertReady();await json(endpoint("report"),{deviceId,roomId,eventId,reason});
      },
      async share(roomId,peerId,topicId){
        assertReady();if(rooms.get(roomId)?.peerId!==peerId||!await authorizeResource({roomId,resourceId:topicId}))throw Error("Material unavailable");
        await client.send(roomId,"Learning material",{resourceId:topicId});
      },
      async resolveResource(roomId,topicId){
        assertReady();const room=rooms.get(roomId);
        if(!room||!await authorize(roomId))throw Error("Material unavailable");
        const response=await json<{allowed:boolean;href?:string}>(endpoint("policy"),{op:"share",peerId:room.peerId,topicId});
        if(!response.allowed||!response.href)return null;
        const href=new URL(response.href,window.location.origin);
        if(href.origin!==window.location.origin||!href.pathname.startsWith("/"+encodeURIComponent(tenant)+"/"+role+"/")||href.search||href.hash)return null;
        return href.pathname;
      },
      close(){closed=true;raw.fill(0);rooms.clear();statusListeners.clear();verificationListeners.clear();observer();client.close();},
    };
  }catch(e){raw.fill(0);closed=true;throw e;}
}
