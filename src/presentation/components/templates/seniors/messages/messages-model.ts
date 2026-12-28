export type MessagesRole = "student" | "teacher" | "parent";
export type Contact = { id: string; name: string; role: MessagesRole };
export type MessageEvent = {
  roomId: string; eventId: string; sender: string; sentAt: number;
  text?: string; resourceId?: string; kind: "message" | "edit" | "delete";
  targetEventId?: string; replyToEventId?: string;
};
export type Message = MessageEvent & { edited?: boolean; deleted?: boolean; changedAt?: number };
export type Conversation = { roomId: string; peerId: string; blocked: boolean; matrixMemberIds?: string[]; verificationRequired?: boolean; historyOnly?:boolean };
export type SecureStatus = "ready"|"connecting"|"unavailable"|"enrollment_required";
export type VerificationEvent = {kind:"verification-request"|"verification-sas"|"verification-complete"|"error"; requestId?:string; roomId?:string; userId?:string; deviceId?:string; sas?:{decimal?:number[];emoji?:[string,string][]}};
export type EnrollmentProof = {userId:string;deviceId:string;ed25519Key:string;curve25519Key:string;masterKey:string};
export interface MessagesTransport {
  userId: string;
  open(peerId: string): Promise<Conversation>;
  subscribe(listener: (event: MessageEvent) => void): () => void;
  subscribeStatus(listener: (status: SecureStatus) => void): () => void;
  enroll?(): Promise<EnrollmentProof|null>;
  subscribeVerification?(listener:(event:VerificationEvent)=>void):()=>void;
  verifyPeer?(roomId:string):Promise<void>;
  acceptVerification?(requestId:string,roomId:string):Promise<void>;
  confirmVerification?(requestId:string,matched:boolean):Promise<void>;
  checkSession(): Promise<boolean>;
  send(roomId: string, text: string, resourceId?: string, replyToEventId?: string): Promise<void>;
  edit(roomId: string, eventId: string, text: string): Promise<void>;
  remove(roomId: string, eventId: string): Promise<void>;
  reportHistory?(roomId:string,from?:string):Promise<{events:{eventId:string;timestamp:number;senderPeerId:string}[];next?:string}>;
  report(roomId: string, eventId: string, reason: string): Promise<void>;
  block(peerId: string, blocked: boolean): Promise<void>;
  share(roomId: string, peerId: string, topicId: string): Promise<void>;
  resolveResource(roomId: string, topicId: string): Promise<string|null>;
  close(): void;
}
// Only render authenticated, decrypted events from the transport. Never accept a
// mutation from a different sender or room, even after protocol validation.
export function applyMessages(events: readonly MessageEvent[]): Message[] {
  const ordered = [...events].sort((a,b) => a.sentAt - b.sentAt || a.eventId.localeCompare(b.eventId));
  const result = new Map<string, Message>();
  const seen = new Set<string>();
  for (const e of ordered.filter(e => e.kind === "message")) {
    if (seen.has(e.eventId)) continue;
    seen.add(e.eventId);
    result.set(e.eventId, {...e});
  }
  for (const e of ordered.filter(e => e.kind !== "message")) {
    if (seen.has(e.eventId)) continue;
    seen.add(e.eventId);
    const old = e.targetEventId && result.get(e.targetEventId);
    if (!old || old.roomId !== e.roomId || old.sender !== e.sender || old.deleted || e.sentAt < old.sentAt) continue;
    if (e.kind === "delete") {
      result.set(old.eventId, {...old, text: undefined, resourceId: undefined, replyToEventId: undefined, deleted:true, changedAt:e.sentAt});
    } else if (e.kind === "edit" && typeof e.text === "string" && e.text.trim()) {
      result.set(old.eventId, {...old,text:e.text,edited:true,changedAt:e.sentAt});
    }
  }
  return [...result.values()];
}
