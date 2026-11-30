"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Clock } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { StudentEmptyState } from "@/presentation/components/templates/seniors/student/StudentPageChrome";
import { BRIEF_CATEGORY_LABELS, parseBriefBody } from "@/shared/lib/seniors-brief";
import { formatDate } from "@/shared/lib/format-date";
import { BriefApiError, briefFetch, type BriefArticleDto, type BriefRole } from "./brief-client";
import { BRIEF_CATEGORY_TINT } from "./SeniorsBriefFeed";

export function BriefArticleBody({ article }: { article: Pick<BriefArticleDto, "title" | "category" | "summary" | "body" | "readMinutes" | "authorName" | "publishedAt" | "coverImageUrl"> }) {
  const blocks = parseBriefBody(article.body);
  return (
    <article className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2.5 py-0.5 font-semibold ${BRIEF_CATEGORY_TINT[article.category] ?? ""}`}>
          {BRIEF_CATEGORY_LABELS[article.category]}
        </span>
        <span className="inline-flex items-center gap-1 text-[var(--sp-muted,#71717A)]">
          <Clock className="h-3 w-3" /> {article.readMinutes} min read
        </span>
      </div>
      <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-[var(--sp-text-strong,#18181B)] sm:text-3xl">
        {article.title}
      </h1>
      {article.summary ? (
        <p className="mt-3 text-base text-[var(--sp-muted,#71717A)]">{article.summary}</p>
      ) : null}
      <p className="mt-3 text-xs text-[var(--sp-muted-2,#A1A1AA)]">
        {[article.authorName, article.publishedAt ? formatDate(article.publishedAt) : "Draft"].filter(Boolean).join(" · ")}
      </p>
      {article.coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={article.coverImageUrl} alt="" className="mt-5 max-h-80 w-full rounded-2xl object-cover" />
      ) : null}
      <div className="mt-6 space-y-4 text-[15px] leading-7 text-[var(--sp-text,#1F2937)]">
        {blocks.map((block, i) =>
          block.type === "heading" ? (
            <h2 key={i} className="pt-2 text-lg font-semibold text-[var(--sp-text-strong,#18181B)]">
              {block.text}
            </h2>
          ) : block.type === "list" ? (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {block.items.map((item, j) => (
                <li key={j}>{item}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{block.text}</p>
          ),
        )}
      </div>
    </article>
  );
}

/** Student article page. */
export function SeniorsBriefArticleView({ articleSlug, role = "student" }: { articleSlug: string; role?: BriefRole }) {
  const ctx = useSeniorsSite();
  const [article, setArticle] = useState<BriefArticleDto | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "setup" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ctx.tenant || !articleSlug) return;
    let cancelled = false;
    briefFetch<{ article: BriefArticleDto }>(ctx.tenant, `/${encodeURIComponent(articleSlug)}`, role)
      .then((json) => {
        if (cancelled) return;
        setArticle(json.article);
        setState("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof BriefApiError && err.setupRequired) setState("setup");
        else if (err instanceof BriefApiError && err.status === 404) setState("missing");
        else {
          setError(err instanceof Error ? err.message : "Could not load this article");
          setState("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, articleSlug, role]);

  return (
    <div className="space-y-6">
      <Link
        href={ctx.sitePath("student/brief")}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--sp-muted,#71717A)] hover:text-[var(--sp-text-strong,#18181B)]"
      >
        <ArrowLeft className="h-4 w-4" /> All Brief articles
      </Link>
      {state === "loading" ? (
        <div className="mx-auto h-64 max-w-2xl animate-pulse rounded-2xl bg-[var(--sp-surface-3,#f4f4f5)]" aria-busy="true" />
      ) : state === "ready" && article ? (
        <BriefArticleBody article={article} />
      ) : state === "setup" ? (
        <StudentEmptyState title="Seniors Brief is coming soon" description="Your school hasn't switched on the Brief yet." />
      ) : state === "missing" ? (
        <StudentEmptyState title="Article not found" description="It may have been unpublished or removed." />
      ) : (
        <StudentEmptyState title="Could not load this article" description={error} />
      )}
    </div>
  );
}
