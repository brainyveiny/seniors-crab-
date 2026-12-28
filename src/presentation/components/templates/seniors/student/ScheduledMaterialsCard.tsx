"use client";

import { useEffect, useState } from "react";
import { downloadScheduledMaterial, prefetchScheduledMaterial } from "@/shared/lib/scheduled-material-cache";

type Row = { id: string; title: string; kind: string; releaseAt: string; state: "closed" | "released" | "prefetch" | "scheduled"; sizeBytes: number };
export function ScheduledMaterialsCard({ tenant, topicId }: { tenant: string; topicId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let cancelled = false;
    let refreshAt: ReturnType<typeof setTimeout> | undefined;
    setRows([]); setSaved([]); setMessage("");
    async function refresh() {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/student/scheduled-materials?topicId=${encodeURIComponent(topicId)}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { serverTime?: string; materials?: Row[] };
        const materials = data.materials ?? [];
        if (cancelled) return;
        setRows(materials);
        if (refreshAt !== undefined) clearTimeout(refreshAt);
        // Refresh once when the earliest scheduled release approaches; server time is authoritative.
        const serverTime = Date.parse(data.serverTime ?? "");
        const next = materials.filter((r) => r.state === "scheduled" || r.state === "prefetch")
          .map((r) => Date.parse(r.releaseAt)).filter((t) => t > serverTime).sort((a, b) => a - b)[0];
        if (Number.isFinite(next) && Number.isFinite(serverTime)) {
          refreshAt = setTimeout(() => { void refresh(); }, Math.min(next - serverTime + 1000, 2147483647));
        }
        // Keep opportunistic downloads bounded and skip metered/data-saver users.
        const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
        if (saveData) return;
        for (const row of materials.filter((r) => r.state === "prefetch").slice(0, 2)) {
          if (cancelled) break;
          const ok = await prefetchScheduledMaterial(tenant, topicId, row.id).catch(() => false);
          if (ok && !cancelled) setSaved((prev) => prev.includes(row.id) ? prev : [...prev, row.id]);
        }
      } catch { /* retry when the connection returns */ }
    }
    void refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => { cancelled = true; if (refreshAt !== undefined) clearTimeout(refreshAt); window.removeEventListener("online", refresh); window.removeEventListener("focus", refresh); };
  }, [tenant, topicId]);
  if (!rows.length) return null;
  async function download(row: Row) {
    setBusy(row.id); setMessage("");
    try {
      const result = await downloadScheduledMaterial(tenant, topicId, row.id);
      const anchor = document.createElement("a"); anchor.href = result.url; anchor.download = result.fileName; anchor.click();
      setTimeout(() => URL.revokeObjectURL(result.url), 1000);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to open this PDF."); }
    finally { setBusy(""); }
  }
  return <section className="rounded-2xl border border-blue-200 bg-white p-4 space-y-2">
    <h2 className="font-bold text-slate-900">Scheduled materials</h2>
    <p className="text-sm text-slate-600">Files can be downloaded encrypted in advance. Connect briefly at the release time to unlock.</p>
    {rows.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-2">
      <div className="min-w-0"><p className="font-semibold break-words text-sm">{row.title}</p><p className="text-xs text-slate-500">{saved.includes(row.id) ? "Encrypted copy saved · " : ""}Opens {new Date(row.releaseAt).toLocaleString()}</p></div>
      {row.state === "prefetch" && !saved.includes(row.id) && <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={async () => {
        try { const ok = await prefetchScheduledMaterial(tenant, topicId, row.id); if (ok) setSaved((p) => [...p, row.id]); else setMessage("Local storage is unavailable; you can download online at release."); }
        catch { setMessage("Connect to download the encrypted copy."); }
      }}>Save ahead</button>}
      {(row.state === "released" || row.state === "prefetch") && <button type="button" disabled={busy !== ""} className="rounded-lg border border-blue-300 px-3 py-2 text-sm text-blue-800" onClick={() => void download(row)}>{busy === row.id ? "Opening…" : row.state === "released" ? "Open PDF" : "Check release"}</button>}
    </div>)}
    {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
  </section>;
}
