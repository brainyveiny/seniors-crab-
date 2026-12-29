import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = readFileSync(process.env.BINDER_SOURCE || new URL("../src/presentation/components/templates/seniors/student/StudentFloatingStudyDock.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
let viewer="viewer-A", failWrite=false, failRead=false;
let states=[], effects=[], cursor=0;
const data=new Map([["seniors-student-notes-school-viewer-A",JSON.stringify([{id:"existing",title:"Existing note",content:"Keep",createdAt:"Today"}])]]);
const storage={getItem(k){if(failRead)throw Error("blocked");return data.get(k)??null;},setItem(k,v){if(failWrite)throw Error("quota");data.set(k,v);}};
const react={
  useState(initial){const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=typeof v==="function"?v(states[i]):v;}];},
  useRef(initial){const i=cursor++;if(!(i in states))states[i]={current:initial};return states[i];},
  useEffect(fn){effects.push(fn);},
};
const jsx=(type,props)=>({type,props});
const sandbox={exports:{},require(name){
  if(name==="react")return react;
  if(name==="react/jsx-runtime")return {jsx,jsxs:jsx,Fragment:"fragment"};
  if(name==="next/navigation")return {usePathname:()=>"/school/student/learn"};
  if(name.endsWith(".module.css"))return {default:{}};
  if(name.endsWith("seniors-client-cache-purge"))return {ensureActiveViewerScope:()=>viewer};
  if(name.endsWith("html-sanitize"))return {sanitizeHrefUrl:x=>x};
  return {};
},window:{innerWidth:390,innerHeight:844,addEventListener(){},removeEventListener(){}},localStorage:storage};
vm.runInNewContext(code,sandbox);
function render(){cursor=0;effects=[];return sandbox.exports.StudentFloatingStudyDock({ctx:{tenant:"school"}});}
function nodes(node,predicate,result=[]){if(Array.isArray(node)){for(const item of node)nodes(item,predicate,result);}else if(node&&typeof node==="object"){if(predicate(node))result.push(node);nodes(node.props?.children,predicate,result);}return result;}
const text=node=>Array.isArray(node)?node.map(text).join(" "):node&&typeof node==="object"?text(node.props?.children):String(node??"");
function button(ui,label){return nodes(ui,n=>n.type==="button"&&text(n)===label)[0];}
function input(ui){return nodes(ui,n=>n.type==="textarea"&&String(n.props.placeholder).startsWith("Jot"))[0];}
function mount(){const first=render();for(const effect of effects)effect();nodes(first,n=>n.type==="button"&&String(n.props.title).startsWith("Personal Study Notes"))[0].props.onClick();return render();}
let ui=mount();
assert.match(text(ui),/Existing note/);
input(ui).props.onChange({target:{value:"Unsaved draft"}});
ui=render();
failWrite=true;
button(ui,"Save Note").props.onClick();
ui=render();
assert.equal(input(ui).props.value,"Unsaved draft","quota error must not clear a student's unsaved draft");
assert.match(text(ui),/Could not save/i);
assert.equal(JSON.parse(data.get("seniors-student-notes-school-viewer-A")).length,1);
failWrite=false;
button(ui,"Save Note").props.onClick();
ui=render();
assert.equal(input(ui).props.value,"");
assert.equal(JSON.parse(data.get("seniors-student-notes-school-viewer-A")).length,2);
assert.match(text(ui),/Unsaved draft/);
assert.match(text(ui),/removed when you sign out/i);
failWrite=true;
nodes(ui,n=>n.type==="button"&&n.props["aria-label"]==="Delete Existing note")[0].props.onClick();
ui=render();
assert.match(text(ui),/Existing note/,"failed deletion retains visible note");
assert.equal(JSON.parse(data.get("seniors-student-notes-school-viewer-A")).length,2);
nodes(ui,n=>n.type==="button"&&n.props["aria-label"]==="Edit Existing note")[0].props.onClick();
ui=render();
input(ui).props.onChange({target:{value:"Changed draft"}});
ui=render();
button(ui,"Update").props.onClick();
ui=render();
assert.equal(input(ui).props.value,"Changed draft","failed update retains editing draft");
failWrite=false;
button(ui,"Update").props.onClick();
ui=render();
assert.match(text(ui),/Changed draft/);
assert.equal(JSON.parse(data.get("seniors-student-notes-school-viewer-A")).length,2);
states=[]; viewer="viewer-B"; failRead=true;
ui=mount();
input(ui).props.onChange({target:{value:"New draft"}});
ui=render();
assert.equal(button(ui,"Save Note").props.disabled,true,"failed read cannot overwrite existing notes");
assert.doesNotMatch(text(ui),/Existing note/);
assert.match(text(ui),/Could not load/i);
console.log("PASS: note quota failure retains draft; retry saves once; failed read prevents overwrite; local/session limitation disclosed.");
