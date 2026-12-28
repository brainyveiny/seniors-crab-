"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
type Row = { id: string; topicId: string; kind: string; title: string; releaseAt: string; revokedAt: string | null; canManage: boolean; topic: { title: string; academicYear: { label: string } } };
export function ScheduledMaterialEditor({ tenant, topicId }: { tenant: string; topicId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [kind, setKind] = useState<"note" | "question_paper">("note");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const endpoint = `/api/tenants/${encodeURIComponent(tenant)}/seniors/scheduled-materials`;
  async function refresh() {
    const res = await fetch(endpoint, { cache: "no-store" });
    if (res.ok) setRows((await res.json()).materials ?? []);
  }
  useEffect(() => { void refresh().catch(() => {}); }, [endpoint]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setStatus("");
    const form = new FormData(event.currentTarget);
    try {
      form.set("topicId", topicId); form.set("kind", kind);
      form.set("releaseAt", new Date(String(form.get("releaseLocal"))).toISOString());
      if (kind === "question_paper") form.set("closeAt", new Date(String(form.get("closeLocal"))).toISOString());
      if (source && kind === "note") form.set("reuseNoteId", source);
      const res = await fetch(endpoint, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Unable to schedule");
      setStatus("Scheduled securely."); formRef.current?.reset(); setSource(""); setKind("note"); await refresh();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Unable to schedule"); } finally { setBusy(false); }
  }
  async function withdraw(id: string) {
    if (!window.confirm("Withdraw this material? Previously opened copies cannot be recalled.")) return;
    setBusy(true); setStatus("");
    try {
      const form = new FormData(); form.set("action", "withdraw"); form.set("id", id);
      const res = await fetch(endpoint, { method: "POST", body: form });
      if (!res.ok) throw new Error("Unable to withdraw");
      setStatus("Withdrawn."); await refresh();
    } catch { setStatus("Unable to withdraw."); } finally { setBusy(false); }
  }
  return <details className="rounded-2xl border border-slate-200 bg-white p-4">
    <summary className="cursor-pointer text-sm font-semibold">Scheduled PDF materials (pilot)</summary>
    <p className="mt-2 text-sm text-slate-600">Secure notes and question papers up to 2 MiB. Papers require a close time; students need a brief connection on release. Use generic titles, not secret questions.</p>
    <form ref={formRef} onSubmit={submit} className="grid gap-3 mt-3 sm:grid-cols-2">
      <label className="text-sm">Type<select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setSource(""); }} className="block w-full rounded-lg border p-2"><option value="note">Note</option><option value="question_paper">Question paper</option></select></label>
      <label className="text-sm">Title<input required maxLength={160} name="title" className="block w-full rounded-lg border p-2" /></label>
      <label className="text-sm">Release (local time)<input required type="datetime-local" name="releaseLocal" className="block w-full rounded-lg border p-2" /></label>
      {kind === "question_paper" && <label className="text-sm">Close (local time)<input required type="datetime-local" name="closeLocal" className="block w-full rounded-lg border p-2" /></label>}
      {kind === "note" && <label className="text-sm">Reuse your saved note<select value={source} onChange={(e) => setSource(e.target.value)} className="block w-full rounded-lg border p-2"><option value="">Upload new PDF</option>{rows.filter((r) => r.canManage && r.kind === "note" && !r.revokedAt).map((r) => <option key={r.id} value={r.id}>{r.title} · {r.topic.academicYear.label}</option>)}</select></label>}
      {!source && <label className="text-sm">PDF file<input required type="file" accept="application/pdf,.pdf" name="file" className="block w-full rounded-lg border p-2" /></label>}
      <button disabled={busy} type="submit" className="rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-800">{busy ? "Working…" : "Schedule"}</button>
    </form>
    {status && <p role="status" className="mt-3 text-sm">{status}</p>}
    {rows.filter((r) => r.topicId === topicId && !r.revokedAt).map((r) => <div key={r.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2">
      <span className="text-sm">{r.title} · {new Date(r.releaseAt).toLocaleString()}</span>
      {r.canManage && <button disabled={busy} onClick={() => void withdraw(r.id)} type="button" className="rounded-lg border px-3 py-2 text-sm">Withdraw</button>}
    </div>)}
  </details>;
}
