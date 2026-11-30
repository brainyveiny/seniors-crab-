"use client";

import { useEffect, useState } from "react";
import { Library, Loader2, School, Upload } from "lucide-react";
import {
  MasterPreviewModal,
  masterApiUrl,
  type MasterItem,
} from "@/presentation/components/templates/seniors/shared/MasterLibraryPage";

type Usage = { masterTopicId: string; title: string; status: string; appliedAt: string } | null;

const TOOL_BTN =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3 text-xs font-semibold text-[#374151] transition hover:bg-[#F3F3F0] disabled:opacity-60";

/**
 * Topic Studio: Master vs Class-specific badge, "Use master content" (clone an
 * approved school-wide master topic into this class topic's draft) and
 * "Save to Master Library" (submit this topic as a school-wide draft).
 */
export function TopicMasterControls({
  tenant,
  topicId,
  subjectName,
  scopeLabel,
  onApplied,
}: {
  tenant: string;
  topicId: string;
  subjectName: string;
  scopeLabel: string;
  onApplied: () => void;
}) {
  const [usage, setUsage] = useState<Usage>(null);
  const [picker, setPicker] = useState(false);
  const [items, setItems] = useState<MasterItem[] | null>(null);
  const [preview, setPreview] = useState<MasterItem | null>(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (!cancelled) setUsage(null);
        return fetch(masterApiUrl(tenant, "teacher", `topicId=${encodeURIComponent(topicId)}`), { cache: "no-store" });
      })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { usage?: Usage } | null) => {
        if (!cancelled) setUsage(json?.usage ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tenant, topicId, nonce]);

  async function openPicker() {
    setPicker(true);
    setError("");
    setItems(null);
    try {
      const res = await fetch(masterApiUrl(tenant, "teacher", "status=approved"), { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as { items?: MasterItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load the master library");
      const all = json.items ?? [];
      const same = all.filter((i) => i.subjectName.toLowerCase() === subjectName.toLowerCase());
      setItems([...same, ...all.filter((i) => !same.includes(i))]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the master library");
      setItems([]);
    }
  }

  async function post(payload: Record<string, unknown>, key: string) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const res = await fetch(masterApiUrl(tenant, "teacher"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; blocksAdded?: number };
      if (!res.ok) throw new Error(json.error || "Request failed");
      return json;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      return null;
    } finally {
      setBusy("");
    }
  }

  async function apply(item: MasterItem) {
    const json = await post({ action: "apply", id: item.id, topicId }, item.id);
    if (!json) return;
    setPreview(null);
    setPicker(false);
    setMessage(
      `Master content copied into this topic as a draft${json.blocksAdded ? ` (${json.blocksAdded} blocks added)` : ""}. Review it and publish when ready.`,
    );
    setNonce((n) => n + 1);
    onApplied();
  }

  async function saveToMaster() {
    const json = await post({ action: "from-topic", topicId }, "from-topic");
    if (json) setMessage("Saved to the Master Library as a draft. Open Master Library to submit it for approval.");
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {usage ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-xs font-medium text-[#4338CA]"
            title="This class topic was created from approved school-wide master content. Edits here stay in this class."
          >
            <Library className="h-3.5 w-3.5" />
            Master content
            <span className="text-[#6366F1]">· {usage.title}</span>
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
            title="Only students of this class see this content. Use approved master content to share school-wide material."
          >
            <School className="h-3.5 w-3.5 text-[#6B7280]" />
            Class-specific content
            <span className="text-[#6B7280]">· {scopeLabel || "this class"} only</span>
          </span>
        )}
        <button type="button" className={TOOL_BTN} onClick={() => void openPicker()}>
          <Library className="h-3.5 w-3.5" /> Use master content
        </button>
        <button type="button" className={TOOL_BTN} disabled={busy !== ""} onClick={() => void saveToMaster()}>
          {busy === "from-topic" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          Save to Master Library
        </button>
      </div>
      {message ? <p className="text-xs text-[#15803D]">{message}</p> : null}
      {error && !picker ? <p className="text-xs text-[#B91C1C]">{error}</p> : null}

      {picker && !preview ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="my-10 w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-bold text-[#111111]">Use approved master content</h2>
            <p className="mt-1 text-xs text-[#6B7280]">
              The overview fields are copied into this topic&apos;s draft and the master&apos;s blocks are added as
              drafts. Nothing is published until you publish the topic.
            </p>
            {error ? <p className="mt-2 text-xs text-[#B91C1C]">{error}</p> : null}
            {items === null ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-[#6B7280]">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </p>
            ) : items.length === 0 ? (
              <p className="mt-4 text-sm text-[#6B7280]">No approved master content yet.</p>
            ) : (
              <ul className="mt-3 max-h-[50vh] space-y-2 overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setPreview(item)}
                      className="w-full rounded-xl border border-[#E5E7EB] p-3 text-left hover:bg-[#F9FAFB]"
                    >
                      <p className="text-sm font-semibold text-[#111827]">{item.title}</p>
                      <p className="text-xs text-[#6B7280]">
                        {[item.subjectName, item.gradeLabel, item.chapterName].filter(Boolean).join(" · ")}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex justify-end">
              <button type="button" className={TOOL_BTN} onClick={() => setPicker(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {preview ? (
        <MasterPreviewModal
          item={preview}
          onClose={() => setPreview(null)}
          footer={
            <>
              <button type="button" className={TOOL_BTN} onClick={() => setPreview(null)}>
                Back
              </button>
              <button
                type="button"
                disabled={busy !== ""}
                onClick={() => void apply(preview)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--sp-brand,#C1121F)] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                {busy === preview.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Use in this topic
              </button>
            </>
          }
        />
      ) : null}
    </div>
  );
}
