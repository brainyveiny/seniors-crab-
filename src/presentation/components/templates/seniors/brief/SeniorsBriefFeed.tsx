"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  StudentEmptyState,
  StudentLiftCard,
  StudentPageHero,
} from "@/presentation/components/templates/seniors/student/StudentPageChrome";
import { SeniorsTabBar } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { BRIEF_CATEGORIES, BRIEF_CATEGORY_LABELS } from "@/shared/lib/seniors-brief";
import { formatDate } from "@/shared/lib/format-date";
import { briefFetch, type BriefSummaryDto } from "./brief-client";

export const BRIEF_CATEGORY_TINT: Record<string, string> = {
  science: "bg-[#DCFCE7] text-[#15803D]",
  tech: "bg-[#DBEAFE] text-[#1D4ED8]",
  history: "bg-[#FEF3C7] text-[#B45309]",
  "global-affairs": "bg-[#EDE9FE] text-[#6D28D9]",
};

const CATEGORY_GRADIENT: Record<string, string> = {
  science: "from-emerald-600 via-teal-600 to-cyan-700",
  tech: "from-blue-600 via-indigo-600 to-violet-700",
  history: "from-amber-600 via-orange-600 to-rose-700",
  "global-affairs": "from-violet-600 via-purple-600 to-indigo-800",
};

type LiveNewsItem = {
  id: string;
  title: string;
  summary: string;
  imageUrl: string;
  link: string;
  source: string;
  publishedAt: string;
  category: string;
};

/** Student Seniors Brief: Live genuine news wire on top + aesthetic clickable news & school cards below. */
export function SeniorsBriefFeed() {
  const ctx = useSeniorsSite();
  const [articles, setArticles] = useState<BriefSummaryDto[] | null>(null);
  const [category, setCategory] = useState("all");
  const [liveNews, setLiveNews] = useState<LiveNewsItem[]>([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveOffline, setLiveOffline] = useState(false);
  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    setLiveLoading(true);
    fetch(
      `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/brief/live-news?category=${encodeURIComponent(category)}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { items?: LiveNewsItem[]; offline?: boolean } | null) => {
        if (cancelled) return;
        setLiveNews(json?.items ?? []);
        setLiveOffline(Boolean(json?.offline));
      })
      .catch(() => {
        if (!cancelled) {
          setLiveNews([]);
          setLiveOffline(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, category, liveTick]);

  useEffect(() => {
    const id = window.setInterval(() => setLiveTick((t) => t + 1), 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    briefFetch<{ articles: BriefSummaryDto[] }>(ctx.tenant, "", "student")
      .then((json) => {
        if (!cancelled) setArticles(json.articles);
      })
      .catch(() => {
        if (!cancelled) setArticles([]);
      });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant]);

  const schoolVisible = useMemo(
    () => (articles ?? []).filter((a) => category === "all" || a.category === category),
    [articles, category],
  );

  const cardItems = liveNews;

  return (
    <div className="space-y-6">
      <StudentPageHero
        icon={Newspaper}
        title="Seniors Brief"
        subtitle="Live world & science headlines with short, distraction-free cards—click any story to read more."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SeniorsTabBar
          tabs={[
            { id: "all", label: "All" },
            ...BRIEF_CATEGORIES.map((c) => ({ id: c, label: BRIEF_CATEGORY_LABELS[c] })),
          ]}
          active={category}
          onChange={setCategory}
        />
        <button
          type="button"
          onClick={() => setLiveTick((t) => t + 1)}
          disabled={liveLoading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#18181B] transition hover:bg-[#F4F4F5] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${liveLoading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Magazine Grid of Live News Cards */}
      {liveLoading && cardItems.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-[var(--sp-surface-3,#f4f4f5)]" />
          ))}
        </div>
      ) : liveOffline || cardItems.length === 0 ? (
        <StudentEmptyState
          title="Live news feed unavailable"
          description="Could not reach external news feeds right now. Try refreshing in a moment."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cardItems.map((item) => {
            const catLabel =
              BRIEF_CATEGORY_LABELS[item.category as keyof typeof BRIEF_CATEGORY_LABELS] ?? "Brief";
            const grad = CATEGORY_GRADIENT[item.category] ?? "from-slate-700 to-slate-900";
            return (
              <li key={item.id}>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block h-full"
                >
                  <StudentLiftCard className="flex h-full flex-col overflow-hidden p-0">
                    {item.imageUrl ? (
                      <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrl}
                          alt=""
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                          loading="lazy"
                        />
                        <span
                          className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-xs ${BRIEF_CATEGORY_TINT[item.category] ?? "bg-white text-slate-800"}`}
                        >
                          {catLabel}
                        </span>
                      </div>
                    ) : (
                      <div
                        className={`relative flex h-32 w-full items-end bg-gradient-to-br ${grad} p-4`}
                      >
                        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-slate-900">
                          {catLabel}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-1 flex-col gap-2.5 p-4">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sp-muted,#71717A)]">
                        <span className="font-semibold text-[#18181B]">{item.source}</span>
                        <span>{formatDate(item.publishedAt)}</span>
                      </div>

                      <h3 className="line-clamp-2 text-base font-bold leading-snug text-[var(--sp-text-strong,#18181B)] group-hover:text-[#2563EB]">
                        {item.title}
                      </h3>

                      {item.summary ? (
                        <p className="line-clamp-3 text-xs leading-relaxed text-[var(--sp-muted,#71717A)]">
                          {item.summary}
                        </p>
                      ) : null}

                      <div className="mt-auto flex items-center justify-between border-t border-[#F4F4F5] pt-2.5 text-xs font-semibold text-[#2563EB]">
                        <span>Read full story</span>
                        <ExternalLink className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </StudentLiftCard>
                </a>
              </li>
            );
          })}
        </ul>
      )}

      {/* 3. School-Curated Brief Articles (when published by teachers) */}
      {schoolVisible.length > 0 ? (
        <section className="space-y-3 pt-2">
          <h2 className="text-sm font-bold text-[#18181B]">Picked by Your School</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {schoolVisible.map((a) => (
              <li key={a.id}>
                <Link href={ctx.sitePath(`student/brief/${a.slug}`)} className="block h-full">
                  <StudentLiftCard className="flex h-full flex-col gap-3">
                    {a.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={a.coverImageUrl}
                        alt=""
                        className="h-36 w-full rounded-xl object-cover"
                        loading="lazy"
                      />
                    ) : null}
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${BRIEF_CATEGORY_TINT[a.category] ?? ""}`}
                      >
                        {BRIEF_CATEGORY_LABELS[a.category]}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--sp-muted,#71717A)]">
                        <Clock className="h-3 w-3" /> {a.readMinutes} min read
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold leading-snug text-[var(--sp-text-strong,#18181B)]">
                      {a.title}
                    </h3>
                    {a.summary ? (
                      <p className="line-clamp-3 text-sm text-[var(--sp-muted,#71717A)]">
                        {a.summary}
                      </p>
                    ) : null}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-[var(--sp-muted-2,#A1A1AA)]">
                        {[a.authorName, a.publishedAt ? formatDate(a.publishedAt) : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#2563EB]">
                        Read more
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </StudentLiftCard>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
