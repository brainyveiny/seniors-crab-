"use client";
import {useCallback} from "react";
import {SeniorsMessages} from "./SeniorsMessages";
import type {MessagesRole} from "./messages-model";
import {connectMessaging} from "./messages-transport";

export function SeniorsMessagesClient({tenant,role,actorId}:{tenant:string;role:MessagesRole;actorId:string}){
  const connect=useCallback((t:string,r:MessagesRole)=>connectMessaging(t,r,actorId),[actorId]);
  return <SeniorsMessages key={`${tenant}:${role}:${actorId}`} tenant={tenant} role={role} connect={connect}/>;
}
