import { NextResponse, type NextRequest } from "next/server";
import { isApiError, requireStudentApi, requireParentApi, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { getRoomForPeer, listContacts, mayContact, mayShareTopic, authorizedTopicHref, messagesPolicyEnabled, recentAuthorizedRooms, setOwnBlock, type MessageActor } from "@/infrastructure/seniors/seniors-messages-policy";

export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ slug: string }> };
const json = (data: unknown, status=200) => NextResponse.json(data,{ status, headers: {"Cache-Control":"private, no-store"} });
const id = (v: unknown): v is string => typeof v==="string" && v.length>0 && v.length<=160 && !/[\x00-\x1f\x7f]/.test(v);
async function actor(request: NextRequest, slug: string): Promise<MessageActor | NextResponse> {
  if (!messagesPolicyEnabled()) return json({error:"Messaging is not available"},503);
  const role=request.nextUrl.searchParams.get("role");
  if(role!=="teacher" && role!=="student" && role!=="parent") return json({error:"Messaging is not available"},403);
  const auth=await (role==="student"?requireStudentApi:role==="teacher"?requireTeacherApi:requireParentApi)(request,slug);
  if(isApiError(auth)) { auth.headers.set("Cache-Control","private, no-store"); return auth; }
  const limit=await enforceDistributedRateLimit([{key:"seniors-msg-policy:"+auth.tenantId+":"+auth.session.userId,maxRequests:120,windowMs:60_000}]);
  if(limit) { limit.headers.set("Cache-Control","private, no-store"); return limit; }
  return {tenantId:auth.tenantId,userId:auth.session.userId,role};
}
export async function GET(request: NextRequest,{params}:RouteContext) {
  try {
    const a=await actor(request,(await params).slug); if(a instanceof NextResponse)return a;
    const operation=request.nextUrl.searchParams.get("op");
    if(operation==="contacts"){
      const q=(request.nextUrl.searchParams.get("q")||"").trim();
      if(q.length>100)return json({error:"Invalid search"},400);
      return json({contacts:await listContacts(a,q)});
    }
    if(operation==="recent"){
      const after=request.nextUrl.searchParams.get("after")||"";
      if(after.length>255)return json({error:"Invalid page"},400);
      const rooms=await recentAuthorizedRooms(a,after);
      return json({rooms,next:rooms.length===30?rooms[29].roomId:null});
    }
    if(operation==="room"){
      const peerId=request.nextUrl.searchParams.get("peerId");
      if(!id(peerId))return json({error:"Invalid peer"},400);
      if(!await mayContact(a,peerId))return json({error:"Contact unavailable"},404);
      return json({room:await getRoomForPeer(a,peerId)});
    }
    return json({error:"Invalid operation"},400);
  } catch {return json({error:"Messaging service unavailable"},503);}
}
export async function POST(request: NextRequest,{params}:RouteContext) {
  try {
    const a=await actor(request,(await params).slug); if(a instanceof NextResponse)return a;
    if(!request.headers.get("origin") || request.headers.get("origin")!==request.nextUrl.origin)return json({error:"Invalid origin"},403);
    // Cap bytes even for chunked, untrusted request bodies; no plaintext payload accepted.
    if(!request.body)return json({error:"Invalid request"},400);
    const reader=request.body.getReader(); const parts:Uint8Array[]=[]; let length=0;
    while(true){ const {done,value}=await reader.read(); if(done)break; length+=value.byteLength;
      if(length>2048){await reader.cancel();return json({error:"Request too large"},413);} parts.push(value);
    }
    let body:Record<string,unknown>;
    try { body=JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return json({error:"Invalid request"},400); }
    if(!body || typeof body!=="object" || Array.isArray(body) || !id(body.peerId))return json({error:"Invalid request"},400);
    if(body.op==="share" && id(body.topicId) && Object.keys(body).every(k=>["op","peerId","topicId"].includes(k))){
      if(!await mayShareTopic(a,body.peerId,body.topicId))return json({error:"Material unavailable"},404);
      const href=await authorizedTopicHref(a,body.topicId,(await params).slug);
      return json({allowed:true,...(href?{href}:{})});
    }
    if(body.op==="block" && typeof body.block==="boolean" && Object.keys(body).every(k=>["op","peerId","block"].includes(k))){
      return await setOwnBlock(a,body.peerId,body.block)?json({ok:true}):json({error:"Contact unavailable"},404);
    }
    return json({error:"Invalid operation"},400);
  } catch {return json({error:"Messaging service unavailable"},503);}
}
