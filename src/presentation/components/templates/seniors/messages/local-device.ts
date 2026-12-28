/** Device-local wrapping, not a messaging cipher. The reviewed Matrix library
 * receives a 32-byte storage secret; no raw secret goes to the server. This
 * protects storage from casual raw-key disclosure, not same-origin XSS,
 * a compromised browser/profile, or an unlocked shared device.
 */
type LocalDevice = {deviceId:string; wrappingKey:CryptoKey; wrapped:ArrayBuffer; iv:Uint8Array<ArrayBuffer>; proofWrapped:ArrayBuffer; proofIv:Uint8Array<ArrayBuffer>};
const DB="seniors-messages-local-device-v1";
function request<T>(q:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(new Error("Secure storage unavailable"));});}
async function db():Promise<IDBDatabase>{
  const q=indexedDB.open(DB,1);
  q.onupgradeneeded=()=>q.result.createObjectStore("devices");
  return request(q);
}
const bytes=(s:string)=>new TextEncoder().encode(s);
async function scopeKey(tenant:string,role:string,actor:string){
  const hash=await crypto.subtle.digest("SHA-256",bytes(JSON.stringify([tenant,role,actor])));
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
}
function finish(tx:IDBTransaction){return new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(new Error("Secure storage unavailable"));});}
export async function getLocalMessagingDevice(tenant:string,role:string,actor:string):Promise<{deviceId:string;storageKey:Uint8Array<ArrayBuffer>;deviceProof:string}>{
  if(!isSecureContext||!crypto.subtle||!navigator.locks||!indexedDB||!actor)throw Error("Secure device storage unavailable");
  const scope=await scopeKey(tenant,role,actor);
  return navigator.locks.request(`seniors-msg-device-${scope}`,async()=>{
    const database=await db();
    try{
      let local=await request<LocalDevice|undefined>(database.transaction("devices","readonly").objectStore("devices").get(scope));
      if(!local){
        const deviceId=crypto.randomUUID(), wrappingKey=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
        const raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12)),proof=crypto.getRandomValues(new Uint8Array(32)),proofIv=crypto.getRandomValues(new Uint8Array(12));
        try {
          const wrapped=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:bytes(scope+":"+deviceId)},wrappingKey,raw);
          const proofWrapped=await crypto.subtle.encrypt({name:"AES-GCM",iv:proofIv,additionalData:bytes(scope+":"+deviceId+":device-proof")},wrappingKey,proof);
          local={deviceId,wrappingKey,wrapped,iv,proofWrapped,proofIv};
          const tx=database.transaction("devices","readwrite");
          const committed=finish(tx);tx.objectStore("devices").add(local,scope);await committed;
        } finally {raw.fill(0);proof.fill(0);}
      }
      if(!local?.deviceId||!local.proofWrapped||!local.proofIv||local.wrappingKey.extractable||local.wrappingKey.algorithm.name!=="AES-GCM")throw Error("Secure device enrollment unavailable");
      const storageKey=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:local.iv,additionalData:bytes(scope+":"+local.deviceId)},local.wrappingKey,local.wrapped));
      if(storageKey.length!==32){storageKey.fill(0);throw Error("Secure device storage invalid");}
      const proof=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:local.proofIv,additionalData:bytes(scope+":"+local.deviceId+":device-proof")},local.wrappingKey,local.proofWrapped));
      try{if(proof.length!==32){storageKey.fill(0);throw Error("Device binding unavailable");}return {deviceId:local.deviceId,storageKey,deviceProof:Array.from(proof,x=>x.toString(16).padStart(2,"0")).join("")};}
      finally{proof.fill(0);}
    } finally {database.close();}
  });
}
