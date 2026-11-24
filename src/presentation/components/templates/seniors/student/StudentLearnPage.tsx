"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronRight,
  Clock,
  FileText,
  FlaskConical,
  Globe2,
  Languages,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import type {
  SeniorsChapterSummary,
  SeniorsSubjectSummary,
  SeniorsTopicSummary,
} from "@/domain/seniors/types";
import { StudentHeaderActions } from "@/presentation/components/templates/seniors/student/StudentHeaderActions";
import { pingSeniorsGamification } from "@/presentation/components/templates/seniors/gamification/ping-seniors-gamification";
import {
  evictSeniorsCachedUrls,
  prefetchStudentTopic,
} from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";

export type StudentLearnMeta = {
  fullName: string;
  className: string;
  sectionName: string;
  board: string;
  academicYear: string;
};

interface EnrichedTopicItem {
  topic: SeniorsTopicSummary;
  subject: SeniorsSubjectSummary;
  chapter: SeniorsChapterSummary;
}

function getSubjectBadge(name: string): { bg: string; text: string; border: string } {
  const norm = name.toLowerCase();
  if (norm.includes("math")) return { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" };
  if (norm.includes("phys")) return { bg: "bg-sky-50", text: "text-sky-700", border: "border-sky-200" };
  if (norm.includes("chem")) return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" };
  if (norm.includes("bio")) return { bg: "bg-teal-50", text: "text-teal-700", border: "border-teal-200" };
  if (norm.includes("eng") || norm.includes("lit") || norm.includes("lang")) return { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" };
  if (norm.includes("comp") || norm.includes("cs")) return { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" };
  if (norm.includes("art")) return { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200" };
  if (norm.includes("hist") || norm.includes("geo") || norm.includes("social")) return { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" };
  return { bg: "bg-slate-50", text: "text-slate-700", border: "border-slate-200" };
}

function subjectVisual(name: string) {
  const n = name.toLowerCase();
  if (n.includes("math")) return { Icon: Calculator, color: "text-indigo-600 bg-indigo-50 border-indigo-100" };
  if (n.includes("science") || n.includes("chem") || n.includes("bio") || n.includes("phy")) {
    return { Icon: FlaskConical, color: "text-emerald-600 bg-emerald-50 border-emerald-100" };
  }
  if (n.includes("english") || n.includes("hindi") || n.includes("language")) {
    return { Icon: Languages, color: "text-amber-600 bg-amber-50 border-amber-100" };
  }
  return { Icon: Globe2, color: "text-sky-600 bg-sky-50 border-sky-100" };
}

/* ─────────────────────────────────────────────────────────────
   TOPIC CARD COMPONENT
───────────────────────────────────────────────────────────── */
function TopicCard({
  item,
  ctx,
  onWarm,
  isStarred = false,
  isStarPending = false,
  onToggleStar,
  recommendationLabel,
}: {
  item: EnrichedTopicItem;
  ctx: SiteContext;
  onWarm: (slug: string) => void;
  isStarred?: boolean;
  isStarPending?: boolean;
  onToggleStar?: (topicId: string, e: React.MouseEvent) => void;
  recommendationLabel?: "Continue Learning" | "Recently Visited" | "Starred" | null;
}) {
  const { topic, subject, chapter } = item;
  const badge = getSubjectBadge(subject.name);

  const isCompleted = topic.progressPercent >= 100;
  const isInProgress = topic.progressPercent > 0 && topic.progressPercent < 100;

  return (
    <Link
      href={ctx.sitePath(`student/learn/${topic.slug}`)}
      onMouseEnter={() => onWarm(topic.slug)}
      onTouchStart={() => onWarm(topic.slug)}
      onFocus={() => onWarm(topic.slug)}
      className="group relative flex w-60 shrink-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:w-64 md:w-72"
    >
      <div className="space-y-2">
        {/* Subject tag and Topic number + High-affordance Star Button */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
          >
            {subject.name}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              Topic {topic.number}
            </span>
            {onToggleStar && (
              <button
                type="button"
                onClick={(e) => onToggleStar(topic.id, e)}
                disabled={isStarPending}
                aria-label={
                  isStarPending
                    ? "Updating bookmark…"
                    : isStarred
                      ? "Remove star from topic"
                      : "Star this topic"
                }
                title={
                  isStarPending
                    ? "Saving bookmark…"
                    : isStarred
                      ? "Starred — Click to remove star"
                      : "Star this topic for quick revision"
                }
                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-lg border transition ${isStarPending ? "opacity-50 cursor-wait" : ""
                  } ${isStarred
                    ? "border-amber-300 bg-amber-50 text-amber-500 shadow-2xs hover:bg-amber-100 hover:border-amber-400"
                    : "border-slate-200 bg-slate-50/90 text-slate-400 shadow-2xs hover:border-amber-300 hover:bg-amber-50/70 hover:text-amber-500"
                  }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${isStarred ? "fill-amber-400 text-amber-500" : "text-slate-400"
                    }`}
                />
              </button>
            )}
          </div>
        </div>

        {/* Contextual Recommendation Reason Badge */}
        {recommendationLabel && (
          <div className="pt-0.5">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${recommendationLabel === "Continue Learning"
                ? "border-blue-200 bg-blue-50 text-blue-700"
                : recommendationLabel === "Recently Visited"
                  ? "border-purple-200 bg-purple-50 text-purple-700"
                  : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
            >
              {recommendationLabel === "Continue Learning" && (
                <Play className="h-2.5 w-2.5 fill-current text-blue-600" />
              )}
              {recommendationLabel === "Recently Visited" && (
                <Clock className="h-2.5 w-2.5 text-purple-600" />
              )}
              {recommendationLabel === "Starred" && (
                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-500" />
              )}
              <span>{recommendationLabel}</span>
            </span>
          </div>
        )}

        {/* Title */}
        <h4 className="line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-blue-600">
          {topic.title}
        </h4>

        {/* Chapter context */}
        <p className="line-clamp-1 text-xs text-slate-500">
          Ch {chapter.number}: {chapter.name}
        </p>

        {/* Feature badges (Notes, Syllabus) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-medium text-slate-500">
          {topic.hasNotes && (
            <span className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5">
              <FileText className="h-3 w-3 text-slate-400" /> Notes
            </span>
          )}
          {topic.contentStatus === "complete" && (
            <span className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5">
              <Sparkles className="h-3 w-3 text-emerald-500" /> Syllabus
            </span>
          )}
        </div>
      </div>

      {/* Progress Footer */}
      <div className="mt-4 border-t border-slate-100 pt-3">
        {isInProgress ? (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-500">
              <span className="text-blue-700">In Progress</span>
              <span className="text-blue-600 font-bold">{topic.progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${topic.progressPercent}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs">
            <span
              className={`font-semibold ${isCompleted ? "text-emerald-600" : "text-slate-400"
                }`}
            >
              {isCompleted ? (
                <span className="inline-flex items-center gap-1">
                  <Check className="h-3 w-3 stroke-[3]" /> Completed
                </span>
              ) : (
                "Not started"
              )}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-slate-800 group-hover:text-blue-600">
              {isCompleted ? "Review" : "Start"}{" "}
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}

/* ─────────────────────────────────────────────────────────────
   SHELF CONTAINER COMPONENT
───────────────────────────────────────────────────────────── */
function Shelf({
  id,
  title,
  subtitle,
  children,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="space-y-3 scroll-mt-6">
      <div className="flex items-baseline justify-between px-1">
        <div>
          <h3 className="text-lg font-black tracking-tight text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-3 pt-1 scrollbar-thin scrollbar-thumb-slate-200">
        {children}
      </div>
    </section>
  );
}

function StarredTopicsShelf({
  starredTopics,
  ctx,
  warmTopic,
  starredTopicIds,
  pendingStarTopicIds,
  handleToggleStar,
}: {
  starredTopics: EnrichedTopicItem[];
  ctx: SiteContext;
  warmTopic: (slug: string) => void;
  starredTopicIds: Set<string>;
  pendingStarTopicIds: Set<string>;
  handleToggleStar: (topicId: string, e?: React.MouseEvent) => Promise<void>;
}) {
  return (
    <section id="starred-topics-section" className="space-y-3 scroll-mt-6">
      <div className="flex items-baseline justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            <h3 className="text-lg font-black tracking-tight text-slate-900">Starred Topics</h3>
          </div>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            {starredTopics.length} {starredTopics.length === 1 ? "saved" : "saved"}
          </span>
        </div>
      </div>
      <p className="px-1 text-xs text-slate-500">
        Topics bookmarked across all subjects for quick revision and exam preparation
      </p>

      {starredTopics.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 shadow-xs">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-500">
            <Star className="h-4 w-4 text-amber-500" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-800">No starred topics yet</p>
            <p className="text-[11px] text-slate-500">
              Click the star button on any topic card to bookmark it here for quick access.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-3 pt-1 scrollbar-thin scrollbar-thumb-slate-200">
          {starredTopics.map((it) => (
            <TopicCard
              key={it.topic.id}
              item={it}
              ctx={ctx}
              onWarm={warmTopic}
              isStarred={starredTopicIds.has(it.topic.id)}
              isStarPending={pendingStarTopicIds.has(it.topic.id)}
              onToggleStar={handleToggleStar}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────────────────────── */
export function StudentLearnPage({
  ctx,
  subjects,
  student,
}: {
  ctx: SiteContext;
  subjects: SeniorsSubjectSummary[];
  student: StudentLearnMeta;
}) {
  const searchParams = useSearchParams();
  const subjectQuery = searchParams?.get("subject") || searchParams?.get("subjectId") || "";

  // Match URL query parameter to an existing subject (by ID, exact name, or substring)
  const matchedSubject = useMemo(() => {
    if (!subjectQuery) return null;
    const q = subjectQuery.trim().toLowerCase();
    return (
      subjects.find((s) => s.id === subjectQuery) ||
      subjects.find((s) => s.name.toLowerCase() === q) ||
      subjects.find((s) => s.name.toLowerCase().includes(q) || q.includes(s.name.toLowerCase())) ||
      null
    );
  }, [subjects, subjectQuery]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>(() => {
    return matchedSubject ? matchedSubject.id : "all";
  });
  const [prevSubjectQuery, setPrevSubjectQuery] = useState(subjectQuery);

  if (subjectQuery !== prevSubjectQuery) {
    setPrevSubjectQuery(subjectQuery);
    setSelectedSubjectFilter(matchedSubject ? matchedSubject.id : "all");
  }

  // Initial starred set from topics
  const initialStarredIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sub of subjects) {
      for (const ch of sub.chapters) {
        for (const t of ch.topics) {
          if (t.isStarred) ids.add(t.id);
        }
      }
    }
    return ids;
  }, [subjects]);

  const [starredTopicIds, setStarredTopicIds] = useState<Set<string>>(() => initialStarredIds);
  const [pendingStarTopicIds, setPendingStarTopicIds] = useState<Set<string>>(new Set());
  const [starError, setStarError] = useState<string | null>(null);
  const hasSyncedFromDbRef = useRef(false);

  // Sync latest authoritative starred state directly from DB
  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    async function syncBookmarksFromDb() {
      try {
        const res = await fetch(
          `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/student/topics/star`,
          { cache: "no-store" },
        );
        if (res.ok) {
          const json = (await res.json()) as { ok?: boolean; starredTopicIds?: string[] };
          if (!cancelled && json.ok && Array.isArray(json.starredTopicIds)) {
            hasSyncedFromDbRef.current = true;
            setStarredTopicIds(new Set(json.starredTopicIds));
          }
        }
      } catch (err) {
        console.error("Failed to sync student bookmarks:", err);
      }
    }
    void syncBookmarksFromDb();
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant]);

  const handleToggleStar = useCallback(
    async (topicId: string, e?: React.MouseEvent) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (pendingStarTopicIds.has(topicId)) return;

      const isCurrentlyStarred = starredTopicIds.has(topicId);
      const nextStarred = !isCurrentlyStarred;

      // Do NOT show successful star state before the server confirms the save
      setPendingStarTopicIds((prev) => new Set(prev).add(topicId));
      setStarError(null);

      try {
        const res = await fetch(
          `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/student/topics/star`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ topicId, isStarred: nextStarred }),
          },
        );
        const json = (await res.json()) as { ok?: boolean; isStarred?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Failed to update bookmark");
        }

        // Server confirmed the save: update state now and mark authoritative
        hasSyncedFromDbRef.current = true;
        setStarredTopicIds((prev) => {
          const next = new Set(prev);
          if (json.isStarred) {
            next.add(topicId);
          } else {
            next.delete(topicId);
          }
          return next;
        });

        // Evict client portal cache so navigating or refreshing gets fresh server data
        evictSeniorsCachedUrls(
          (url) => url.includes("/student/page") || url.includes("/student/topic/"),
        );
      } catch (err) {
        console.error("Star toggle error:", err);
        const msg = err instanceof Error ? err.message : "Failed to update star. Please try again.";
        setStarError(msg);
        setTimeout(() => setStarError((cur) => (cur === msg ? null : cur)), 4000);
      } finally {
        setPendingStarTopicIds((prev) => {
          const next = new Set(prev);
          next.delete(topicId);
          return next;
        });
      }
    },
    [ctx.tenant, starredTopicIds, pendingStarTopicIds],
  );

  const activeSubject = useMemo(() => {
    if (selectedSubjectFilter === "all" || selectedSubjectFilter === "starred") return null;
    return subjects.find((s) => s.id === selectedSubjectFilter) || null;
  }, [subjects, selectedSubjectFilter]);

  useEffect(() => {
    void pingSeniorsGamification(ctx.tenant, "learn");
  }, [ctx.tenant]);

  function warmTopic(slug: string) {
    if (ctx.tenant) {
      prefetchStudentTopic(ctx.tenant, slug);
    }
  }

  // Flatten all topics with full hierarchy context
  const allEnrichedTopics: EnrichedTopicItem[] = useMemo(() => {
    const list: EnrichedTopicItem[] = [];
    for (const sub of subjects) {
      for (const ch of sub.chapters) {
        for (const t of ch.topics) {
          list.push({ topic: t, subject: sub, chapter: ch });
        }
      }
    }
    return list;
  }, [subjects]);

  // Warm first topics
  useEffect(() => {
    if (!ctx.tenant) return;
    for (const item of allEnrichedTopics.slice(0, 8)) {
      prefetchStudentTopic(ctx.tenant, item.topic.slug);
    }
  }, [ctx.tenant, allEnrichedTopics]);

  // Starred topics list across all subjects
  const starredTopics = useMemo(() => {
    return allEnrichedTopics.filter((it) => starredTopicIds.has(it.topic.id));
  }, [allEnrichedTopics, starredTopicIds]);

  // Helper to compute contextual recommendation reason:
  // - Continue Learning: partially completed (0 < progress < 100)
  // - Recently Visited: previously opened but unfinished (progress === 0 && Boolean(lastVisitedAt))
  // - Starred: manually bookmarked
  // Retains the most useful explanation for students without duplicate cards.
  function getRecommendationLabel(
    item: EnrichedTopicItem,
    starredIds: Set<string>,
  ): "Continue Learning" | "Recently Visited" | "Starred" | null {
    const { topic } = item;
    if (topic.progressPercent > 0 && topic.progressPercent < 100) {
      return "Continue Learning";
    }
    if (topic.progressPercent === 0 && Boolean(topic.lastVisitedAt)) {
      return "Recently Visited";
    }
    if (starredIds.has(topic.id)) {
      return "Starred";
    }
    return null;
  }

  // Helper to compute recommendations for a given topic pool:
  // 1. Prioritises unfinished topics (partially completed or previously opened with lastVisitedAt)
  // 2. Orders previously visited topics by actual recent activity
  // 3. Includes starred topics regardless of progress (without duplicates)
  // 4. Excludes completed unstarred topics and unopened 0% unstarred topics
  // 5. Excludes the current hero topic to avoid duplicate display on the same page
  function getRecommendedForPool(
    topicPool: EnrichedTopicItem[],
    starredIds: Set<string>,
    excludeTopicId?: string | null,
  ): EnrichedTopicItem[] {
    const result: EnrichedTopicItem[] = [];
    const seen = new Set<string>();

    const add = (item: EnrichedTopicItem) => {
      if (excludeTopicId && item.topic.id === excludeTopicId) {
        return;
      }
      if (!seen.has(item.topic.id)) {
        seen.add(item.topic.id);
        result.push(item);
      }
    };

    // Group 1: Unfinished topics (in-progress OR visited but unfinished)
    const unfinished = topicPool
      .filter((it) => {
        const isUnfinished = it.topic.progressPercent < 100;
        const hasProgress = it.topic.progressPercent > 0;
        const wasVisited = Boolean(it.topic.lastVisitedAt);
        return isUnfinished && (hasProgress || wasVisited);
      })
      .sort((a, b) => {
        // Order by most recent lastVisitedAt timestamp if present
        if (a.topic.lastVisitedAt && b.topic.lastVisitedAt) {
          return (
            new Date(b.topic.lastVisitedAt).getTime() -
            new Date(a.topic.lastVisitedAt).getTime()
          );
        }
        if (a.topic.lastVisitedAt) return -1;
        if (b.topic.lastVisitedAt) return 1;
        // Otherwise sort by highest progress percent first
        return b.topic.progressPercent - a.topic.progressPercent;
      });

    for (const it of unfinished) {
      add(it);
    }

    // Group 2: Starred topics across the pool (without duplicates)
    const starred = topicPool.filter((it) => starredIds.has(it.topic.id));
    for (const it of starred) {
      add(it);
    }

    return result;
  }

  // Primary Continue Learning topic (prioritises activeSubject when one is selected)
  const heroTopic = useMemo(() => {
    const topicPool = activeSubject
      ? allEnrichedTopics.filter((it) => it.subject.id === activeSubject.id)
      : allEnrichedTopics;

    if (topicPool.length === 0) return null;

    // 1. First topic currently in progress within the pool
    const inProgress = topicPool.find(
      (it) => it.topic.progressPercent > 0 && it.topic.progressPercent < 100,
    );
    if (inProgress) return inProgress;

    // 2. First uncompleted topic within the pool
    const uncompleted = topicPool.find((it) => it.topic.progressPercent < 100);
    return uncompleted ?? topicPool[0] ?? null;
  }, [allEnrichedTopics, activeSubject]);

  // Recommended Topics across all subjects (for All Subjects view)
  // Excludes the current hero topic to avoid duplicate display
  const recommendedTopics = useMemo(() => {
    return getRecommendedForPool(allEnrichedTopics, starredTopicIds, heroTopic?.topic.id);
  }, [allEnrichedTopics, starredTopicIds, heroTopic]);

  // Recommended Topics strictly for the active subject (when a subject is selected)
  // Excludes the current hero topic to avoid duplicate display
  const subjectRecommendedTopics = useMemo(() => {
    if (!activeSubject) return [];
    const subjectPool = allEnrichedTopics.filter((it) => it.subject.id === activeSubject.id);
    return getRecommendedForPool(subjectPool, starredTopicIds, heroTopic?.topic.id);
  }, [allEnrichedTopics, activeSubject, starredTopicIds, heroTopic]);

  // Chapters in Progress: Derived strictly from genuine student study progress.
  const chaptersInProgress = useMemo(() => {
    const chaptersList: { chapter: SeniorsChapterSummary; subject: SeniorsSubjectSummary }[] = [];
    for (const sub of subjects) {
      for (const ch of sub.chapters) {
        if (ch.completedCount > 0 && ch.completedCount < ch.topicCount) {
          chaptersList.push({ chapter: ch, subject: sub });
        }
      }
    }
    return chaptersList;
  }, [subjects]);

  // Filtered list when user types a search query or selects a subject pill
  const searchedTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEnrichedTopics.filter((it) => {
      const matchesQuery =
        !q ||
        it.topic.title.toLowerCase().includes(q) ||
        it.topic.number.toLowerCase().includes(q) ||
        it.chapter.name.toLowerCase().includes(q) ||
        it.subject.name.toLowerCase().includes(q);

      const matchesSubject =
        selectedSubjectFilter === "all" ||
        (selectedSubjectFilter === "starred"
          ? starredTopicIds.has(it.topic.id)
          : it.subject.id === selectedSubjectFilter);

      return matchesQuery && matchesSubject;
    });
  }, [allEnrichedTopics, searchQuery, selectedSubjectFilter, starredTopicIds]);

  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:py-8">
      {/* ── Top Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
            Learn & Discover
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {student.className} • Section {student.sectionName} ({student.board})
          </p>
        </div>
        <StudentHeaderActions
          ctx={ctx}
          displayName={student.fullName}
          subtitle={`${student.className} • Section ${student.sectionName}`}
          variant="chip"
        />
      </div>

      {/* ── Prominent Continue Learning Hero (contextual to activeSubject or general) ── */}
      {heroTopic && !isSearching && (
        <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-[#0B1528] to-slate-900 p-6 text-white shadow-xl sm:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-blue-600/20 blur-3xl"
          />
          <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur-md">
                <Play className="h-3 w-3 fill-current text-blue-400" />
                <span className="uppercase tracking-wider text-slate-200">
                  {activeSubject
                    ? `Continue Studying ${activeSubject.name}`
                    : heroTopic.topic.progressPercent > 0
                      ? "Continue Learning"
                      : "Up Next in Curriculum"}
                </span>
              </div>

              <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                {heroTopic.topic.number} · {heroTopic.topic.title}
              </h2>

              <p className="text-xs text-slate-400 sm:text-sm">
                {heroTopic.subject.name} • Chapter {heroTopic.chapter.number}: {heroTopic.chapter.name}
              </p>

              {heroTopic.topic.progressPercent > 0 && heroTopic.topic.progressPercent < 100 && (
                <div className="pt-2">
                  <div className="mb-1.5 flex max-w-xs items-center justify-between text-xs font-semibold text-slate-300">
                    <span>In Progress</span>
                    <span className="text-blue-400">{heroTopic.topic.progressPercent}%</span>
                  </div>
                  <div className="h-2 max-w-xs overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${heroTopic.topic.progressPercent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <Link
              href={ctx.sitePath(`student/learn/${heroTopic.topic.slug}`)}
              onMouseEnter={() => warmTopic(heroTopic.topic.slug)}
              onTouchStart={() => warmTopic(heroTopic.topic.slug)}
              onFocus={() => warmTopic(heroTopic.topic.slug)}
              className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-slate-100 hover:scale-[1.02]"
            >
              <Play className="h-4 w-4 fill-current text-blue-600" />
              {heroTopic.topic.progressPercent > 0 && heroTopic.topic.progressPercent < 100
                ? "Resume Topic"
                : heroTopic.topic.progressPercent >= 100
                  ? "Review Topic"
                  : "Start Topic"}
              <ArrowRight className="h-4 w-4 text-slate-400" />
            </Link>
          </div>
        </div>
      )}

      {/* ── Search & Subject Filter Bar ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Search */}
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics, chapters or subjects..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        {/* Subject Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedSubjectFilter("all")}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${selectedSubjectFilter === "all"
              ? "bg-slate-900 text-white shadow-xs"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
          >
            All Subjects
          </button>
          <button
            type="button"
            onClick={() => setSelectedSubjectFilter("starred")}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition border ${
              selectedSubjectFilter === "starred"
                ? "border-amber-300 bg-amber-100 text-amber-950 shadow-xs ring-1 ring-amber-300/60"
                : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 hover:border-amber-300"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${
                selectedSubjectFilter === "starred"
                  ? "fill-amber-500 text-amber-500"
                  : "fill-amber-400 text-amber-500"
              }`}
            />
            <span>Starred Topics</span>
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                selectedSubjectFilter === "starred"
                  ? "bg-amber-200 text-amber-950"
                  : "bg-amber-200/80 text-amber-900"
              }`}
            >
              {starredTopics.length}
            </span>
          </button>
          {subjects.map((sub) => (
            <button
              key={sub.id}
              onClick={() => setSelectedSubjectFilter(sub.id)}
              className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition ${selectedSubjectFilter === sub.id
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
            >
              {sub.name}
            </button>
          ))}
        </div>
      </div>

      {/* Star Error / Feedback Banner */}
      {starError && (
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 animate-in fade-in">
          <span>{starError}</span>
          <button
            type="button"
            onClick={() => setStarError(null)}
            className="rounded-lg px-2 py-0.5 text-rose-600 hover:bg-rose-100 transition"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── CONDITIONAL CONTENT: SEARCH vs STARRED vs SUBJECT-SPECIFIC vs ALL OVERVIEW ── */}
      {isSearching ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              Search Results ({searchedTopics.length} topics)
            </h3>
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedSubjectFilter("all");
              }}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Clear filters
            </button>
          </div>

          {searchedTopics.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
              <Search className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No matching topics found</p>
              <p className="mt-1 text-xs text-slate-400">
                Try adjusting your search query or subject filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {searchedTopics.map((it) => (
                <div key={it.topic.id} className="flex">
                  <TopicCard
                    item={it}
                    ctx={ctx}
                    onWarm={warmTopic}
                    isStarred={starredTopicIds.has(it.topic.id)}
                    isStarPending={pendingStarTopicIds.has(it.topic.id)}
                    onToggleStar={handleToggleStar}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : selectedSubjectFilter === "starred" ? (
        /* ── DEDICATED STARRED TOPICS VIEW ── */
        <div className="space-y-10">
          {/* Section 1: Compact Starred Topics Header & Collective Topics Grid */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between px-1">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                  <h3 className="text-lg font-black tracking-tight text-slate-900">Starred Topics</h3>
                </div>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  {starredTopics.length} {starredTopics.length === 1 ? "saved" : "saved"}
                </span>
              </div>
            </div>
            <p className="px-1 text-xs text-slate-500">
              All topics you bookmarked across subjects for quick revision and exam prep
            </p>

            {starredTopics.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 shadow-xs">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-500">
                  <Star className="h-4 w-4 text-amber-500" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">No starred topics yet</p>
                  <p className="text-[11px] text-slate-500">
                    Click the star icon on any topic card or detail page to bookmark it here for quick access.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {starredTopics.map((it) => (
                  <div key={it.topic.id} className="flex">
                    <TopicCard
                      item={it}
                      ctx={ctx}
                      onWarm={warmTopic}
                      isStarred={starredTopicIds.has(it.topic.id)}
                      isStarPending={pendingStarTopicIds.has(it.topic.id)}
                      onToggleStar={handleToggleStar}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Recommended Topics immediately below */}
          {recommendedTopics.length > 0 && (
            <Shelf
              title="Recommended Topics"
              subtitle="Prioritised based on your unfinished work, recent study and bookmarked topics"
            >
              {recommendedTopics.map((it) => (
                <TopicCard
                  key={it.topic.id}
                  item={it}
                  ctx={ctx}
                  onWarm={warmTopic}
                  isStarred={starredTopicIds.has(it.topic.id)}
                  isStarPending={pendingStarTopicIds.has(it.topic.id)}
                  onToggleStar={handleToggleStar}
                  recommendationLabel={getRecommendationLabel(it, starredTopicIds)}
                />
              ))}
            </Shelf>
          )}

          {/* Section 3: Explore Other Subjects below recommendations */}
          <section className="space-y-4 pt-2 border-t border-slate-200">
            <div>
              <h3 className="text-lg font-black tracking-tight text-slate-900">Explore Other Subjects</h3>
              <p className="text-xs text-slate-500">
                Explore curriculum and topics across your enrolled subjects
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {subjects.map((sub) => {
                const { Icon, color } = subjectVisual(sub.name);
                const totalTopics = sub.chapters.reduce((sum, c) => sum + c.topicCount, 0);
                const completedTopics = sub.chapters.reduce((sum, c) => sum + c.completedCount, 0);
                const pct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

                return (
                  <button
                    key={sub.id}
                    onClick={() => setSelectedSubjectFilter(sub.id)}
                    className="flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md hover:scale-[1.01]"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="mt-3 text-sm font-bold text-slate-900">{sub.name}</span>
                    <span className="text-xs text-slate-500">
                      {sub.chapters.length} chapters • {totalTopics} topics
                    </span>
                    {totalTopics > 0 && (
                      <div className="mt-3 w-full">
                        <div className="h-1.5 w-full rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-600"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : activeSubject ? (
        /* ── SUBJECT-SPECIFIC STUDY VIEW ── */
        <div className="space-y-8">
          {/* Active Subject Banner */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${subjectVisual(activeSubject.name).color}`}
                >
                  {(() => {
                    const { Icon } = subjectVisual(activeSubject.name);
                    return <Icon className="h-7 w-7" />;
                  })()}
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800">
                      Studying {activeSubject.name}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
                    {activeSubject.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activeSubject.chapters.length} Chapters ·{" "}
                    {activeSubject.chapters.reduce((sum, c) => sum + c.topicCount, 0)} Topics (
                    {activeSubject.chapters.reduce((sum, c) => sum + c.completedCount, 0)} completed)
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedSubjectFilter("all")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition self-start sm:self-auto"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                View All Subjects
              </button>
            </div>
          </div>

          {/* Chapters & Topics for Selected Subject */}
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-black tracking-tight text-slate-900">
                {activeSubject.name} Chapters & Curriculum
              </h3>
              <span className="text-xs font-semibold text-slate-500">
                {activeSubject.chapters.length} {activeSubject.chapters.length === 1 ? "Chapter" : "Chapters"}
              </span>
            </div>

            {activeSubject.chapters.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No chapters published yet for {activeSubject.name}.
              </div>
            ) : (
              activeSubject.chapters.map((ch) => {
                const chapterTopics = allEnrichedTopics.filter(
                  (it) => it.subject.id === activeSubject.id && it.chapter.id === ch.id,
                );
                const pct =
                  ch.topicCount > 0 ? Math.round((ch.completedCount / ch.topicCount) * 100) : 0;

                return (
                  <div
                    key={ch.id}
                    className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Chapter {ch.number}
                        </span>
                        <h4 className="text-base font-bold text-slate-900">{ch.name}</h4>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span>
                          {ch.completedCount} of {ch.topicCount} topics completed ({pct}%)
                        </span>
                        <div className="h-2 w-24 rounded-full bg-slate-100 overflow-hidden hidden sm:block">
                          <div
                            className="h-full rounded-full bg-blue-600"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {chapterTopics.map((it) => (
                        <div key={it.topic.id} className="flex">
                          <TopicCard
                            item={it}
                            ctx={ctx}
                            onWarm={warmTopic}
                            isStarred={starredTopicIds.has(it.topic.id)}
                            isStarPending={pendingStarTopicIds.has(it.topic.id)}
                            onToggleStar={handleToggleStar}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Recommended Topics for Active Subject */}
          {subjectRecommendedTopics.length > 0 && (
            <Shelf
              title={`${activeSubject.name} Recommended Topics`}
              subtitle={`Recommended ${activeSubject.name} topics based on your unfinished work and bookmarks`}
            >
              {subjectRecommendedTopics.map((it) => (
                <TopicCard
                  key={it.topic.id}
                  item={it}
                  ctx={ctx}
                  onWarm={warmTopic}
                  isStarred={starredTopicIds.has(it.topic.id)}
                  isStarPending={pendingStarTopicIds.has(it.topic.id)}
                  onToggleStar={handleToggleStar}
                  recommendationLabel={getRecommendationLabel(it, starredTopicIds)}
                />
              ))}
            </Shelf>
          )}

          {/* Starred Topics Shelf across all subjects */}
          <StarredTopicsShelf
            starredTopics={starredTopics}
            ctx={ctx}
            warmTopic={warmTopic}
            starredTopicIds={starredTopicIds}
            pendingStarTopicIds={pendingStarTopicIds}
            handleToggleStar={handleToggleStar}
          />

          {/* Explore Other Subjects */}
          {subjects.filter((s) => s.id !== activeSubject.id).length > 0 && (
            <section className="space-y-4 pt-6 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black tracking-tight text-slate-900">
                    Switch to Another Subject
                  </h3>
                  <p className="text-xs text-slate-500">
                    Explore curriculum and topics in other enrolled subjects
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {subjects
                  .filter((sub) => sub.id !== activeSubject.id)
                  .map((sub) => {
                    const { Icon, color } = subjectVisual(sub.name);
                    const totalTopics = sub.chapters.reduce((sum, c) => sum + c.topicCount, 0);
                    const completedTopics = sub.chapters.reduce((sum, c) => sum + c.completedCount, 0);
                    const pct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

                    return (
                      <button
                        key={sub.id}
                        onClick={() => setSelectedSubjectFilter(sub.id)}
                        className="flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md hover:scale-[1.01]"
                      >
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border ${color}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="mt-3 text-sm font-bold text-slate-900">{sub.name}</span>
                        <span className="text-xs text-slate-500">
                          {sub.chapters.length} chapters • {totalTopics} topics
                        </span>
                        {totalTopics > 0 && (
                          <div className="mt-3 w-full">
                            <div className="h-1.5 w-full rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* ── NETFLIX-INSPIRED CONTENT SHELVES (All Subjects View) ── */
        <div className="space-y-10">
          {/* Shelf 1: Recommended Topics (Real Student Activity & Progress) */}
          {recommendedTopics.length > 0 && (
            <Shelf
              title="Recommended Topics"
              subtitle="Prioritised based on your unfinished work, recent study and bookmarked topics"
            >
              {recommendedTopics.map((it) => (
                <TopicCard
                  key={it.topic.id}
                  item={it}
                  ctx={ctx}
                  onWarm={warmTopic}
                  isStarred={starredTopicIds.has(it.topic.id)}
                  isStarPending={pendingStarTopicIds.has(it.topic.id)}
                  onToggleStar={handleToggleStar}
                  recommendationLabel={getRecommendationLabel(it, starredTopicIds)}
                />
              ))}
            </Shelf>
          )}

          {/* Shelf 2: Starred Topics */}
          <StarredTopicsShelf
            starredTopics={starredTopics}
            ctx={ctx}
            warmTopic={warmTopic}
            starredTopicIds={starredTopicIds}
            pendingStarTopicIds={pendingStarTopicIds}
            handleToggleStar={handleToggleStar}
          />

          {/* Shelf 3: Chapters in Progress */}
          {chaptersInProgress.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="text-lg font-black tracking-tight text-slate-900">Chapters in Progress</h3>
                <p className="text-xs text-slate-500">Chapters with active student learning progress</p>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-3 pt-1 scrollbar-thin scrollbar-thumb-slate-200">
                {chaptersInProgress.map(({ chapter, subject }) => {
                  const badge = getSubjectBadge(subject.name);
                  const pct = Math.round((chapter.completedCount / chapter.topicCount) * 100);
                  const firstTopic = chapter.topics[0];

                  return (
                    <Link
                      key={chapter.id}
                      href={firstTopic ? ctx.sitePath(`student/learn/${firstTopic.slug}`) : ctx.sitePath("student/learn")}
                      className="group flex w-60 shrink-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md sm:w-64 md:w-72"
                    >
                      <div className="space-y-1.5">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {subject.name}
                        </span>
                        <h4 className="line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-blue-600">
                          Chapter {chapter.number}: {chapter.name}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {chapter.completedCount} of {chapter.topicCount} topics completed
                        </p>
                      </div>

                      <div className="mt-4 pt-2">
                        <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>Chapter Progress</span>
                          <span className="text-blue-600 font-bold">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Shelf 4: Browse by Subject (Interactive Subject Tiles) */}
          <section className="space-y-3">
            <h3 className="text-lg font-black tracking-tight text-slate-900">Browse by Subject</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {subjects.map((sub) => {
                const { Icon, color } = subjectVisual(sub.name);
                const totalTopics = sub.chapters.reduce((sum, c) => sum + c.topicCount, 0);
                const completedTopics = sub.chapters.reduce((sum, c) => sum + c.completedCount, 0);
                const pct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

                return (
                  <button
                    key={sub.id}
                    onClick={() => setSelectedSubjectFilter(sub.id)}
                    className="flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="mt-3 text-sm font-bold text-slate-900">{sub.name}</span>
                    <span className="text-xs text-slate-500">
                      {sub.chapters.length} chapters • {totalTopics} topics
                    </span>
                    {totalTopics > 0 && (
                      <div className="mt-3 w-full">
                        <div className="h-1.5 w-full rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-600"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Shelf 5: Subject Syllabus Shelves */}
          {subjects.map((sub) => {
            const subjectTopics = allEnrichedTopics.filter((it) => it.subject.id === sub.id);
            if (subjectTopics.length === 0) return null;

            return (
              <Shelf
                key={sub.id}
                title={`${sub.name} Syllabus`}
                subtitle={`${sub.chapters.length} chapters available`}
              >
                {subjectTopics.slice(0, 8).map((it) => (
                  <TopicCard
                    key={it.topic.id}
                    item={it}
                    ctx={ctx}
                    onWarm={warmTopic}
                    isStarred={starredTopicIds.has(it.topic.id)}
                    isStarPending={pendingStarTopicIds.has(it.topic.id)}
                    onToggleStar={handleToggleStar}
                  />
                ))}
              </Shelf>
            );
          })}
        </div>
      )}
    </div>
  );
}
