"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Sparkles, WifiOff, X } from "lucide-react";
import {
  COAUTHOR_CONTENT_TYPE,
  coauthorTextToHtml,
  type CoauthorMode,
  type CoauthorSuggestion,
} from "@/shared/lib/topic-coauthor";
import { cn } from "@/shared/lib/utils";

const MODES: { id: CoauthorMode; label: string; hint: string }[] = [
  {
    id: "practice",
    label: "Draft practice questions",
    hint: "Easy to exam-level questions with worked solutions, from this topic's notes.",
  },
  {
    id: "model-answers",
    label: "Generate model answers",
    hint: "Answers in your school's marking-scheme style. Paste questions or let it pick likely ones.",
  },
  {
    id: "exam-traps",
    label: "Highlight exam traps",
    hint: "Common misconceptions students get wrong, shown in the Revision tab.",
  },
];

type Reviewable = CoauthorSuggestion & { key: string; selected: boolean };

/**
 * AI co-authoring assistant. Suggestions are drafts the teacher edits and
 * selects; only selected items are inserted, as DRAFT blocks that go live on
 * Publish. Shows an honest Offline state when no AI provider is configured.
 */
export function TopicCoauthorPanel({
  tenant,
  topicId,
  draftFields,
  onInserted,
  onClose,
}: {
  tenant: string;
  topicId: string;
  /** Current overview values, sent with each insert so the topic draft is preserved. */
  draftFields: Record<string, unknown>;
  onInserted: (count: number) => void | Promise<void>;
  onClose: () => void;
}) {
  const api = `/api/tenants/${encodeURIComponent(tenant)}/seniors/topics/${encodeURIComponent(topicId)}/ai-assist`;
  const [online, setOnline] = useState<boolean | null>(null);
  const [mode, setMode] = useState<CoauthorMode>("practice");
  const [count, setCount] = useState(4);
  const [questions, setQuestions] = useState("");
  const [busy, setBusy] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [notice, setNotice] = useState("");
  const [items, setItems] = useState<Reviewable[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(api, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { online?: boolean }) => {
        if (!cancelled) setOnline(Boolean(j.online));
      })
      .catch(() => {
        if (!cancelled) setOnline(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  async function generate() {
    setBusy(true);
    setNotice("");
    setItems([]);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, count, questions }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        reason?: string;
        error?: string;
        suggestions?: CoauthorSuggestion[];
      };
      if (!res.ok) throw new Error(json.error || "Assistant failed");
      if (json.status === "offline") {
        setOnline(false);
        setNotice(json.reason || "AI is offline.");
        return;
      }
      if (json.status === "no-notes") {
        setNotice(json.reason || "Add notes first.");
        return;
      }
      setItems(
        (json.suggestions ?? []).map((s, i) => ({ ...s, key: `${Date.now()}-${i}`, selected: true })),
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Assistant failed");
    } finally {
      setBusy(false);
    }
  }

  async function insertSelected() {
    const chosen = items.filter((i) => i.selected && i.title.trim());
    if (chosen.length === 0) return;
    setInserting(true);
    setNotice("");
    let inserted = 0;
    try {
      for (const item of chosen) {
        const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/content`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...draftFields,
            topicId,
            contentType: COAUTHOR_CONTENT_TYPE[mode],
            title: item.title.trim(),
            body: coauthorTextToHtml(item.body),
            bodyFormat: "html",
            status: "draft",
          }),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error || "Could not insert");
        }
        inserted += 1;
      }
      setItems((prev) => prev.filter((i) => !i.selected));
      setNotice(`Inserted ${inserted} as draft. They go live for students when you Publish.`);
      await onInserted(inserted);
    } catch (err) {
      setNotice(
        `${inserted > 0 ? `Inserted ${inserted}. ` : ""}${err instanceof Error ? err.message : "Could not insert"}`,
      );
      if (inserted > 0) await onInserted(inserted);
    } finally {
      setInserting(false);
    }
  }

  const active = MODES.find((m) => m.id === mode)!;
  const selectedCount = items.filter((i) => i.selected).length;

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E5E5] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#E5E5E5] px-5 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#C1121F]" />
          <p className="text-[16px] font-medium text-[#111111]">AI co-authoring assistant</p>
          {online === null ? null : online ? (
            <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#047857]">
              Online
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F3F0] px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
              <WifiOff className="h-3 w-3" /> Offline
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close assistant"
          className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F3F0]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-4 px-5 py-4">
        {online === false ? (
          <p className="rounded-xl bg-[#F8F8F6] p-3 text-[13px] text-[#6B7280]">
            The assistant is offline because no AI provider is configured for this school. Set
            SENIORS_AI_PROVIDER (gemini, openai or ollama) and its key. Nothing is generated or
            faked while offline.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Assistant task">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => {
                setMode(m.id);
                setItems([]);
                setNotice("");
              }}
              className={cn(
                "min-h-[36px] rounded-full border px-3 text-sm font-medium transition",
                mode === m.id
                  ? "border-[#111111] bg-[#111111] text-white"
                  : "border-[#E5E5E5] text-[#374151] hover:bg-[#F3F3F0]",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-[13px] text-[#6B7280]">{active.hint}</p>
        {mode === "model-answers" ? (
          <textarea
            className="min-h-[80px] w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-sm focus:border-[#C1121F] focus:outline-none"
            placeholder="Optional: paste questions, one per line"
            value={questions}
            onChange={(e) => setQuestions(e.target.value)}
          />
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-[#374151]">
            How many
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="rounded-lg border border-[#E5E5E5] bg-white px-2 py-1.5 text-sm"
            >
              {[2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={busy || online === false}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#C1121F] px-4 text-sm font-medium text-white hover:bg-[#A50F1A] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {busy ? "Drafting from your notes…" : "Draft suggestions"}
          </button>
        </div>
        {notice ? (
          <p className="rounded-xl border border-[#E5E5E5] bg-[#F8F8F6] px-3 py-2 text-[13px] text-[#374151]">
            {notice}
          </p>
        ) : null}

        {items.length > 0 ? (
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
              Review before inserting: edit anything, untick what you do not want
            </p>
            {items.map((item) => (
              <div
                key={item.key}
                className={cn(
                  "rounded-xl border p-3",
                  item.selected ? "border-[#C1121F]/40 bg-[#FDF2F2]/40" : "border-[#E5E5E5]",
                )}
              >
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-2.5"
                    checked={item.selected}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) => (x.key === item.key ? { ...x, selected: e.target.checked } : x)),
                      )
                    }
                  />
                  <span className="flex-1 space-y-2">
                    <input
                      className="w-full rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 text-sm font-medium text-[#111111]"
                      value={item.title}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.key === item.key ? { ...x, title: e.target.value } : x)),
                        )
                      }
                    />
                    <textarea
                      className="min-h-[90px] w-full rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 text-sm text-[#374151]"
                      value={item.body}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.key === item.key ? { ...x, body: e.target.value } : x)),
                        )
                      }
                    />
                  </span>
                </label>
              </div>
            ))}
            <button
              type="button"
              onClick={() => void insertSelected()}
              disabled={inserting || selectedCount === 0}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-medium text-white disabled:opacity-50"
            >
              {inserting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Insert {selectedCount} as draft
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
