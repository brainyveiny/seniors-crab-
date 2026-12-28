"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { AssignmentCorrectionPage, AssignmentCorrectionMark } from "@/domain/seniors/types";

type Point = [number, number];
type Tool = AssignmentCorrectionMark["kind"];
const colors = { pen: "#BE123C", tick: "#047857", cross: "#BE123C", comment: "#1D4ED8" };
const BUTTON = "min-h-11 rounded-lg border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-800 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2";

function isPrivateImage(url: string, tenant: string) {
  const prefix = `/api/tenants/${encodeURIComponent(tenant)}/seniors/media/`;
  return url.startsWith(prefix) && /^(?:r2\.)?[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(url.slice(prefix.length));
}

function paths(mark: AssignmentCorrectionMark): Point[][] {
  const [x,y] = mark.points[0];
  if (mark.kind === "pen") return [mark.points];
  if (mark.kind === "tick") return [[[x-16,y],[x-5,y+12],[x+20,y-17]]];
  if (mark.kind === "cross") return [[[x-13,y-13],[x+13,y+13]],[[x-13,y+13],[x+13,y-13]]];
  return [];
}

function Marks({ marks }: { marks: AssignmentCorrectionMark[] }) {
  return <>{marks.map((mark, n) => (
    <g key={n} stroke={colors[mark.kind]} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {paths(mark).map((ps, i) => <polyline key={i} points={ps.map((p) => p.join(",")).join(" ")} />)}
      {mark.kind === "comment" ? <g stroke="none" fill={colors.comment}>
        <circle cx={mark.points[0][0]} cy={mark.points[0][1]} r={10} />
        <text x={Math.max(2,Math.min(750,mark.points[0][0]+15))} y={Math.max(20,Math.min(990,mark.points[0][1]))} fontSize={18} fontWeight="bold">{mark.text}</text>
      </g> : null}
    </g>
  ))}</>;
}

function ImagePaper({ url, marks, onChange, tool, comment, index }: {
  url: string; marks: AssignmentCorrectionMark[]; onChange?: (marks: AssignmentCorrectionMark[]) => void;
  tool?: Tool; comment?: string; index: number;
}) {
  const img = useRef<HTMLImageElement>(null);
  const inProgress = useRef<AssignmentCorrectionMark | null>(null);
  const [active, setActive] = useState<AssignmentCorrectionMark | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [exportError,setExportError] = useState("");
  // SSR may load the private image before React attaches its onLoad handler.
  // Reconcile the DOM state on hydration so students see the overlay and can
  // download the corrected copy even when the image was already loaded.
  useEffect(() => {
    const image = img.current;
    if (image?.complete) {
      const loaded = image.naturalWidth > 0 && image.naturalHeight > 0;
      setReady(loaded);
      setError(loaded ? "" : "Could not load the original submitted image.");
    }
  }, [url]);
  function point(e: PointerEvent<SVGSVGElement>): Point {
    const box = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.round(Math.max(0,Math.min(1000,n)));
    return [clamp((e.clientX-box.left)/Math.max(1,box.width)*1000),clamp((e.clientY-box.top)/Math.max(1,box.height)*1000)];
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!onChange || !tool || !ready || marks.length >= 150 || (tool === "comment" && !comment?.trim())) return;
    e.preventDefault();
    const p = point(e);
    if (tool !== "pen") {
      onChange([...marks,{kind:tool,points:[p],...(tool === "comment" ? {text:comment!.trim().slice(0,160)} : {})}]);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    inProgress.current = {kind:"pen",points:[p]}; setActive(inProgress.current);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const mark = inProgress.current;
    if (!mark || mark.points.length >= 500) return;
    const p = point(e), last = mark.points[mark.points.length-1];
    if (Math.abs(p[0]-last[0])+Math.abs(p[1]-last[1]) < 3) return;
    inProgress.current = {...mark,points:[...mark.points,p]}; setActive(inProgress.current);
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const mark = inProgress.current;
    if (!mark) return;
    if (mark.points.length < 2) mark.points.push(point(e));
    onChange?.([...marks,mark]); inProgress.current=null; setActive(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function download() {
    setExportError("");
    try {
      const image=img.current;
      if(!image || !ready || !image.naturalWidth) throw new Error();
      const ratio=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement("canvas"); canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio)); canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
      const ctx=canvas.getContext("2d");
      if(!ctx) throw new Error();
      ctx.drawImage(image,0,0,canvas.width,canvas.height); ctx.scale(canvas.width/1000,canvas.height/1000);
      ctx.lineWidth=3.5; ctx.lineCap="round"; ctx.lineJoin="round"; ctx.font="bold 18px system-ui";
      for (const mark of marks) {
        ctx.strokeStyle=colors[mark.kind]; ctx.fillStyle=colors[mark.kind];
        for(const ps of paths(mark)) {
          ctx.beginPath(); ctx.moveTo(...ps[0]); for(const p of ps.slice(1)) ctx.lineTo(...p); ctx.stroke();
        }
        if(mark.kind==="comment") {
          const [x,y]=mark.points[0]; ctx.beginPath(); ctx.arc(x,y,10,0,Math.PI*2); ctx.fill();
          ctx.fillText(mark.text ?? "",Math.max(2,Math.min(750,x+15)),Math.max(20,Math.min(990,y)),Math.max(100,1000-x-20));
        }
      }
      canvas.toBlob((blob) => {
        if(!blob) {setExportError("Could not create a corrected copy.");return;}
        const u=URL.createObjectURL(blob), a=document.createElement("a"); a.href=u; a.download=`corrected-page-${index+1}.png`; a.click(); setTimeout(()=>URL.revokeObjectURL(u),1000);
      },"image/png");
    } catch {setExportError("Could not export this image. The original and online corrections remain available.");}
  }
  return <div className="space-y-2">
    <div className="relative mx-auto max-w-2xl overflow-hidden rounded-lg border border-stone-200 bg-white">
      {/* The original is rendered unchanged, then vector marks are overlaid. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={url} alt={`Original submitted page ${index+1}`} className="block h-auto w-full" onLoad={()=>{setReady(true);setError("");}} onError={()=>{setReady(false);setError("Could not load the original submitted image.");}} draggable={false}/>
      {ready && <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className={`absolute inset-0 h-full w-full ${onChange ? "touch-none cursor-crosshair":"pointer-events-none"}`}
        aria-label={onChange ? "Mark submitted image" : "Teacher markings on original image"}
        onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{inProgress.current=null;setActive(null);}}>
        <Marks marks={active ? [...marks,active] : marks}/>
      </svg>}
    </div>
    {error && <p role="status" className="text-xs text-red-700">{error}</p>}
    {marks.some(m=>m.kind==="comment") && <ul className="space-y-1 text-xs text-blue-800" aria-label="Written annotations">
      {marks.map((m,i)=>m.kind==="comment" ? <li key={i}>Note: {m.text}</li> : null)}
    </ul>}
    {!onChange && ready && <div className="flex flex-wrap gap-2">
      <button type="button" onClick={download} className={BUTTON}>Download corrected copy</button>
      <a href={url} className={`${BUTTON} inline-flex items-center`} target="_blank" rel="noopener noreferrer">View original</a>
    </div>}
    {exportError && <p role="status" className="text-xs text-red-700">{exportError}</p>}
  </div>;
}

export function AssignmentCorrectionEditor({ tenant, urls, corrections, onChange }: {
  tenant:string; urls:string[]; corrections:AssignmentCorrectionPage[]; onChange:(pages:AssignmentCorrectionPage[])=>void;
}) {
  const eligible=urls.map((url,index)=>({url,index})).filter(p=>isPrivateImage(p.url,tenant));
  const [selected,setSelected]=useState(eligible[0]?.index ?? 0);
  const [tool,setTool]=useState<Tool>("pen");
  const [comment,setComment]=useState("");
  const page=eligible.find(p=>p.index===selected) ?? eligible[0];
  if(!page) return urls.length>0 ? <p className="text-xs text-stone-600">Inline marking currently supports private JPG, PNG and WebP images. Open PDF and other files separately and give written feedback.</p> : null;
  const marks=corrections.find(p=>p.attachmentIndex===page.index)?.marks ?? [];
  function update(next:AssignmentCorrectionMark[]) {
    onChange([...corrections.filter(p=>p.attachmentIndex!==page.index),...(next.length ? [{attachmentIndex:page.index,marks:next}] : [])]);
  }
  return <section className="mt-3 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
    <h3 className="text-sm font-semibold">Mark submitted paper</h3>
    <p className="text-xs text-stone-600">Choose a page, then draw or place a mark. The original stays unchanged; Return to student sends corrections, marks and feedback together.</p>
    <div className="flex flex-wrap gap-1">{eligible.map(p=><button key={p.index} type="button" className={BUTTON} aria-pressed={p.index===page.index} onClick={()=>setSelected(p.index)}>Page {p.index+1}</button>)}</div>
    <div className="flex flex-wrap gap-1">
      {(["pen","tick","cross","comment"] as Tool[]).map(t=><button type="button" key={t} className={`${BUTTON} ${tool===t ? "ring-2 ring-stone-700" : ""}`} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}
      <button type="button" disabled={!marks.length} onClick={()=>update(marks.slice(0,-1))} className={BUTTON}>Undo</button>
      <button type="button" disabled={!marks.length} onClick={()=>update([])} className={BUTTON}>Clear page</button>
    </div>
    {tool==="comment" && <label className="block text-xs font-semibold">Comment, then tap its location<input className="mt-1 block w-full rounded-lg border border-stone-300 p-2 text-sm" maxLength={160} value={comment} onChange={e=>setComment(e.target.value)}/></label>}
    <ImagePaper key={page.index} url={page.url} index={page.index} marks={marks} onChange={update} tool={tool} comment={comment} />
    {eligible.length < urls.length && <p className="text-xs text-stone-600">PDF and other formats aren't editable inline yet; use written feedback for those.</p>}
  </section>;
}

export function AssignmentCorrectedWork({ tenant,urls,corrections }: {tenant:string;urls:string[];corrections:AssignmentCorrectionPage[]}) {
  const pages=corrections.filter(p=>Number.isInteger(p.attachmentIndex) && typeof urls[p.attachmentIndex]==="string" && isPrivateImage(urls[p.attachmentIndex],tenant) && p.marks.length);
  if(!pages.length) return null;
  return <section className="space-y-4"><h3 className="text-sm font-semibold">Corrected paper</h3>
    {pages.map(p=><ImagePaper key={p.attachmentIndex} url={urls[p.attachmentIndex]} index={p.attachmentIndex} marks={p.marks}/>)}
  </section>;
}
