"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, RotateCcw, Save, X } from "lucide-react";
import { formatDateTime } from "@/shared/lib/format-date";

type Version = {
  id: string;
  version: number;
  label: string;
  createdByName: string;
  createdAt: string;
  contentCount: number;
  quizCount: number;
};

/** Version history for one topic: save a snapshot, or restore an older one. */
export function TopicVersionHistory({
  tenant,
  topicId,
  onRestored,
  onClose,
}: {
  tenant: string;
  topicId: string;
  onRestored: () => void | Promise<void>;
  onClose: () => void;
}) {
  const api = `/api/tenants/${encodeURIComponent(tenant)}/seniors/topics/${encodeURIComponent(topicId)}/versions`;
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const fetchVersions = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" });
    const json = (await res.json().catch(() => ({}))) as {
      versions?: Version[];
      setupRequired?: boolean;
      error?: string;
    };
    return { ok: res.ok, json };
  }, [api]);

  const apply = useCallback((result: Awaited<ReturnType<typeof fetchVersions>>) => {
    if (result.json.setupRequired) {
      setSetupRequired(true);
      setVersions([]);
    } else if (!result.ok) {
      setError(result.json.error || "Could not load versions");
      setVersions([]);
    } else {
      setVersions(result.json.versions ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchVersions().then((r) => {
      if (!cancelled) apply(r);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchVersions, apply]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; setupRequired?: boolean };
    if (json.setupRequired) setSetupRequired(true);
    if (!res.ok) throw new Error(json.error || "Failed");
  }

  async function snapshot() {
    setBusy("snapshot");
    setError("");
    try {
      await post({ action: "snapshot" });
      apply(await fetchVersions());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy("");
    }
  }

  async function restore(id: string) {
    setBusy(id);
    setError("");
    setConfirmId(null);
    try {
      await post({ action: "restore", versionId: id });
      apply(await fetchVersions());
      await onRestored();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E5E5] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#E5E5E5] px-5 py-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#111111]" />
          <p className="text-[16px] font-medium text-[#111111]">Version history</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void snapshot()}
            disabled={busy !== "" || setupRequired}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F3F0] disabled:opacity-50"
          >
            {busy === "snapshot" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save version now
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F3F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="px-5 py-4">
        <p className="text-[13px] text-[#6B7280]">
          A version is saved every time you publish. Restoring brings that version back for
          students immediately; your current version is saved first so you can undo.
        </p>
        {setupRequired ? (
          <p className="mt-3 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-3 text-sm text-[#92400E]">
            Version history is not set up yet. Ask your administrator to apply the topic versions
            database migration.
          </p>
        ) : null}
        {error ? <p className="mt-3 text-sm text-[#C1121F]">{error}</p> : null}
        {versions === null ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-[#6B7280]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : versions.length === 0 && !setupRequired ? (
          <p className="mt-3 text-sm text-[#6B7280]">No versions yet. Publish or save a version to start.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E5E5E5]">
            {versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-sm font-medium text-[#111111]">
                    v{v.version} · {v.label || "Version"}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {formatDateTime(v.createdAt)} · {v.createdByName || "Teacher"} · {v.contentCount}{" "}
                    blocks · {v.quizCount} quizzes
                  </p>
                </div>
                {confirmId === v.id ? (
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void restore(v.id)}
                      className="min-h-[36px] rounded-lg bg-[#111111] px-3 text-xs font-semibold text-white"
                    >
                      Confirm restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#6B7280] hover:bg-[#F3F3F0]"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy !== ""}
                    onClick={() => setConfirmId(v.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F3F0] disabled:opacity-50"
                  >
                    {busy === v.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
