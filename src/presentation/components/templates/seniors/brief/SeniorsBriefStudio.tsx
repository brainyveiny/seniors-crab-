"use client";

import { useEffect, useState } from "react";
import { Eye, FilePlus2, Loader2, Pencil, Trash2 } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import {
  BRIEF_CATEGORIES,
  BRIEF_CATEGORY_LABELS,
  BRIEF_LIMITS,
  briefReadMinutes,
  type BriefCategory,
} from "@/shared/lib/seniors-brief";
import { formatDate } from "@/shared/lib/format-date";
import { BriefApiError, briefFetch, type BriefArticleDto, type BriefSummaryDto } from "./brief-client";
import { BriefArticleBody } from "./SeniorsBriefArticleView";
import { BRIEF_CATEGORY_TINT } from "./SeniorsBriefFeed";

const INPUT =
  "w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[var(--sp-brand)] focus:outline-none";
const LABEL = "mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6B7280]";
const BTN_PRIMARY =
  "inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--sp-brand)] px-4 text-sm font-semibold text-[var(--sp-on-brand)] hover:bg-[var(--sp-brand-hover)] disabled:opacity-60";
const BTN_GHOST =
  "inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60";

type Draft = {
  id: string | null;
  title: string;
  category: BriefCategory;
  summary: string;
  coverImageUrl: string;
  body: string;
  status: "draft" | "published";
};

const EMPTY: Draft = {
  id: null,
  title: "",
  category: "science",
  summary: "",
  coverImageUrl: "",
  body: "",
  status: "draft",
};

/** Teacher / school-admin authoring for Seniors Brief: create, edit, publish. */
export function SeniorsBriefStudio({ role }: { role: "teacher" | "school-admin" }) {
  const ctx = useSeniorsSite();
  const [articles, setArticles] = useState<BriefSummaryDto[] | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  function reload() {
    return briefFetch<{ articles: BriefSummaryDto[] }>(ctx.tenant, "?manage=1", role).then(
      (json) => setArticles(json.articles),
      (err: unknown) => {
        if (err instanceof BriefApiError && err.setupRequired) setSetupRequired(true);
        else setError(err instanceof Error ? err.message : "Could not load articles");
        setArticles([]);
      },
    );
  }

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    briefFetch<{ articles: BriefSummaryDto[] }>(ctx.tenant, "?manage=1", role).then(
      (json) => {
        if (!cancelled) setArticles(json.articles);
      },
      (err: unknown) => {
        if (cancelled) return;
        if (err instanceof BriefApiError && err.setupRequired) setSetupRequired(true);
        else setError(err instanceof Error ? err.message : "Could not load articles");
        setArticles([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, role]);

  async function openEditor(summary: BriefSummaryDto) {
    setError("");
    try {
      const json = await briefFetch<{ article: BriefArticleDto }>(ctx.tenant, `/${summary.id}`, role);
      const a = json.article;
      setDraft({
        id: a.id,
        title: a.title,
        category: a.category,
        summary: a.summary,
        coverImageUrl: a.coverImageUrl,
        body: a.body,
        status: a.status,
      });
      setPreview(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open article");
    }
  }

  async function save(status: "draft" | "published") {
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      const payload = {
        title: draft.title,
        category: draft.category,
        summary: draft.summary,
        coverImageUrl: draft.coverImageUrl,
        body: draft.body,
        status,
      };
      const json = draft.id
        ? await briefFetch<{ article: BriefArticleDto }>(ctx.tenant, `/${draft.id}`, role, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await briefFetch<{ article: BriefArticleDto }>(ctx.tenant, "", role, {
            method: "POST",
            body: JSON.stringify(payload),
          });
      setDraft({ ...draft, id: json.article.id, status: json.article.status });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setSaving(true);
    setError("");
    try {
      await briefFetch(ctx.tenant, `/${id}`, role, { method: "DELETE" });
      setConfirmDelete(null);
      if (draft?.id === id) setDraft(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setSaving(false);
    }
  }

  if (setupRequired) {
    return (
      <SeniorsEmptyState
        title="Seniors Brief is not set up yet"
        description="The database table for Brief articles hasn't been created. Ask your platform team to apply the Seniors Brief migration."
      />
    );
  }

  if (draft) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className={BTN_GHOST} onClick={() => setDraft(null)}>
            ← All articles
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BTN_GHOST} onClick={() => setPreview(!preview)}>
              {preview ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {preview ? "Edit" : "Preview"}
            </button>
            {draft.status === "published" ? (
              <>
                <button type="button" className={BTN_GHOST} disabled={saving} onClick={() => save("draft")}>
                  Unpublish
                </button>
                <button type="button" className={BTN_PRIMARY} disabled={saving} onClick={() => save("published")}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save changes
                </button>
              </>
            ) : (
              <>
                <button type="button" className={BTN_GHOST} disabled={saving} onClick={() => save("draft")}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save draft
                </button>
                <button type="button" className={BTN_PRIMARY} disabled={saving} onClick={() => save("published")}>
                  Publish to students
                </button>
              </>
            )}
          </div>
        </div>
        {error ? <p className="text-sm text-[#B91C1C]">{error}</p> : null}
        <p className="text-xs text-[#6B7280]">
          {draft.status === "published" ? "Published — students can read this." : "Draft — only teachers and admins can see it."}
          {" · "}
          {briefReadMinutes(draft.body)} min read
        </p>

        {preview ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <BriefArticleBody
              article={{
                ...draft,
                readMinutes: briefReadMinutes(draft.body),
                authorName: "",
                publishedAt: null,
              }}
            />
          </div>
        ) : (
          <div className="grid gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <label className="block">
              <span className={LABEL}>Title</span>
              <input
                className={INPUT}
                value={draft.title}
                maxLength={BRIEF_LIMITS.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Why the sky is blue"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>Category</span>
                <select
                  className={INPUT}
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as BriefCategory })}
                >
                  {BRIEF_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {BRIEF_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={LABEL}>Cover image link (optional)</span>
                <input
                  className={INPUT}
                  value={draft.coverImageUrl}
                  onChange={(e) => setDraft({ ...draft, coverImageUrl: e.target.value })}
                  placeholder="https://…"
                />
              </label>
            </div>
            <label className="block">
              <span className={LABEL}>Summary</span>
              <textarea
                className={`${INPUT} min-h-[72px]`}
                value={draft.summary}
                maxLength={BRIEF_LIMITS.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder="One or two sentences shown on the feed card."
              />
            </label>
            <label className="block">
              <span className={LABEL}>Article</span>
              <textarea
                className={`${INPUT} min-h-[320px] font-[inherit] leading-6`}
                value={draft.body}
                maxLength={BRIEF_LIMITS.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                placeholder={"Write in short paragraphs.\n\n## A heading\n\n- A bullet point\n- Another one"}
              />
              <span className="mt-1 block text-xs text-[#9CA3AF]">
                Leave a blank line between paragraphs. Start a line with “## ” for a heading or “- ” for a bullet.
              </span>
            </label>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#6B7280]">
          Short editorial reads for students in Science, Tech, History and Global Affairs.
        </p>
        <button
          type="button"
          className={BTN_PRIMARY}
          onClick={() => {
            setDraft({ ...EMPTY });
            setPreview(false);
          }}
        >
          <FilePlus2 className="h-4 w-4" /> New article
        </button>
      </div>
      {error ? <p className="text-sm text-[#B91C1C]">{error}</p> : null}
      {articles === null ? (
        <div className="h-40 animate-pulse rounded-2xl bg-[#F4F4F5]" aria-busy="true" />
      ) : articles.length === 0 ? (
        <SeniorsEmptyState
          title="No Brief articles yet"
          description="Write your first short read. Students see it once you publish."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F9FAFB] text-xs uppercase tracking-wide text-[#6B7280]">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id} className="border-t border-[#E5E7EB]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#111827]">{a.title}</p>
                    <p className="text-xs text-[#6B7280]">
                      {a.authorName || "—"} · {a.readMinutes} min read
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BRIEF_CATEGORY_TINT[a.category] ?? ""}`}>
                      {BRIEF_CATEGORY_LABELS[a.category]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        a.status === "published" ? "bg-[#ECFDF3] text-[#15803D]" : "bg-[#F4F4F5] text-[#52525B]"
                      }`}
                    >
                      {a.status === "published" ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#4B5563]">{formatDate(a.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button type="button" className={BTN_GHOST} onClick={() => openEditor(a)}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      {confirmDelete === a.id ? (
                        <>
                          <button
                            type="button"
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3 text-sm font-semibold text-white disabled:opacity-60"
                            disabled={saving}
                            onClick={() => remove(a.id)}
                          >
                            Confirm delete
                          </button>
                          <button type="button" className={BTN_GHOST} onClick={() => setConfirmDelete(null)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={BTN_GHOST}
                          aria-label={`Delete ${a.title}`}
                          onClick={() => setConfirmDelete(a.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
