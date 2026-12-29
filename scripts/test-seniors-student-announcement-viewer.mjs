import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = readFileSync(new URL("../src/presentation/components/templates/seniors/shared/useStudentAnnouncementUnreadCount.ts", import.meta.url), "utf8");
const purgeSource = readFileSync(new URL("../src/shared/lib/seniors-client-cache-purge.ts", import.meta.url), "utf8");
const transpile = (code) => ts.transpileModule(code, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let viewer = "viewer-A";
let storageBlocked = false;
let state;
let pending = [];
let eventHandlers = new Map();
const entries = new Map();
let fetchData = async () => ({announcements:[{id:"same-announcement"}]});
const storage = {
  get length(){ return entries.size; },
  key(i){ return [...entries.keys()][i] ?? null; },
  getItem(key){ if(storageBlocked)throw Error("blocked"); return entries.get(key) ?? null; },
  setItem(key,value){ if(storageBlocked)throw Error("blocked"); entries.set(key,value); },
  removeItem(key){ entries.delete(key); },
};
const window = {
  localStorage: storage,sessionStorage:{length:0,key(){return null},removeItem(){}},
  dispatchEvent(event){eventHandlers.get(event.type)?.(event);},
  addEventListener(name, fn){eventHandlers.set(name,fn);},
  removeEventListener(name){eventHandlers.delete(name);},
  setInterval(){return 1;},clearInterval(){},
};
const document = {visibilityState:"visible",addEventListener(){},removeEventListener(){}};
const react = {
  useCallback(fn){return fn;},
  useEffect(fn){pending.push(fn);},
  useState(initial){
    if(state===undefined)state=initial;
    return [state,(value)=>{state=typeof value==="function"?value(state):value;}];
  },
};
const viewerModule = {readSeniorsViewerId:()=>viewer};
const exports = {};
const sandbox = {exports, require(id){
    if(id==="react")return react;
    if(id.endsWith("seniors-viewer"))return viewerModule;
    if(id.endsWith("useSeniorsCachedJson"))return {loadSeniorsCachedJson:()=>fetchData()};
    throw Error("Unexpected import "+id);
},window,document,CustomEvent:class{constructor(type){this.type=type;}},crypto:{randomUUID:()=>"reset"}};
vm.runInNewContext(transpile(source), sandbox);
async function mount(){
  state=undefined;pending=[];
  exports.useStudentAnnouncementUnreadCount("school",true);
  for(const effect of pending.splice(0))effect();
  await new Promise(resolve=>setImmediate(resolve));
  return exports.useStudentAnnouncementUnreadCount("school",true);
}
exports.markStudentAnnouncementsSeen("school",["same-announcement"]);
assert.equal(await mount(),0,"first viewer already read announcement");
viewer="viewer-B";
assert.equal(await mount(),1,"another student must still see the shared announcement as unread");
storageBlocked=true;
assert.doesNotThrow(()=>exports.markStudentAnnouncementsSeen("school",["same-announcement"]),"storage denial must not crash announcement page");
storageBlocked=false;
viewer="viewer-A";
assert.equal(await mount(),0,"prior viewer scope retains its own mark before logout");
// An old request resolving after an account switch must not set the new badge.
let resolveOld;
fetchData=()=>new Promise(resolve=>{resolveOld=resolve;});
state=undefined;pending=[];
exports.useStudentAnnouncementUnreadCount("school",true);
for(const effect of pending.splice(0))effect();
viewer="viewer-B";
resolveOld({announcements:[{id:"old-only-1"},{id:"old-only-2"}]});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(exports.useStudentAnnouncementUnreadCount("school",true),0,"late prior-viewer result ignored");
viewer="";
fetchData=async()=>{throw Error("anonymous should not fetch");};
assert.equal(await mount(),0,"signed-out viewer has no badge");
const purgeExports={};
vm.runInNewContext(transpile(purgeSource),{...sandbox,exports:purgeExports});
purgeExports.clearAllSeniorsClientCaches();
assert.equal([...entries.keys()].some(k=>k.startsWith("seniors-announcement-seen:")),false,"logout clears announcement history");
console.log("PASS: same-school viewer read-state isolation; blocked storage; logout purge");
