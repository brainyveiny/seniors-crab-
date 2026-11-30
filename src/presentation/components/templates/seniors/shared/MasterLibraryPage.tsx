"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Library, Loader2, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { formatDate } from "@/shared/lib/format-date";
import { masterActionError, type MasterStatus } from "@/shared/lib/master-library";

export type MasterBlockDto = { contentType: string; title: string; body: string };
export type MasterItem = {
  id: string;
  subjectName: string;
  gradeLabel: string;
  chapterName: string;
  title: string;
  learningObjective: string;
  teacherExplanation: string;
  keywords: string[];
  markingScheme: string;
  answerFormat: string;
  revisionChecklist: string[];
  blocks: MasterBlockDto[];
  status: MasterStatus;
  authorId: string;
  authorName: string;
  authorRole: string;
  reviewNote: string;
  reviewedByName: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  updatedAt: string;
  usageCount: number;
};

export const MASTER_STATUS_STYLE: Record<MasterStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-[#F3F4F6] text-[#374151]" },
  submitted: { label: "Waiting for approval", className: "bg-[#FFFBEB] text-[#B45309]" },
  approved: { label: "Approved", className: "bg-[#ECFDF5] text-[#047857]" },
  rejected: { label: "Changes requested", className: "bg-[#FEF2F2] text-[#B91C1C]" },
};

const BLOCK_TYPES = [
  { id: "notes", label: "Notes" },
  { id: "practice_question", label: "Practice question" },
  { id: "revision_note", label: "Revision note" },
  { id: "model_answer", label: "Model answer" },
  { id: "misconception", label: "Common misconception" },
];

const INPUT =
  "w-full rounded-xl border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#C1121F] focus:outline-none";
const BTN =
  "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60";
const PRIMARY =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--sp-brand,#C1121F)] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60";

export function masterApiUrl(tenant: string, role: "teacher" | "school-admin", query = "") {
  const qs = new URLSearchParams(query);
  if (role === "school-admin") qs.set("as", "admin");
  const s = qs.toString();
  return `/api/tenants/${encodeURIComponent(tenant)}/seniors/master-library${s ? `?${s}` : ""}`;
}

type Draft = {
  id?: string;
  subjectName: string;
  gradeLabel: string;
  chapterName: string;
  title: string;
  learningObjective: string;
  teacherExplanation: string;
  keywords: string;
  markingScheme: string;
  answerFormat: string;
  revisionChecklist: string;
  blocks: MasterBlockDto[];
};

const EMPTY: Draft = {
  subjectName: "",
  gradeLabel: "",
  chapterName: "",
  title: "",
  learningObjective: "",
  teacherExplanation: "",
  keywords: "",
  markingScheme: "",
  answerFormat: "",
  revisionChecklist: "",
  blocks: [],
};

function toDraft(item: MasterItem): Draft {
  return {
    id: item.id,
    subjectName: item.subjectName,
    gradeLabel: item.gradeLabel,
    chapterName: item.chapterName,
    title: item.title,
    learningObjective: item.learningObjective,
    teacherExplanation: item.teacherExplanation,
    keywords: item.keywords.join(", "),
    markingScheme: item.markingScheme,
    answerFormat: item.answerFormat,
    revisionChecklist: item.revisionChecklist.join("\n"),
    blocks: item.blocks,
  };
}

/** Plain text typed into a textarea becomes paragraphs; HTML is kept as is. */
function textToHtml(text: string) {
  if (!text.trim() || /<[a-z][\s\S]*>/i.test(text)) return text;
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function stripHtml(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * School-wide master content library (teachers and school admins).
 * Authors write drafts and submit them; the school admin approves or requests
 * changes; approved items can be used in any class from Topic Studio.
 */
export function MasterLibraryPage({ role }: { role: "teacher" | "school-admin" }) {
  const ctx = useSeniorsSite();
  const isAdmin = role === "school-admin";
  const [items, setItems] = useState<MasterItem[]>([]);
  const [actorId, setActorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [setupRequired, setSetupRequired] = useState(false);
  const [filter, setFilter] = useState<"all" | MasterStatus | "mine">(isAdmin ? "submitted" : "approved");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Draft | null>(null);
  const [viewing, setViewing] = useState<MasterItem | null>(null);
  const [rejecting, setRejecting] = useState<{ id: string; note: string } | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    if (!ctx.tenant) return;
    setLoading(true);
    try {
      const res = await fetch(masterApiUrl(ctx.tenant, role), { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as {
        items?: MasterItem[];
        actor?: { id: string };
        error?: string;
        setupRequired?: boolean;
      };
      if (!res.ok) {
        setSetupRequired(Boolean(json.setupRequired));
        throw new Error(json.error || "Could not load the master library");
      }
      setItems(json.items ?? []);
      setActorId(json.actor?.id ?? "");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the master library");
    } finally {
      setLoading(false);
    }
  }, [ctx.tenant, role]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function post(payload: Record<string, unknown>, key: string) {
    setBusy(key);
    setError("");
    try {
      const res = await fetch(masterApiUrl(ctx.tenant, role), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; item?: MasterItem };
      if (!res.ok) throw new Error(json.error || "Request failed");
      await load();
      return json;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      return null;
    } finally {
      setBusy("");
    }
  }

  async function save(submitAfter: boolean) {
    if (!editing) return;
    const payload = {
      action: editing.id ? "update" : "create",
      id: editing.id,
      subjectName: editing.subjectName,
      gradeLabel: editing.gradeLabel,
      chapterName: editing.chapterName,
      title: editing.title,
      learningObjective: editing.learningObjective,
      teacherExplanation: textToHtml(editing.teacherExplanation),
      keywords: editing.keywords,
      markingScheme: editing.markingScheme,
      answerFormat: editing.answerFormat,
      revisionChecklist: editing.revisionChecklist,
      blocks: editing.blocks.map((b) => ({ ...b, body: textToHtml(b.body) })),
    };
    const json = await post(payload, "save");
    if (!json?.item) return;
    if (submitAfter) await post({ action: "submit", id: json.item.id }, "save");
    setEditing(null);
  }

  const actor = { id: actorId, role };
  const can = (action: Parameters<typeof masterActionError>[0], item: MasterItem) =>
    masterActionError(action, item, actor) === null;

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: items.length, mine: 0 };
    for (const i of items) {
      c[i.status] = (c[i.status] ?? 0) + 1;
      if (i.authorId === actorId) c.mine += 1;
    }
    return c;
  }, [items, actorId]);

  const visible = items.filter((i) => {
    if (filter === "mine" ? i.authorId !== actorId : filter !== "all" && i.status !== filter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return [i.title, i.subjectName, i.chapterName, i.gradeLabel, i.authorName].some((v) =>
      v.toLowerCase().includes(q),
    );
  });

  const tabs: { id: typeof filter; label: string }[] = isAdmin
    ? [
        { id: "submitted", label: "Waiting for approval" },
        { id: "approved", label: "Approved" },
        { id: "draft", label: "Drafts" },
        { id: "rejected", label: "Changes requested" },
        { id: "all", label: "All" },
      ]
    : [
        { id: "approved", label: "Approved library" },
        { id: "mine", label: "My submissions" },
        { id: "all", label: "All I can see" },
      ];

  if (setupRequired) {
    return (
      <SeniorsEmptyState
        title="Master library is not set up yet"
        description="Apply the master library migration to the database, then reload this page."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-[#6B7280]">
          School-wide topic content that is not tied to one class.{" "}
          {isAdmin
            ? "Review submissions from teachers. Approved content can be used by any class from Topic Studio."
            : "Write a master topic and submit it for approval. Once approved, any class can use it from Topic Studio."}
        </p>
        <button type="button" className={PRIMARY} onClick={() => setEditing({ ...EMPTY })}>
          <Plus className="h-4 w-4" /> New master topic
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
              filter === t.id
                ? "border-[#111111] bg-[#111111] text-white"
                : "border-[#E5E5E5] bg-white text-[#374151] hover:bg-[#F3F3F0]"
            }`}
          >
            {t.label} <span className="opacity-70">{counts[t.id] ?? 0}</span>
          </button>
        ))}
        <input
          className={`${INPUT} ml-auto max-w-xs`}
          placeholder="Search title, subject or author"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search master library"
        />
      </div>

      {error ? (
        <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">{error}</p>
      ) : null}

      {loading && items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : visible.length === 0 ? (
        <SeniorsEmptyState
          title="Nothing here yet"
          description={
            isAdmin
              ? "Submitted master topics appear here for your approval."
              : "Create a master topic, or save one from Topic Studio with Save to Master Library."
          }
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((item) => {
            const style = MASTER_STATUS_STYLE[item.status];
            return (
              <li key={item.id} className="rounded-2xl border border-[#E5E5E5] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#4338CA]">
                        <Library className="h-3 w-3" /> Master
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.className}`}>
                        {style.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewing(item)}
                      className="mt-1.5 block text-left text-sm font-semibold text-[#111827] hover:underline"
                    >
                      {item.title}
                    </button>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      {[item.subjectName, item.gradeLabel, item.chapterName].filter(Boolean).join(" · ")}
                      {" · "}by {item.authorName || "Unknown"} · updated {formatDate(item.updatedAt)}
                      {item.usageCount > 0 ? ` · used in ${item.usageCount} class topic${item.usageCount === 1 ? "" : "s"}` : ""}
                    </p>
                    {item.reviewNote ? (
                      <p className="mt-1 text-xs text-[#B45309]">
                        Review note{item.reviewedByName ? ` from ${item.reviewedByName}` : ""}: {item.reviewNote}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {can("edit", item) ? (
                      <button type="button" className={BTN} onClick={() => setEditing(toDraft(item))}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    ) : null}
                    {can("submit", item) ? (
                      <button
                        type="button"
                        className={BTN}
                        disabled={busy !== ""}
                        onClick={() => void post({ action: "submit", id: item.id }, item.id)}
                      >
                        <Send className="h-3.5 w-3.5" /> Submit for approval
                      </button>
                    ) : null}
                    {isAdmin && can("approve", item) ? (
                      <button
                        type="button"
                        className={`${BTN} border-[#BBF7D0] text-[#15803D]`}
                        disabled={busy !== ""}
                        onClick={() => void post({ action: "approve", id: item.id }, item.id)}
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                    ) : null}
                    {isAdmin && can("reject", item) ? (
                      <button
                        type="button"
                        className={`${BTN} text-[#B91C1C]`}
                        disabled={busy !== ""}
                        onClick={() => setRejecting({ id: item.id, note: "" })}
                      >
                        <X className="h-3.5 w-3.5" /> Request changes
                      </button>
                    ) : null}
                    {can("delete", item) ? (
                      <button
                        type="button"
                        className={`${BTN} text-[#B91C1C]`}
                        disabled={busy !== ""}
                        onClick={() => {
                          if (window.confirm(`Delete "${item.title}" from the master library?`)) {
                            void post({ action: "delete", id: item.id }, item.id);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    ) : null}
                  </div>
                </div>
                {rejecting?.id === item.id ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      className={`${INPUT} flex-1`}
                      placeholder="What should the author change?"
                      value={rejecting.note}
                      onChange={(e) => setRejecting({ id: item.id, note: e.target.value })}
                      aria-label="Review note"
                    />
                    <button
                      type="button"
                      className={PRIMARY}
                      disabled={!rejecting.note.trim() || busy !== ""}
                      onClick={async () => {
                        const ok = await post({ action: "reject", id: item.id, note: rejecting.note }, item.id);
                        if (ok) setRejecting(null);
                      }}
                    >
                      Send back
                    </button>
                    <button type="button" className={BTN} onClick={() => setRejecting(null)}>
                      Cancel
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {viewing ? <MasterPreviewModal item={viewing} onClose={() => setViewing(null)} /> : null}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="my-6 w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111111]">
                {editing.id ? "Edit master topic" : "New master topic"}
              </h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close" className="text-[#6B7280]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#374151]">
                Title
                <input className={`${INPUT} mt-1`} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Subject
                <input className={`${INPUT} mt-1`} placeholder="e.g. Science" value={editing.subjectName} onChange={(e) => setEditing({ ...editing, subjectName: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Grade (optional)
                <input className={`${INPUT} mt-1`} placeholder="e.g. Class 8" value={editing.gradeLabel} onChange={(e) => setEditing({ ...editing, gradeLabel: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Chapter (optional)
                <input className={`${INPUT} mt-1`} value={editing.chapterName} onChange={(e) => setEditing({ ...editing, chapterName: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151] sm:col-span-2">
                Learning objective
                <textarea rows={2} className={`${INPUT} mt-1`} value={editing.learningObjective} onChange={(e) => setEditing({ ...editing, learningObjective: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151] sm:col-span-2">
                Teacher explanation
                <textarea rows={6} className={`${INPUT} mt-1`} value={editing.teacherExplanation} onChange={(e) => setEditing({ ...editing, teacherExplanation: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Keywords (comma separated)
                <input className={`${INPUT} mt-1`} value={editing.keywords} onChange={(e) => setEditing({ ...editing, keywords: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Revision checklist (one per line)
                <textarea rows={3} className={`${INPUT} mt-1`} value={editing.revisionChecklist} onChange={(e) => setEditing({ ...editing, revisionChecklist: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Marking scheme
                <textarea rows={3} className={`${INPUT} mt-1`} value={editing.markingScheme} onChange={(e) => setEditing({ ...editing, markingScheme: e.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#374151]">
                Answer format
                <textarea rows={3} className={`${INPUT} mt-1`} value={editing.answerFormat} onChange={(e) => setEditing({ ...editing, answerFormat: e.target.value })} />
              </label>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111111]">Notes, practice and revision blocks</h3>
                <button
                  type="button"
                  className={BTN}
                  onClick={() =>
                    setEditing({ ...editing, blocks: [...editing.blocks, { contentType: "notes", title: "", body: "" }] })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add block
                </button>
              </div>
              <ul className="mt-2 space-y-2">
                {editing.blocks.map((b, i) => (
                  <li key={i} className="rounded-xl border border-[#E5E7EB] p-3">
                    <div className="flex flex-wrap gap-2">
                      <select
                        className={`${INPUT} w-auto`}
                        value={b.contentType}
                        aria-label="Block type"
                        onChange={(e) => {
                          const blocks = [...editing.blocks];
                          blocks[i] = { ...b, contentType: e.target.value };
                          setEditing({ ...editing, blocks });
                        }}
                      >
                        {BLOCK_TYPES.some((t) => t.id === b.contentType) ? null : (
                          <option value={b.contentType}>{b.contentType.replace(/_/g, " ")}</option>
                        )}
                        {BLOCK_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        className={`${INPUT} flex-1`}
                        placeholder="Block title"
                        value={b.title}
                        onChange={(e) => {
                          const blocks = [...editing.blocks];
                          blocks[i] = { ...b, title: e.target.value };
                          setEditing({ ...editing, blocks });
                        }}
                      />
                      <button
                        type="button"
                        className={`${BTN} text-[#B91C1C]`}
                        onClick={() => setEditing({ ...editing, blocks: editing.blocks.filter((_, j) => j !== i) })}
                        aria-label="Remove block"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      className={`${INPUT} mt-2`}
                      placeholder="Content (plain text or HTML)"
                      value={b.body}
                      onChange={(e) => {
                        const blocks = [...editing.blocks];
                        blocks[i] = { ...b, body: e.target.value };
                        setEditing({ ...editing, blocks });
                      }}
                    />
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="button" className={BTN} disabled={busy !== ""} onClick={() => void save(false)}>
                {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save draft
              </button>
              {isAdmin ? null : (
                <button type="button" className={PRIMARY} disabled={busy !== ""} onClick={() => void save(true)}>
                  Save and submit for approval
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MasterPreviewModal({
  item,
  onClose,
  footer,
}: {
  item: MasterItem;
  onClose: () => void;
  footer?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="my-6 w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111111]">{item.title}</h2>
            <p className="text-xs text-[#6B7280]">
              {[item.subjectName, item.gradeLabel, item.chapterName].filter(Boolean).join(" · ")} · by {item.authorName}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[#6B7280]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <dl className="mt-4 space-y-3 text-sm">
          {item.learningObjective ? (
            <div>
              <dt className="text-xs font-semibold text-[#6B7280]">Learning objective</dt>
              <dd className="text-[#111827]">{item.learningObjective}</dd>
            </div>
          ) : null}
          {item.teacherExplanation ? (
            <div>
              <dt className="text-xs font-semibold text-[#6B7280]">Teacher explanation</dt>
              <dd className="whitespace-pre-wrap text-[#111827]">{stripHtml(item.teacherExplanation).slice(0, 1200)}</dd>
            </div>
          ) : null}
          {item.keywords.length ? (
            <div>
              <dt className="text-xs font-semibold text-[#6B7280]">Keywords</dt>
              <dd className="text-[#111827]">{item.keywords.join(", ")}</dd>
            </div>
          ) : null}
          {item.blocks.length ? (
            <div>
              <dt className="text-xs font-semibold text-[#6B7280]">Blocks ({item.blocks.length})</dt>
              <dd>
                <ul className="mt-1 space-y-1">
                  {item.blocks.map((b, i) => (
                    <li key={i} className="text-[#111827]">
                      <span className="text-xs text-[#6B7280]">{b.contentType.replace(/_/g, " ")}:</span> {b.title || stripHtml(b.body).slice(0, 80)}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
        </dl>
        {footer ? <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}
