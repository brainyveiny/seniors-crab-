"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Clock, Newspaper, Search, Sparkles } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  StudentEmptyState,
  StudentLiftCard,
  StudentPageHero,
} from "@/presentation/components/templates/seniors/student/StudentPageChrome";
import { SeniorsTabBar } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { BRIEF_CATEGORIES, BRIEF_CATEGORY_LABELS } from "@/shared/lib/seniors-brief";
import { BriefApiError, briefFetch, type BriefSummaryDto } from "./brief-client";
import styles from "./brief-notes.module.css";

export const BRIEF_CATEGORY_TINT: Record<string, string> = {
  headlines: "bg-rose-50 text-rose-700 border border-rose-200",
  city: "bg-sky-50 text-sky-700 border border-sky-200",
  district: "bg-cyan-50 text-cyan-700 border border-cyan-200",
  state: "bg-amber-50 text-amber-800 border border-amber-200",
  national: "bg-orange-50 text-orange-700 border border-orange-200",
  international: "bg-indigo-50 text-indigo-700 border border-indigo-200",
  "current-affairs": "bg-violet-50 text-violet-700 border border-violet-200",
  social: "bg-pink-50 text-pink-700 border border-pink-200",
  weather: "bg-teal-50 text-teal-700 border border-teal-200",
  science: "bg-[#DCFCE7] text-[#15803D] border border-emerald-200",
  tech: "bg-[#DBEAFE] text-[#1D4ED8] border border-blue-200",
  "things-to-know": "bg-lime-50 text-lime-800 border border-lime-200",
  history: "bg-[#FEF3C7] text-[#B45309] border border-amber-200",
  "global-affairs": "bg-[#EDE9FE] text-[#6D28D9] border border-purple-200",
};

type FeedState =
  | { tenant: string; articles: BriefSummaryDto[] }
  | { tenant: string; error: "setup" | "unavailable" };

const PAGE_SIZE = 9;

/** Student-curated newspaper & magazine feed organized across city, state, national, world, and learning desks. */
export function SeniorsBriefFeed() {
  const ctx = useSeniorsSite();
  const [result, setResult] = useState<FeedState | null>(null);
  const [category, setCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [retry, setRetry] = useState(0);

  const current = result?.tenant === ctx.tenant ? result : null;
  const articles = current && "articles" in current ? current.articles : [];

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((article) => {
      const catMatch = category === "all" || article.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        article.title.toLowerCase().includes(q) ||
        article.summary.toLowerCase().includes(q) ||
        (BRIEF_CATEGORY_LABELS[article.category] ?? "").toLowerCase().includes(q)
      );
    });
  }, [articles, category, searchQuery]);

  const leadArticle =
    category === "all" && !searchQuery.trim()
      ? visible.find((a) => a.category === "headlines") ?? visible[0] ?? null
      : null;

  const gridArticles = leadArticle ? visible.filter((a) => a.id !== leadArticle.id) : visible;

  useEffect(() => {
    if (!ctx.tenant) return;
    const tenant = ctx.tenant;
    const request = new AbortController();
    briefFetch<{ articles: BriefSummaryDto[] }>(tenant, "", "student", { signal: request.signal })
      .then(({ articles }) => {
        if (!request.signal.aborted) setResult({ tenant, articles });
      })
      .catch((err: unknown) => {
        if (!request.signal.aborted) {
          setResult({ tenant, error: err instanceof BriefApiError && err.setupRequired ? "setup" : "unavailable" });
        }
      });
    return () => request.abort();
  }, [ctx.tenant, retry]);

  return (
    <div className="space-y-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:space-y-6">
      <StudentPageHero
        icon={Newspaper}
        title="Seniors Brief"
        subtitle="Your student newspaper & current-affairs magazine—headlines across city, district, state, national, world, weather, science, and history."
      />

      {/* Edition Banner & Search */}
      {articles.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 font-bold text-indigo-700 border border-indigo-200">
              <CalendarDays className="h-3.5 w-3.5" />
              Weekly Edition
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
              <Sparkles className="h-3 w-3 text-amber-500" />
              {articles.length} Stories · {new Set(articles.map((a) => a.category)).size} Desks
            </span>
            <span className="hidden text-slate-500 md:inline">
              Ready to scale from Weekly → Daily morning briefs
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              placeholder="Search headlines, desks..."
              aria-label="Search Seniors Brief"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:min-h-0 sm:py-1.5 sm:text-xs"
            />
          </div>
        </div>
      ) : null}

      {/* Section / Desk Tabs */}
      {articles.length > 0 ? (
        <div className="overflow-x-auto pb-1">
          <SeniorsTabBar
            tabs={[
              { id: "all", label: "All Desks" },
              ...BRIEF_CATEGORIES.filter((c) => articles.some((a) => a.category === c))
                .map((c) => ({ id: c, label: BRIEF_CATEGORY_LABELS[c] })),
            ]}
            active={category}
            onChange={(next) => { setCategory(next); setLimit(PAGE_SIZE); }}
          />
        </div>
      ) : null}

      {!current ? (
        <p role="status" className="rounded-xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 text-sm">
          Opening your school’s edition…
        </p>
      ) : "error" in current && current.error === "unavailable" ? (
        <div className="space-y-3">
          <StudentEmptyState title="Couldn’t load the Brief" description="Try loading your school’s edition again." />
          <button
            type="button"
            onClick={() => { setResult(null); setRetry((n) => n + 1); }}
            className="rounded-xl border border-[var(--sp-border,#E4E4E7)] px-4 py-2 text-sm font-semibold"
          >
            Try again
          </button>
        </div>
      ) : visible.length === 0 ? (
        <StudentEmptyState
          title={articles.length ? "No stories match this filter" : "No stories from your school yet"}
          description={articles.length ? "Try another news desk or clear your search." : "When your school publishes its first Brief, it’ll show up here."}
        />
      ) : (
        <div className="space-y-6">
          {/* Featured Lead Story */}
          {leadArticle ? (
            <section aria-label="Lead headline">
              <div className="rounded-2xl border border-slate-800/80 bg-[#0F172A] p-6 text-white shadow-sm sm:p-7">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    Lead Headline
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <Clock aria-hidden="true" className="h-3 w-3" /> {leadArticle.readMinutes} min read
                  </span>
                </div>
                <h2 className="mt-3 text-xl font-bold tracking-tight text-white sm:text-2xl">
                  {leadArticle.title}
                </h2>
                {leadArticle.summary.trim() ? (
                  <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
                    {leadArticle.summary}
                  </p>
                ) : null}
                <Link
                  href={ctx.sitePath(`student/brief/${encodeURIComponent(leadArticle.slug)}`)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                >
                  Read Lead Story <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          ) : null}

          {/* Desk Stories Grid */}
          <section aria-label="Stories by news desk" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--sp-text-strong,#18181B)]">
                {category === "all"
                  ? "All News Desks & Features"
                  : BRIEF_CATEGORY_LABELS[category as keyof typeof BRIEF_CATEGORY_LABELS] ?? "Stories"}
              </h2>
              <span className="text-xs text-[var(--sp-muted,#71717A)]">
                {gridArticles.length} {gridArticles.length === 1 ? "story" : "stories"}
              </span>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {gridArticles.slice(0, limit).map((article) => (
                <li key={article.id}>
                  <StudentLiftCard className="flex h-full flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BRIEF_CATEGORY_TINT[article.category] ?? ""}`}>
                        {BRIEF_CATEGORY_LABELS[article.category] ?? article.category}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--sp-muted,#71717A)]">
                        <Clock aria-hidden="true" className="h-3 w-3" /> {article.readMinutes} min read
                      </span>
                    </div>
                    <h3 className="text-base font-semibold leading-snug text-[var(--sp-text-strong,#18181B)]">{article.title}</h3>
                    {article.summary.trim() ? <p className={styles.note}>{article.summary}</p> : null}
                    <Link
                      href={ctx.sitePath(`student/brief/${encodeURIComponent(article.slug)}`)}
                      className="mt-auto inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-[var(--sp-accent,#2563EB)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
                      aria-label={`Read the full story: ${article.title}`}
                    >
                      Read the full story <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  </StudentLiftCard>
                </li>
              ))}
            </ul>
            {gridArticles.length > limit ? (
              <button
                type="button"
                onClick={() => setLimit((n) => n + PAGE_SIZE)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] px-4 py-2 text-sm font-semibold transition hover:bg-slate-50 sm:w-auto"
              >
                Show more stories
              </button>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
