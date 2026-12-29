// Synthetic browser QA ONLY. This file is not imported by a portal or deployment.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {SeniorsMessages} from '../../src/presentation/components/templates/seniors/messages/SeniorsMessages';
import {getLocalMessagingDevice} from '../../src/presentation/components/templates/seniors/messages/local-device';
import type {MessagesTransport,MessageEvent,SecureStatus,VerificationEvent} from '../../src/presentation/components/templates/seniors/messages/messages-model';
const enrollmentMode=new URLSearchParams(window.location.search).has("enroll");
const verificationMode=new URLSearchParams(window.location.search).has("verify");
let peerVerified=false,verificationListener:(event:VerificationEvent)=>void=()=>{};
let statusListener:(status:SecureStatus)=>void=()=>{};
let releaseBlock:(()=>void)|null=null;
let sequence=0, listener:(event:MessageEvent)=>void=()=>{};
const connect=async():Promise<MessagesTransport>=>({
 userId:"student-a",
 async open(peerId){return {roomId:"room-"+peerId,peerId,blocked:false,verificationRequired:verificationMode&&!peerVerified};},
 subscribeVerification(fn){verificationListener=fn;return()=>{verificationListener=()=>{};};},
 async verifyPeer(roomId){peerVerified=true;verificationListener({kind:"verification-complete",roomId,userId:"student-b"});},
 subscribe(fn){listener=fn;return()=>{listener=()=>{}};},
 subscribeStatus(fn){statusListener=fn;fn(enrollmentMode?"enrollment_required":"ready");return()=>{statusListener=()=>{};};},async checkSession(){return true;},
 async send(roomId,text,resourceId,replyToEventId){listener({kind:"message",sentAt:Date.now(),roomId,sender:"student-a",eventId:"msg-"+(++sequence),text,resourceId,replyToEventId});},
 async edit(roomId,targetEventId,text){listener({kind:"edit",sentAt:Date.now(),roomId,sender:"student-a",eventId:"edit-"+(++sequence),text,targetEventId});},
 async remove(roomId,targetEventId){listener({kind:"delete",sentAt:Date.now(),roomId,sender:"student-a",eventId:"delete-"+(++sequence),targetEventId});},
 async enroll(){return {userId:"@synthetic:example.test",deviceId:"fake-device",ed25519Key:"public-ed25519-fixture",curve25519Key:"public-curve25519-fixture",masterKey:"public-master-fixture"};},
 async reportHistory(){return {events:[{eventId:"$synthetic-historical-event",timestamp:1700000000000,senderPeerId:"student-b"}]};},
 async report(){},async block(){if(new URLSearchParams(location.search).has("hold-block"))await new Promise<void>(r=>{releaseBlock=r;});},async resolveResource(){return null;},async share(roomId,_peerId,resourceId){listener({kind:"message",sentAt:Date.now(),roomId,sender:"student-a",eventId:"share-"+(++sequence),text:"Learning material",resourceId});}, close(){listener=()=>{};},
});
Object.assign(window,{qaDevice:getLocalMessagingDevice,qaReleaseBlock:()=>{const r=releaseBlock;releaseBlock=null;r?.();},qaBlockPending:()=>!!releaseBlock,qaStatus:(status:SecureStatus)=>statusListener(status),qaIncoming:(roomId:string,text:string)=>listener({kind:"message",sentAt:Date.now(),roomId,sender:"student-b",eventId:"incoming-"+(++sequence),text})});
createRoot(document.getElementById("root")!).render(<SeniorsMessages tenant="fixture-school" role="student" connect={connect}/>);
