"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Contact, Conversation, Message, MessageEvent, MessagesRole, MessagesTransport, SecureStatus, EnrollmentProof, VerificationEvent } from "./messages-model";
import { applyMessages } from "./messages-model";
import styles from "./messages.module.css";

const MAX_TEXT = 2000;
const date = (time: number) => new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"}).format(time);
const genericError = "Unable to finish that action. Please try again.";
const roleLabel = {student:"Student",teacher:"Teacher",parent:"Parent"} as const;
type Connect = (tenant: string, role: MessagesRole) => Promise<MessagesTransport>;

export function SeniorsMessages({tenant, role, connect}: {tenant:string; role:MessagesRole; connect:Connect}) {
  const [transport,setTransport] = useState<MessagesTransport|null>(null);
  const [starting,setStarting] = useState(true);
  const [secureStatus,setSecureStatus] = useState<SecureStatus>("connecting");
  const [proof,setProof]=useState<EnrollmentProof|null>(null);
  const [verification,setVerification]=useState<VerificationEvent|null>(null);
  const [retry,setRetry] = useState(0);
  const [query,setQuery] = useState("");
  const [contacts,setContacts] = useState<Contact[]>([]);
  const [recent,setRecent] = useState<Contact[]>([]);
  const [searchState,setSearchState] = useState<"idle"|"loading"|"ready"|"error">("idle");
  const [peer,setPeer] = useState<Contact|null>(null);
  const [room,setRoom] = useState<Conversation|null>(null);
  const [opening,setOpening] = useState(false);
  const [events,setEvents] = useState<MessageEvent[]>([]);
  const [draft,setDraft] = useState("");
  const [find,setFind] = useState("");
  const [reply,setReply] = useState<Message|null>(null);
  const [edit,setEdit] = useState<Message|null>(null);
  const [report,setReport] = useState<Message|null>(null);
  const [history,setHistory]=useState<{eventId:string;timestamp:number;senderPeerId:string}[]>([]);
  const [historyNext,setHistoryNext]=useState<string|undefined>();
  const [reason,setReason] = useState("");
  const [consent,setConsent] = useState(false);
  const [topicId,setTopicId] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [mobileChat,setMobileChat] = useState(false);
  const openSequence = useRef(0);
  const pending = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastRoom = useRef<string|null>(null);
  const activeRoom = useRef<Conversation|null>(null);
  const connectionGeneration = useRef(0);
  const base = `/api/tenants/${encodeURIComponent(tenant)}/seniors/messages/policy?role=${role}`;
  useEffect(() => {
    const generation=++connectionGeneration.current;
    let instance: MessagesTransport|null=null;
    let unsubscribe:(()=>void)|undefined,unsubscribeStatus:(()=>void)|undefined,unsubscribeVerification:(()=>void)|undefined;
    let timer:ReturnType<typeof setInterval>|undefined;let dead=false,everReady=false;
    const clearSensitive=()=>{
      if(dead||connectionGeneration.current!==generation)return;
      dead=true;connectionGeneration.current++;openSequence.current++;pending.current=false;setBusy(false);activeRoom.current=null;setTransport(null);setStarting(false);setSecureStatus("unavailable");
      setProof(null);setVerification(null);setHistory([]);setHistoryNext(undefined);setEvents([]);setRoom(null);setPeer(null);setContacts([]);setRecent([]);setDraft("");setReply(null);setEdit(null);setReport(null);setQuery("");setFind("");setReason("");setTopicId("");setConsent(false);setOpening(false);setMobileChat(false);setNotice("");
      setError("Secure connection ended. Reconnect to continue.");
      unsubscribe?.();unsubscribeStatus?.();unsubscribeVerification?.();instance?.close();
      if(timer)clearInterval(timer);
    };
    const check=()=>{if(!dead&&instance)void instance.checkSession().then(ok=>{if(!ok)clearSensitive();}).catch(clearSensitive);};
    const visibility=()=>{if(document.visibilityState==="visible")check();};
    pending.current=false;setBusy(false);activeRoom.current=null;setProof(null);setVerification(null);setHistory([]);setHistoryNext(undefined);setStarting(true);setSecureStatus("connecting");setTransport(null);setEvents([]);setContacts([]);setRecent([]);setPeer(null);setRoom(null);
    setDraft("");setReply(null);setEdit(null);setReport(null);setError("");setNotice("");setMobileChat(false);
    connect(tenant,role).then(client=>{
      instance=client;
      if(connectionGeneration.current!==generation){client.close();return;}
      unsubscribe=client.subscribe(event=>{
        if(dead||connectionGeneration.current!==generation)return;
        setEvents(prev=>prev.some(x=>x.eventId===event.eventId)?prev:[...prev,event]);
      });
      setTransport(client);setStarting(false);
      unsubscribeStatus=client.subscribeStatus(status=>{
        if(connectionGeneration.current!==generation||dead)return;
        setSecureStatus(status);
        if(status==="unavailable"||everReady&&status==="enrollment_required")clearSensitive();
        else if(status==="ready")everReady=true;
      });
      if(dead){unsubscribeStatus?.();return;}
      unsubscribeVerification=client.subscribeVerification?.(event=>{
        if(dead||connectionGeneration.current!==generation)return;
        if(event.kind==="verification-complete"){
          setVerification(null);
          const selected=activeRoom.current;
          if(!selected||selected.roomId!==event.roomId){setNotice("Identity verified.");return;}
          const sequence=openSequence.current;
          setOpening(true);setNotice("Identity verified. Opening conversation…");
          void client.open(selected.peerId).then(next=>{
            if(dead||connectionGeneration.current!==generation||sequence!==openSequence.current)return;
            if(next.roomId!==selected.roomId)throw Error("Conversation changed");
            activeRoom.current=next;setRoom(next);setOpening(false);
            setNotice(next.verificationRequired?"Identity verified. Reopen the contact if synchronization is still pending.":"Identity verified.");
          }).catch(()=>{
            if(!dead&&connectionGeneration.current===generation&&sequence===openSequence.current){setOpening(false);setError("Identity verified. Reopen the contact to finish connecting.");}
          });
        }
        else if(event.kind==="error"){setVerification(null);setError("Identity verification was not completed.");}
        else setVerification(event);
      });
      if(dead){unsubscribeVerification?.();return;}
      timer=setInterval(check,20_000);
      document.addEventListener("visibilitychange",visibility);
    }).catch(()=>{
      if(connectionGeneration.current===generation){setStarting(false);setError("Messages could not start securely. No message has been sent.");}
    });
    return ()=>{connectionGeneration.current++;openSequence.current++;dead=true;unsubscribe?.();unsubscribeStatus?.();unsubscribeVerification?.();if(timer)clearInterval(timer);document.removeEventListener("visibilitychange",visibility);instance?.close();};
  },[tenant,role,connect,retry]);
  useEffect(()=>{
    if(!transport||secureStatus!=="ready")return;
    const controller=new AbortController();const generation=connectionGeneration.current;
    fetch(base+"&op=recent",{cache:"no-store",credentials:"same-origin",signal:controller.signal})
      .then(r=>r.ok?r.json():Promise.reject())
      .then((data:{rooms?:Array<{peerId:string;name:string;role:MessagesRole}>})=>{
        if(!controller.signal.aborted&&generation===connectionGeneration.current)setRecent((data.rooms??[]).map(r=>({id:r.peerId,name:r.name,role:r.role})));
      }).catch(()=>{});
    return ()=>controller.abort();
  },[transport,base,room?.roomId,secureStatus]);
  useEffect(()=>{
    const term=query.trim();setContacts([]);
    if(!transport || secureStatus!=="ready" || term.length<2){setSearchState("idle");return;}
    const controller=new AbortController();const generation=connectionGeneration.current;
    setSearchState("loading");
    const timeout=setTimeout(async()=>{
      try {
        const response=await fetch(`${base}&op=contacts&q=${encodeURIComponent(term)}`,{cache:"no-store",credentials:"same-origin",signal:controller.signal});
        if(!response.ok)throw Error();
        const data=await response.json() as {contacts:Contact[]};
        if(!controller.signal.aborted&&generation===connectionGeneration.current){setContacts(data.contacts);setSearchState("ready");}
      }catch{if(!controller.signal.aborted&&generation===connectionGeneration.current)setSearchState("error");}
    },250);
    return ()=>{clearTimeout(timeout);controller.abort();};
  },[query,transport,base,secureStatus]);
  const messages=useMemo(()=>room?applyMessages(events.filter(e=>e.roomId===room.roomId)):[],[room,events]);
  const shown=useMemo(()=>find.trim()?messages.filter(m=>!m.deleted&&(m.text??"").toLocaleLowerCase().includes(find.trim().toLocaleLowerCase())):messages,[messages,find]);
  useEffect(()=>{
    if(room && lastRoom.current!==room.roomId){lastRoom.current=room.roomId;scrollRef.current?.scrollTo({top:scrollRef.current.scrollHeight});}
  },[room,shown]);
  function clearComposer(){setDraft("");setReply(null);setEdit(null);setTopicId("");}
  async function openContact(contact:Contact){
    if(!transport||busy||secureStatus!=="ready")return;
    const sequence=++openSequence.current;
    activeRoom.current=null;setPeer(contact);setRoom(null);setHistory([]);setHistoryNext(undefined);setOpening(true);setMobileChat(true);setError("");setNotice("");setFind("");clearComposer();setReport(null);
    try{
      const next=await transport.open(contact.id);
      if(sequence===openSequence.current){activeRoom.current=next;setRoom(next);setOpening(false);}
    }catch{
      if(sequence===openSequence.current){setError("This conversation cannot be opened securely.");setOpening(false);}
    }
  }
  async function run<T>(action:()=>Promise<T>,after?:(value:T)=>void){
    if(pending.current)return;
    pending.current=true;setBusy(true);setError("");setNotice("");
    const generation=connectionGeneration.current;
    try{const value=await action();if(generation===connectionGeneration.current)after?.(value);}
    catch{if(generation===connectionGeneration.current)setError(genericError);}
    finally{if(generation===connectionGeneration.current){pending.current=false;setBusy(false);}}
  }
  function submit(){
    if(!transport||secureStatus!=="ready"||!room||room.blocked||room.verificationRequired||room.historyOnly||!draft.trim()||draft.length>MAX_TEXT)return;
    const text=draft.trim(),active=room.roomId;
    void run(()=>edit?transport.edit(active,edit.eventId,text):transport.send(active,text,undefined,reply?.eventId),clearComposer);
  }
  return <section className={styles.page} aria-label="Seniors Messages">
    <header className={styles.heading}><div><span className={styles.eyebrow}>SENIORS.</span><h1>Seniors Messages</h1><p>Keep school conversations and learning materials in one place.</p></div><span className={styles.status}>{starting||secureStatus==="connecting"?"Connecting…":secureStatus==="ready"&&transport?"Secure connection":secureStatus==="enrollment_required"?"Device setup required":"Unavailable"}</span></header>
    {error&&<div className={styles.error} role="alert">{error} {!starting&&!transport&&<button type="button" onClick={()=>setRetry(n=>n+1)}>Retry connection</button>}</div>}
    {notice&&<div className={styles.notice} role="status">{notice}</div>}
    {secureStatus==="enrollment_required"&&transport&&<div className={styles.notice} role="group" aria-label="Secure device setup">
      <h2>Set up this device once</h2><p>Your school must approve this device before encrypted messaging is available. Existing identities require secure recovery, not a silent reset.</p>
      {!proof?<button type="button" disabled={busy||!transport.enroll} onClick={()=>void run(()=>transport.enroll!(),keys=>{if(keys)setProof(keys);})}>Generate device identity</button>:<><p>Show these public fingerprints to your designated school reviewer in person. They are not passwords or private keys.</p><dl>{Object.entries(proof).map(([key,value])=><div key={key}><dt>{key}</dt><dd style={{overflowWrap:"anywhere"}}>{value}</dd></div>)}</dl></>}
      <button type="button" disabled={busy} onClick={()=>setRetry(n=>n+1)}>Continue after approval</button>
    </div>}
    {secureStatus==="ready"&&verification&&<div className={styles.notice} role="group" aria-label="One-time identity check">
      {verification.kind==="verification-request"&&<><p>Identity verification requested. Open the matching school contact first, then accept only with that person.</p><button type="button" disabled={busy||!room?.matrixMemberIds?.includes(verification.userId??"")||!verification.requestId} onClick={()=>void run(()=>transport!.acceptVerification!(verification.requestId!,room!.roomId))}>Accept identity check</button></>}
      {verification.kind==="verification-sas"&&<><p>Compare these numbers or emoji directly with the other person. Only confirm if they match.</p><p>{verification.sas?.decimal?.join(" · ")} {verification.sas?.emoji?.map(([icon,name])=>icon+" "+name).join(" · ")}</p><button type="button" disabled={busy} onClick={()=>void run(()=>transport!.confirmVerification!(verification.requestId!,true),()=>setVerification(null))}>They match</button><button type="button" disabled={busy} onClick={()=>void run(()=>transport!.confirmVerification!(verification.requestId!,false),()=>setVerification(null))}>They do not match</button></>}
    </div>}
    <div className={styles.grid} data-chat={mobileChat}>
      <aside className={styles.directory} aria-label="School contacts">
        <h2>School contacts</h2><p>Find someone you are allowed to contact.</p>
        <label htmlFor="sen-msg-contact">Name or student ID</label>
        <input id="sen-msg-contact" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search contacts" autoComplete="off" maxLength={100} disabled={!transport||secureStatus!=="ready"}/>
        <div className={styles.results} aria-live="polite">
          {searchState==="idle"&&<p>{recent.length?"Recent conversations":"Enter at least two characters."}</p>}
          {searchState==="loading"&&<p>Searching…</p>}
          {searchState==="ready"&&!contacts.length&&<p>No available contacts.</p>}
          {searchState==="error"&&<p>Search is unavailable. Try again.</p>}
          {(searchState==="idle"?recent:contacts).map(contact=><button type="button" key={contact.id} className={styles.contact} aria-pressed={peer?.id===contact.id} disabled={busy} onClick={()=>void openContact(contact)}>
            <span className={styles.avatar} aria-hidden="true">{contact.name.trim().slice(0,1).toUpperCase()}</span>
            <span className={styles.contactName}><strong>{contact.name}</strong><small>{roleLabel[contact.role]}</small></span><span aria-hidden="true">›</span>
          </button>)}
        </div>
      </aside>
      <article className={styles.chat} aria-label="Conversation">
        <div className={styles.chatHeader}>
          <button className={styles.back} aria-label="Back to contacts" type="button" disabled={busy} onClick={()=>setMobileChat(false)}>‹ Contacts</button>
          <div className={styles.chatWho}><h2>{peer?.name??"Select a school contact"}</h2><p>{peer?roleLabel[peer.role]:"Your messages appear here."}</p></div>
          {room&&peer&&transport&&!room.historyOnly&&<button type="button" disabled={busy} onClick={()=>void run(()=>transport.block(peer.id,!room.blocked),()=>{setRoom({...room,blocked:!room.blocked});setNotice(room.blocked?"Contact unblocked.":"Contact blocked.");})}>{room.blocked?"Unblock":"Block"}</button>}
        </div>
        {room?.verificationRequired&&!room.blocked&&transport&&<div className={styles.notice}><p>This contact needs a one-time identity check. After checking, the conversation opens automatically.</p><button type="button" disabled={busy||!transport.verifyPeer} onClick={()=>void run(()=>transport.verifyPeer!(room.roomId))}>Verify contact once</button></div>}
        {room&&!room.verificationRequired&&!room.historyOnly&&<label className={styles.find}><span className={styles.srOnly}>Search this conversation</span><input value={find} onChange={e=>setFind(e.target.value)} placeholder="Find a message" maxLength={100}/></label>}
        <div className={styles.timeline} ref={scrollRef} role="log" aria-label="Conversation messages" aria-live="polite" tabIndex={0}>
          {opening?<p className={styles.empty}>Opening secure conversation…</p>:!room?<p className={styles.empty}>Choose a contact to begin.</p>:room.verificationRequired?<p className={styles.empty}>Messages remain locked until identity verification is complete.</p>:room.historyOnly?<p className={styles.empty}>Encrypted communication is unavailable. Message references may still be requested for reporting.</p>:!shown.length?<p className={styles.empty}>{find?"No matching messages.":"No messages yet. Say hello or share a lesson."}</p>:shown.map(m=>{
            const mine=m.sender===transport?.userId;
            const original=m.replyToEventId&&messages.find(x=>x.eventId===m.replyToEventId);
            return <div key={m.eventId} className={styles.bubble} data-mine={mine}>
              {original&&!m.deleted&&<blockquote>{original.deleted?"Deleted message":original.text?.slice(0,120)||"Learning material"}</blockquote>}
              <p>{m.deleted?"This message was deleted.":m.text}</p>
              {!m.deleted&&m.resourceId&&transport&&<button type="button" className={styles.material} disabled={busy} onClick={()=>void run(()=>transport.resolveResource(room.roomId,m.resourceId!),href=>{if(href)window.location.assign(href);else setNotice("This material is not available to open in your role.");})}>Open learning material ↗</button>}
              <small>{m.edited&&!m.deleted?"Edited · ":""}{date(m.sentAt)}</small>
              {!m.deleted&&<div className={styles.actions}>
                {!room.blocked&&<button type="button" disabled={busy||secureStatus!=="ready"} onClick={()=>{setEdit(null);setReply(m);}}>Reply</button>}
                {mine&&!room.blocked&&m.text&&<button type="button" disabled={busy} onClick={()=>{setReply(null);setEdit(m);setDraft(m.text??"");}}>Edit</button>}
                {mine&&!room.blocked&&transport&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("Delete this message for everyone? A deleted-message marker will remain."))void run(()=>transport.remove(room.roomId,m.eventId));}}>Delete</button>}
                {!mine&&m.text&&<button type="button" disabled={busy} onClick={()=>{setReport(m);setConsent(false);setReason("");}}>Report</button>}
              </div>}
            </div>;
          })}
        </div>
        {report&&room&&transport&&<div className={styles.report} role="group" aria-label="Report selected message">
          <h3>Report this message</h3><p>This sends the message reference and a reason, not the message text. Your school can follow up with you if needed.</p>
          <blockquote>{report.text??"Message reference from "+new Date(report.sentAt).toLocaleString()}</blockquote><label htmlFor="sen-msg-report-reason">Reason</label><select id="sen-msg-report-reason" value={reason} onChange={e=>setReason(e.target.value)}><option value="">Choose a reason</option><option value="bullying">Bullying</option><option value="inappropriate">Inappropriate content</option><option value="harassment">Harassment</option><option value="unsafe">Unsafe contact</option><option value="other">Other</option></select>
          <label className={styles.check}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I agree to share the message reference and reason.</label>
          <button type="button" disabled={busy||!consent||!reason.trim()} onClick={()=>void run(()=>transport.report(room.roomId,report.eventId,reason.trim()),()=>{setReport(null);setNotice("Report submitted for review.");})}>Submit report</button><button type="button" disabled={busy} onClick={()=>setReport(null)}>Cancel</button>
        </div>}
        {room&&transport&&peer&&!room.blocked&&!room.verificationRequired&&!room.historyOnly&&<div className={styles.compose}>
          {(reply||edit)&&<p className={styles.context}>{edit?"Editing":"Replying to"}: {(edit??reply)?.text?.slice(0,80)??"Learning material"} <button type="button" disabled={busy} onClick={clearComposer}>Cancel</button></p>}
          <form onSubmit={e=>{e.preventDefault();submit();}}><label className={styles.srOnly} htmlFor="sen-msg-draft">Message</label><textarea id="sen-msg-draft" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={MAX_TEXT} placeholder="Write a school message" rows={2} disabled={busy}/><button type="submit" disabled={busy||secureStatus!=="ready"||!draft.trim()}>{edit?"Save edit":"Send"}</button></form>
          <details><summary>Share a learning material</summary><p>Only topics both people can access can be shared.</p><form onSubmit={e=>{e.preventDefault();if(topicId.trim())void run(()=>transport.share(room.roomId,peer.id,topicId.trim()),()=>setTopicId(""));}}><label className={styles.srOnly} htmlFor="sen-msg-material">Topic ID</label><input id="sen-msg-material" value={topicId} onChange={e=>setTopicId(e.target.value)} placeholder="Topic ID" maxLength={160}/><button type="submit" disabled={busy||!topicId.trim()}>Share</button></form></details>
        </div>}
        {room&&(room.blocked||room.historyOnly)&&<div className={styles.empty}><p>{room.blocked?"This contact is blocked. New messages are disabled.":"New messages are unavailable."}</p>
          {transport?.reportHistory&&<button type="button" disabled={busy} onClick={()=>void run(()=>transport.reportHistory!(room.roomId,historyNext),result=>{setHistory(prev=>[...new Map([...prev,...result.events].map(item=>[item.eventId,item])).values()]);setHistoryNext(result.next||undefined);if(!result.events.length)setNotice("No more message references are available.");})}>{historyNext?"Load older message references":"Find earlier messages to report"}</button>}
          {!!history.length&&<><p>Only message references and timestamps are shown here. No private text is retrieved.</p>{history.map(item=><div key={item.eventId}><span>{new Date(item.timestamp).toLocaleString()}</span> <button type="button" disabled={busy} onClick={()=>{setReport({kind:"message",roomId:room.roomId,eventId:item.eventId,sender:item.senderPeerId,sentAt:item.timestamp});setConsent(false);setReason("");}}>Report this reference</button></div>)}</>}
        </div>}
      </article>
    </div>
  </section>;
}
