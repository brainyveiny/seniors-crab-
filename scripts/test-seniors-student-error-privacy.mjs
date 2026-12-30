import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
function load(path, deps) {
  const text = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const js = ts.transpileModule(text, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const mod={exports:{}};
  new Function("require","module","exports",js)(id=>{
    assert.ok(Object.hasOwn(deps,id),id);return deps[id];
  },mod,mod.exports);
  return mod.exports;
}
const auth = {tenantId:"fake-school",session:{userId:"fake-student",fullName:"Fake"}};
const common = {
  "next/server":{NextResponse:Response},
  "@/infrastructure/seniors/seniors-api-auth":{requireStudentApi:async()=>auth,isApiError:()=>false},
};
const internal = new Error("internal database credentials/query details");
const fail = async()=>{throw internal};
const context={params:Promise.resolve({slug:"fake-school",topicSlug:"test"})};
const req={nextUrl:new URL("http://localhost/?view=home")};
const base="src/app/api/tenants/[slug]/seniors/";
const page=load(base+"student/page/route.ts",{
 ...common,
 "@/infrastructure/seniors/seniors-repository":{loadStudentDashboard:fail},
 "@/infrastructure/seniors/seniors-timetable":{},
 "@/application/seniors/student-server":{},
});
const topic=load(base+"student/topic/[topicSlug]/route.ts",{
 ...common,
 "@/application/seniors/student-server":{loadStudentTopicPageData:fail},
});
for(const route of [page,topic]){
 const response=await route.GET(req,context);
 assert.equal(response.status,500);
 assert.doesNotMatch(await response.text(),/credentials|query details/);
}
console.log("PASS: unexpected student page and topic errors do not disclose internal details");

const requestHelpers = load("src/infrastructure/seniors/seniors-request.ts", {});
const draft = load(base+"homework/draft/route.ts",{
  ...common,
  "@/infrastructure/seniors/seniors-request":requestHelpers,
  "@/infrastructure/seniors/seniors-mutations":{getAssignmentDraft:fail,saveAssignmentDraft:fail,deleteAssignmentDraft:fail},
});
const draftReq={nextUrl:new URL("http://localhost/?assignmentId=assignment"),json:async()=>({assignmentId:"assignment"})};
for (const method of ["GET","PUT","DELETE"]) {
  const response=await draft[method](draftReq,context);
  assert.equal(response.status,500);
  assert.doesNotMatch(await response.text(),/credentials|query details/);
}
for (const payload of [null,[],{assignmentId:1},{assignmentId:"x",answerText:6},{assignmentId:"x",attachmentUrls:"x"},{assignmentId:"x",clientVersion:1.5}]) {
  assert.equal((await draft.PUT({json:async()=>payload},context)).status,400);
}
const conflict = Object.assign(new Error("private details"),{code:"DRAFT_CONFLICT",serverDraft:{answerText:"my work"}});
const conflictDraft = load(base+"homework/draft/route.ts",{
  ...common,"@/infrastructure/seniors/seniors-request":requestHelpers,
  "@/infrastructure/seniors/seniors-mutations":{saveAssignmentDraft:async()=>{throw conflict}},
});
const conflictResponse=await conflictDraft.PUT(draftReq,context);
assert.equal(conflictResponse.status,409);
assert.deepEqual((await conflictResponse.json()).serverDraft,{answerText:"my work"});
const practice=load(base+"practice-quizzes/route.ts",{...common,"@/application/seniors/student-server":{loadStudentPracticeQuizzes:fail}});
assert.equal((await practice.GET({nextUrl:new URL("http://localhost/?topicIds=topic")},context)).status,500);
const game=load(base+"gamification/route.ts",{...common,"@/application/seniors/gamification":{pingStudentGamification:fail}});
const gameResponse=await game.POST({json:async()=>({kind:"visit"})},context);
assert.equal(gameResponse.status,500);assert.doesNotMatch(await gameResponse.text(),/credentials|query details/);
class BriefInputError extends Error {}
class BriefNotSetUpError extends Error {}
const brief=load(base+"brief/_shared.ts",{...common,"@/infrastructure/seniors/seniors-brief":{BriefInputError,BriefNotSetUpError}});
const briefResponse=brief.briefErrorResponse(internal,"Could not load news");
assert.equal(briefResponse.status,500);assert.equal((await briefResponse.json()).error,"Could not load news");
console.log("PASS: draft, practice, streak and Brief internal errors sanitized; invalid draft inputs rejected; conflict preserved");

// Actual draft deletion implementation, with a deliberately submitted row.
const rows=[{tenantId:"fake-school",assignmentId:"a",studentId:"fake-student",status:"submitted"},{tenantId:"other-school",assignmentId:"a",studentId:"fake-student",status:"pending"}];
const prisma={
  seniorsAssignment:{findFirst:async({where})=>where.tenantId==="fake-school"?{id:"a",tenantId:"fake-school",targetClassId:null}:null},
  seniorsAssignmentSubmission:{deleteMany:async({where})=>{
    assert.deepEqual(where,{tenantId:"fake-school",assignmentId:"a",studentId:"fake-student",status:"pending"});
    for(let i=rows.length-1;i>=0;i--)if(Object.entries(where).every(([k,v])=>rows[i][k]===v))rows.splice(i,1);
    return {count:0};
  }},
};
const mutations=load("src/infrastructure/seniors/seniors-mutations.ts",{
  "node:crypto":{},"@/infrastructure/database/prisma":{getPrismaClient:()=>prisma},"@/infrastructure/auth/password":{},
  "@/infrastructure/database/retry-serializable": load("src/infrastructure/database/retry-serializable.ts", {}),
  "@/infrastructure/seniors/seniors-repository":{},"@/shared/lib/html-sanitize":{},"@/domain/seniors/topic-diagrams":{},
  "@/domain/seniors/class-recording-reference":load("src/domain/seniors/class-recording-reference.ts", {}),
});
await mutations.deleteAssignmentDraft("fake-school","a","fake-student");
assert.equal(rows.length,2);
await assert.rejects(()=>mutations.deleteAssignmentDraft("other-school","a","fake-student"),/Assignment not found/);
console.log("PASS: draft deletion cannot delete submitted rows or cross-tenant rows");

// Two student accounts in the same school sharing a browser tab.
function storage() {
  const data=new Map();
  return {get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
}
globalThis.sessionStorage=storage();globalThis.localStorage=storage();
globalThis.window={sessionStorage,localStorage};
let viewer="viewer-a";
const viewerLib={readSeniorsViewerId:()=>viewer};
const board=load("src/presentation/components/templates/seniors/studio/studio-board-storage.ts",{"@/shared/lib/seniors-viewer":viewerLib});
const purge=load("src/shared/lib/seniors-client-cache-purge.ts",{"@/shared/lib/seniors-viewer":viewerLib});
localStorage.setItem("seniors-freeform-v3:school","legacy private content");
board.writeStudioBoard("school","student",viewer,"student A");
assert.equal(board.readStudioBoard("school","student",viewer),"student A");
assert.equal(board.readStudioBoard("school","teacher",viewer),null);
assert.equal(board.readStudioBoard("other-school","student",viewer),null);
viewer="viewer-b";
assert.equal(board.readStudioBoard("school","student",viewer),null);
assert.equal(board.readStudioBoard("school","student","viewer-a"),null);
board.writeStudioBoard("school","student","viewer-a","stale write");
board.writeStudioBoard("school","student",viewer,"student B");
assert.equal(board.readStudioBoard("school","student",viewer),"student B");
purge.clearAllSeniorsClientCaches();
assert.equal(board.readStudioBoard("school","student",viewer),null);
viewer="";board.writeStudioBoard("school","student",viewer,"anonymous");
assert.equal(board.readStudioBoard("school","student",viewer),null);
assert.equal(sessionStorage.length,0);
assert.equal(localStorage.getItem("seniors-freeform-v3:school"),"legacy private content"); // not restored or destructively migrated
console.log("PASS: Studio school/role/viewer isolation, stale write rejection and logout purge");

// A storage permission failure must not skip purging the other store or memory.
const blockedLocal = storage();
const availableSession = storage();
availableSession.setItem("seniors-live-class-notes:v3:private", "synthetic transcript");
availableSession.setItem("seniors-freeform-v4:private", "synthetic board");
availableSession.setItem("unrelated", "keep");
globalThis.window = {
  get localStorage() { throw new DOMException("Blocked", "SecurityError"); },
  sessionStorage: availableSession,
};
let resetCount = 0;
const unregister = purge.registerSeniorsCacheReset(() => { resetCount++; });
purge.clearAllSeniorsClientCaches();
assert.equal(availableSession.getItem("seniors-live-class-notes:v3:private"), null);
assert.equal(availableSession.getItem("seniors-freeform-v4:private"), null);
assert.equal(availableSession.getItem("unrelated"), "keep");
assert.equal(resetCount, 1);

// And if sessionStorage is blocked, localStorage must still be fully purged.
blockedLocal.setItem("seniors-student-notes-synthetic", "synthetic study note");
blockedLocal.setItem("seniors-portal-json-v4", "synthetic cached data");
globalThis.window = {
  localStorage: blockedLocal,
  get sessionStorage() { throw new DOMException("Blocked", "SecurityError"); },
};
purge.clearAllSeniorsClientCaches();
assert.equal(blockedLocal.getItem("seniors-student-notes-synthetic"), null);
assert.equal(blockedLocal.getItem("seniors-portal-json-v4"), null);
assert.ok(blockedLocal.getItem("seniors-viewer-reset"));
assert.equal(resetCount, 2);
unregister();
console.log("PASS: logout independently purges available browser stores when another is inaccessible");

// A denied localStorage must not turn a successful server logout into a client error.
const session = load("src/application/services/student-session.ts", {});
Object.defineProperty(globalThis, "localStorage", {configurable: true, get() {
  throw new DOMException("Blocked", "SecurityError");
}});
assert.doesNotThrow(() => session.clearStudentSession("school"));
delete globalThis.localStorage;
console.log("PASS: legacy student session cleanup tolerates unavailable localStorage");


// Student document must not retain stale rendered private data after a viewer change.
const handlers = new Map();
const docHandlers = new Map();
const node = {style:{display:"contents"}};
let polls, reloads=0, dispose;
globalThis.window = {
  location:{reload:()=>{assert.equal(node.style.display,"none");reloads++;}},
  addEventListener:(key,fn)=>handlers.set(key,fn),
  removeEventListener:(key,fn)=>{assert.equal(handlers.get(key),fn);handlers.delete(key);},
  setInterval:fn=>{polls=fn;return 1;},clearInterval:id=>assert.equal(id,1),
};
globalThis.document = {
  visibilityState:"visible",
  addEventListener:(key,fn)=>docHandlers.set(key,fn),
  removeEventListener:(key,fn)=>{assert.equal(docHandlers.get(key),fn);docHandlers.delete(key);},
};
const boundary=load("src/presentation/components/templates/seniors/student/StudentViewerBoundary.tsx",{
  "react":{useRef:()=>({current:node}),useLayoutEffect:fn=>{dispose=fn();}},
  "react/jsx-runtime":{jsx:()=>null},
  "@/shared/lib/seniors-viewer":viewerLib,
});
viewer="viewer-a";
boundary.StudentViewerBoundary({viewerId:viewer,children:null});
handlers.get("storage")({key:"seniors-viewer-reset"});polls();
assert.equal(reloads,0);
viewer="viewer-b";
handlers.get("storage")({key:"unrelated"});assert.equal(reloads,0);
polls();assert.equal(reloads,1);
handlers.get("focus")();assert.equal(reloads,1);
dispose();assert.equal(handlers.size,0);assert.equal(docHandlers.size,0);
node.style.display="contents";viewer="viewer-a";
boundary.StudentViewerBoundary({viewerId:viewer,children:null});
viewer="";
handlers.get("storage")({key:"seniors-viewer-reset"});assert.equal(reloads,2);
dispose();
console.log("PASS: student viewer boundary hides stale document and reloads once, including missed storage signal");

// All tenant-role layouts must protect already-rendered private content when
// a different account signs in (or the user signs out) in another tab.
for (const [role, guard] of [
  ["teacher", "requireTeacher"],
  ["parent", "requireParent"],
  ["school-admin", "requireSchoolAdmin"],
]) {
  const calls = [];
  const portal = () => null;
  const boundaryComponent = () => null;
  const layout = load(`src/app/[tenant]/(seniors)/${role}/layout.tsx`, {
    "react/jsx-runtime": {jsx:(type, props)=>({type, props})},
    "next/headers": {cookies:async()=>({get:key=>{
      assert.equal(key,"seniors_viewer");calls.push("viewer");return {value:"viewer-a"};
    }})},
    "@/shared/lib/seniors-viewer": {SENIORS_VIEWER_COOKIE:"seniors_viewer"},
    "@/application/seniors/role-server": {[guard]:async tenant=>{
      assert.equal(tenant,"fake-school");calls.push("auth");
    }},
    "@/infrastructure/seniors/seniors-messages-release": {messagesReleaseEnabled:()=>false},
    "@/presentation/components/templates/seniors/shared/SeniorsPortalLayout": {SeniorsPortalLayout:portal},
    "@/presentation/components/templates/seniors/student/StudentViewerBoundary": {StudentViewerBoundary:boundaryComponent},
  });
  const result = await layout.default({children:"private synthetic content",params:Promise.resolve({tenant:"fake-school"})});
  assert.deepEqual(calls,["auth","viewer"],role);
  assert.equal(result.type,boundaryComponent,role);
  assert.equal(result.props.viewerId,"viewer-a",role);
  assert.equal(result.props.children.type,portal,role);
  assert.equal(result.props.children.props.role,role);
  assert.equal(result.props.children.props.children,"private synthetic content");
}
console.log("PASS: teacher, parent and school-admin layouts mount the viewer-change boundary after authentication");

const controlBoundaryComponent = () => null;
const controlLayout = load("src/app/seniors/th-admin/admin/layout.tsx", {
  "react/jsx-runtime": {jsx:(type, props)=>({type, props})},
  "next/headers": {cookies:async()=>({get:key=>{
    assert.equal(key,"seniors_control_viewer");return {value:"control-a"};
  }})},
  "@/shared/lib/seniors-viewer": {SENIORS_CONTROL_VIEWER_COOKIE:"seniors_control_viewer"},
  "@/presentation/components/templates/seniors/student/StudentViewerBoundary": {StudentViewerBoundary:controlBoundaryComponent},
});
const controlTree=await controlLayout.default({children:"synthetic Control content"});
assert.equal(controlTree.type,controlBoundaryComponent);
assert.equal(controlTree.props.viewerId,"control-a");
assert.equal(controlTree.props.cookieName,"seniors_control_viewer");
assert.equal(controlTree.props.children,"synthetic Control content");
const actualViewerLib=load("src/shared/lib/seniors-viewer.ts",{});
document.cookie="seniors_viewer=school-a; seniors_control_viewer=control-a";
assert.equal(actualViewerLib.readSeniorsViewerId(),"school-a");
assert.equal(actualViewerLib.readSeniorsViewerId(actualViewerLib.SENIORS_CONTROL_VIEWER_COOKIE),"control-a");
const controlBoundary=load("src/presentation/components/templates/seniors/student/StudentViewerBoundary.tsx",{
  "react":{useRef:()=>({current:node}),useLayoutEffect:fn=>{dispose=fn();}},
  "react/jsx-runtime":{jsx:()=>null},
  "@/shared/lib/seniors-viewer":actualViewerLib,
});
node.style.display="contents";
controlBoundary.StudentViewerBoundary({viewerId:"control-a",cookieName:actualViewerLib.SENIORS_CONTROL_VIEWER_COOKIE,children:null});
document.cookie="seniors_viewer=school-b; seniors_control_viewer=control-a";
polls();assert.equal(reloads,2,"unrelated tenant marker must not invalidate Control");
document.cookie="seniors_viewer=school-b; seniors_control_viewer=control-b";
polls();assert.equal(reloads,3);
dispose();assert.equal(handlers.size,0);assert.equal(docHandlers.size,0);
console.log("PASS: Control layout binds its own marker; Control account changes hide stale content independently");
