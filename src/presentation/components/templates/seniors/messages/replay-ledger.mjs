/** IDs only, never message content, keys or tokens. Atomic IndexedDB ledger.
 * Same authenticated event can be rendered anew after reload, but its message
 * UUID cannot be reassigned to another server event. Single device viewer scope.
 */
export async function openReplayLedger(scope){
 if(!scope||typeof indexedDB==='undefined')throw Error('Replay protection storage unavailable');
 const db=await new Promise((ok,fail)=>{
  const r=indexedDB.open('seniors-message-replay-v1',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('ids');
  r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(Error('Replay ledger unavailable'));r.onblocked=()=>fail(Error('Replay ledger blocked'));
 });
 const seen=new Set();
 return {
  async accept({roomId,sender,eventId,payload}){
   if(!payload||payload.v!==1||payload.roomId!==roomId||payload.sender!==sender||
      typeof eventId!=='string'||!eventId.startsWith('$')||
      typeof payload.messageId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.messageId))return false;
   const k=JSON.stringify([scope,roomId,sender,payload.messageId]);
   if(seen.has(k))return false;
   const answer=await new Promise((ok,fail)=>{
    const tx=db.transaction('ids','readwrite'),os=tx.objectStore('ids'),get=os.get(k);
    let accepted=false;
    get.onsuccess=()=>{if(get.result===undefined){os.add(eventId,k);accepted=true;}else accepted=get.result===eventId;};
    tx.oncomplete=()=>ok(accepted);tx.onerror=()=>fail(Error('Replay ledger unavailable'));tx.onabort=()=>fail(Error('Replay ledger rejected'));
   });
   if(!answer||seen.has(k))return false;seen.add(k);return true;
  },
  close(){db.close();seen.clear();},
 };
}
