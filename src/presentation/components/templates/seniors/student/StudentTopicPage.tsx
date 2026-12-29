"use client";

import { useStudentDemoPreview } from "./StudentDemoPreviewContext";
import { ScheduledMaterialsPreviewCard, StudentAiDoubtChatPreview } from "./StudentDemoFeaturePreviews";
import { ScheduledMaterialsCard } from "./ScheduledMaterialsCard";
import { sanitizeHrefUrl, sanitizeImageSrcUrl, sanitizeInlineDocumentUrl } from "@/shared/lib/html-sanitize";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  HelpCircle,
  LayoutGrid,
  LifeBuoy,
  Maximize2,
  Pencil,
  Star,
  Target,
  Video,
} from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import type { SeniorsQuizQuestion } from "@/domain/seniors/types";
import {
  figureHeading,
  isRenderableImageUrl,
  normalizeTopicDiagrams,
  type TopicDiagramItem,
} from "@/domain/seniors/topic-diagrams";
import {
  buildTopicProgressMilestones,
  computeTopicProgressPercent,
} from "@/domain/seniors/topic-progress";
import { StudentAiDoubtChat } from "@/presentation/components/templates/seniors/student/StudentAiDoubtChat";
import { canonicalTranscriptVideo, RecordedClassCaptionsCard } from "@/presentation/components/templates/seniors/student/RecordedClassCaptionsCard";
import { pingSeniorsGamification } from "@/presentation/components/templates/seniors/gamification/ping-seniors-gamification";
import { evictSeniorsCachedUrls } from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import { StudentQuizPanel } from "@/presentation/components/templates/seniors/student/StudentHomeworkClients";
import { PhotosynthesisLeafDiagram } from "@/presentation/components/templates/seniors/student/PhotosynthesisLeafDiagram";
import {
  BptThalesDiagram,
  QuadraticDiscriminantDiagram,
  TrianglesClassificationDiagram,
} from "@/presentation/components/templates/seniors/student/TextbookDiagrams";
import { RichHtmlContent } from "@/presentation/components/practice/RichHtmlContent";
import { StudioResourceCard } from "@/presentation/components/templates/seniors/studio/StudioResourceRenderer";
import {
  StudentEmptyState,
  StudentLiftCard,
} from "@/presentation/components/templates/seniors/student/StudentPageChrome";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { formatDate } from "@/shared/lib/format-date";
import { cn } from "@/shared/lib/utils";

export interface TopicPageData {
  id: string;
  slug: string;
  number: string;
  title: string;
  subjectName: string;
  chapterName: string;
  chapterNumber: number;
  learningObjective: string;
  teacherExplanation: string;
  keywords: string[];
  diagramUrl: string;
  diagrams?: TopicDiagramItem[];
  contentStatus: string;
  isStarred?: boolean;
  contents: {
    id: string;
    contentType: string;
    title: string;
    body: string;
    fileUrl: string;
    uploadedByName: string;
    updatedAt: Date;
  }[];
  homework: { id: string; title: string; dueAt: Date; questionCount: number }[];
  quizzes?: { id: string; title: string; quizVersion?: string; questions: SeniorsQuizQuestion[] }[];
  quiz: { id: string; title: string; quizVersion?: string; questions: SeniorsQuizQuestion[] } | null;
  prevSlug: string | null;
  nextSlug: string | null;
  prevTitle: string | null;
  nextTitle: string | null;
  topicPosition: number;
  topicTotal: number;
}

type TopicPageMode = "student" | "teacher-preview";

export type UnifiedTopicSectionId =
  | "overview"
  | "classroom"
  | "notes"
  | "practice"
  | "quiz"
  | "doubt";

export const UNIFIED_TOPIC_SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "classroom", label: "Classroom Session", icon: Video },
  { id: "notes", label: "Notes & Resources", icon: FileText },
  { id: "practice", label: "Practice & Revision", icon: Pencil },
  { id: "quiz", label: "Quiz", icon: HelpCircle },
  { id: "doubt", label: "Ask a Doubt", icon: LifeBuoy },
] as const;

function highlightKeywords(text: string, keywords: string[]) {
  if (!text) return "Content coming soon.";
  if (keywords.length === 0) {
    return text.split("\n").map((line, i) => (
      <p key={i} className={cn("leading-relaxed whitespace-pre-wrap", i > 0 && "mt-3")}>
        {line}
      </p>
    ));
  }

  const sorted = [...keywords].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "gi");

  return text.split("\n").map((line, i) => {
    const parts = line.split(pattern);
    return (
      <p key={i} className={cn("leading-relaxed whitespace-pre-wrap", i > 0 && "mt-3")}>
        {parts.map((part, j) => {
          const match = sorted.find((k) => k.toLowerCase() === part.toLowerCase());
          if (match) {
            return (
              <strong key={j} className="font-semibold text-slate-900 bg-amber-50 px-1 rounded">
                {part}
              </strong>
            );
          }
          return <span key={j}>{part}</span>;
        })}
      </p>
    );
  });
}

function looksLikeHtml(value: string) {
  return /<[a-z][\s\S]*>/i.test(value.trim());
}

function TopicDiagramCarousel({
  topic,
  diagramFailed,
  onDiagramError,
  className,
  compact = false,
}: {
  topic: TopicPageData;
  diagramFailed: boolean;
  onDiagramError: () => void;
  className?: string;
  compact?: boolean;
}) {
  const diagrams = useMemo(
    () => normalizeTopicDiagrams(topic.diagrams, topic.diagramUrl),
    [topic.diagrams, topic.diagramUrl],
  );
  const [index, setIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setIndex(0);
    setFailedUrls({});
  }, [topic.id]);

  if (topic.slug.includes("photosynthesis")) {
    return <PhotosynthesisLeafDiagram className={compact ? "max-h-[200px]" : undefined} />;
  }
  if (topic.slug.includes("triangles-types") || topic.slug.includes("classification-of-triangles")) {
    return <TrianglesClassificationDiagram compact={compact} />;
  }
  if (topic.slug.includes("bpt-thales")) {
    return <BptThalesDiagram />;
  }
  if (topic.slug.includes("quadratic-formula")) {
    return <QuadraticDiscriminantDiagram />;
  }

  const activeDiagram = diagrams[index];
  const url = sanitizeImageSrcUrl(activeDiagram?.url);
  const isFailed = failedUrls[url] || (diagrams.length === 0 && diagramFailed);

  if (!url || isFailed || !isRenderableImageUrl(url)) {
    return (
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50 p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
          <FileText className="h-5 w-5" />
        </div>
        <p className="text-xs font-semibold text-slate-500">Diagram unavailable</p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={activeDiagram.caption || topic.title}
        onError={() => {
          setFailedUrls((prev) => ({ ...prev, [url]: true }));
          onDiagramError();
        }}
        className={cn("rounded-xl object-contain shadow-sm", className)}
      />
      {activeDiagram.caption ? (
        <p className="mt-2 text-center text-xs font-medium text-slate-500">
          {figureHeading(index, activeDiagram.caption)}
        </p>
      ) : null}
      {diagrams.length > 1 ? (
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {diagrams.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              className={cn(
                "h-2 rounded-full transition-all",
                i === index ? "w-6 bg-blue-600" : "w-2 bg-slate-200 hover:bg-slate-300",
              )}
              aria-label={`Show diagram ${i + 1}`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isPdfUrl(url: string) {
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.endsWith(".pdf") ||
    trimmed.includes(".pdf?") ||
    trimmed.includes("application/pdf")
  );
}

function isEphemeralUploadUrl(url: string) {
  return /\/uploads\/seniors\//i.test(url.trim());
}

function ContentBlock({
  title,
  body,
  meta,
  fileUrl,
  icon: Icon,
  tint,
  embedNotes = false,
}: {
  title: string;
  body: string;
  meta?: string;
  fileUrl?: string;
  icon: typeof FileText;
  tint: string;
  embedNotes?: boolean;
}) {
  const safeLink = sanitizeHrefUrl(fileUrl);
  const inlinePdf = sanitizeInlineDocumentUrl(fileUrl);
  const pdf = Boolean(safeLink && isPdfUrl(safeLink));
  const imageUrl = sanitizeImageSrcUrl(fileUrl);
  const fileMissing = Boolean(fileUrl && isEphemeralUploadUrl(fileUrl));

  if (embedNotes && fileUrl && (pdf || fileMissing)) {
    return (
      <StudentLiftCard className="overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tint)}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-slate-900">{title}</p>
              {meta ? <p className="mt-0.5 text-xs text-slate-400">{meta}</p> : null}
              {body ? (
                <div className="mt-2 text-sm leading-relaxed text-slate-600">
                  {looksLikeHtml(body) ? (
                    <RichHtmlContent html={body} className="text-sm leading-relaxed" />
                  ) : (
                    <div className="whitespace-pre-wrap">{body}</div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
        {fileMissing ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 bg-slate-50 px-6 py-10 text-center">
            <FileText className="h-8 w-8 text-slate-400" />
            <p className="text-sm font-semibold text-slate-700">Notes file is unavailable</p>
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              This file was not saved to storage. Ask your teacher to upload the document.
            </p>
          </div>
        ) : (
          <div className="bg-slate-100">
            {inlinePdf ? (
              <iframe title={title + " notes PDF"} src={inlinePdf}
                className="h-[min(75vh,700px)] w-full border-0" />
            ) : (
              <a href={safeLink} target="_blank" rel="noopener noreferrer" className="block p-5 underline">
                Open notes PDF
              </a>
            )}
          </div>
        )}
      </StudentLiftCard>
    );
  }

  return (
    <StudentLiftCard className="p-5">
      <div className="flex items-start gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tint)}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-slate-900">{title}</p>
          {meta ? <p className="mt-0.5 text-xs text-slate-400">{meta}</p> : null}
          {body ? (
            <div className="mt-3 text-sm leading-relaxed text-slate-600">
              {looksLikeHtml(body) ? (
                <RichHtmlContent html={body} className="text-sm leading-relaxed" />
              ) : (
                <div className="whitespace-pre-wrap">{body}</div>
              )}
            </div>
          ) : null}
          {(safeLink || imageUrl) && (
            <div className="mt-4">
              {pdf ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  {inlinePdf ? (
                    <iframe title={title + " PDF"} src={inlinePdf} className="h-[min(70vh,560px)] w-full" />
                  ) : (
                    <a href={safeLink} target="_blank" rel="noopener noreferrer" className="block p-4 underline">Open PDF</a>
                  )}
                </div>
              ) : isRenderableImageUrl(imageUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt={title}
                  className="max-h-72 rounded-xl border border-slate-200 object-contain"
                />
              ) : null}
            </div>
          )}
        </div>
      </div>
    </StudentLiftCard>
  );
}

export function StudentTopicPage({
  ctx,
  topic,
  mode = "student",
  initialTab,
}: {
  ctx: SiteContext;
  topic: TopicPageData;
  mode?: TopicPageMode;
  initialTab?: string;
}) {
  const searchParams = useSearchParams();
  const demoPreview = useStudentDemoPreview();
  const initialSection = (searchParams.get("section") || searchParams.get("tab") || initialTab || "overview") as UnifiedTopicSectionId;
  const [activeSection, setActiveSection] = useState<UnifiedTopicSectionId>(
    UNIFIED_TOPIC_SECTIONS.some((s) => s.id === initialSection) ? initialSection : "overview",
  );
  const router = useRouter();
  const [focusOpen, setFocusOpen] = useState(false);
  const [diagramFailed, setDiagramFailed] = useState(false);
  const site = useSeniorsSite();
  const [isStarred, setIsStarred] = useState(topic.isStarred ?? false);
  const [isStarring, setIsStarring] = useState(false);
  const [starFeedback, setStarFeedback] = useState<string | null>(null);
  const currentTopicIdRef = useRef(topic.id);
  const isAuthoritativeRef = useRef(false);

  useEffect(() => {
    if (currentTopicIdRef.current !== topic.id) {
      currentTopicIdRef.current = topic.id;
      isAuthoritativeRef.current = false;
      setIsStarred(topic.isStarred ?? false);
    } else if (!isAuthoritativeRef.current) {
      setIsStarred(topic.isStarred ?? false);
    }
  }, [topic.id, topic.isStarred]);

  // Sync latest authoritative starred state directly from DB for student mode
  useEffect(() => {
    if (mode !== "student" || !ctx.tenant || !topic.id) return;
    let cancelled = false;
    async function checkStar() {
      try {
        const res = await fetch(
          `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/student/topics/star?topicId=${encodeURIComponent(topic.id)}`,
          { cache: "no-store" },
        );
        if (res.ok) {
          const json = (await res.json()) as { ok?: boolean; isStarred?: boolean };
          if (!cancelled && json.ok && typeof json.isStarred === "boolean") {
            isAuthoritativeRef.current = true;
            setIsStarred(json.isStarred);
          }
        }
      } catch {
        // keep topic.isStarred fallback
      }
    }
    void checkStar();
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, mode, topic.id]);

  const toggleStar = async () => {
    if (isStarring) return;
    setIsStarring(true);
    setStarFeedback(null);
    const nextState = !isStarred;

    try {
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/student/topics/star`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topicId: topic.id, isStarred: nextState }),
        },
      );
      const json = (await res.json()) as { ok?: boolean; isStarred?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to update bookmark");
      }

      // Server confirmed save: now update client state
      isAuthoritativeRef.current = true;
      setIsStarred(Boolean(json.isStarred));

      // Evict stale cached Learn page and topic entries
      evictSeniorsCachedUrls(
        (url) => url.includes("/student/page") || url.includes("/student/topic/"),
      );
    } catch (e) {
      console.error("Star toggle error:", e);
      const msg = e instanceof Error ? e.message : "Failed to update bookmark";
      setStarFeedback(msg);
      setTimeout(() => setStarFeedback((cur) => (cur === msg ? null : cur)), 4000);
    } finally {
      setIsStarring(false);
    }
  };

  const topicHref = useCallback(
    (slug: string) =>
      mode === "teacher-preview"
        ? ctx.sitePath(`teacher/topics/${slug}/preview`)
        : ctx.sitePath(`student/learn/${slug}`),
    [ctx, mode],
  );

  const goToTopic = useCallback(
    (slug: string) => {
      router.push(topicHref(slug));
    },
    [router, topicHref],
  );

  useEffect(() => {
    if (mode !== "student") return;
    void pingSeniorsGamification(ctx.tenant, "learn");
  }, [ctx.tenant, mode]);

  // Filter granular contents
  const notes = topic.contents.filter((c) => c.contentType === "notes");
  const worksheets = topic.contents.filter((c) => c.contentType === "worksheet");
  const practiceQuestions = topic.contents.filter((c) => c.contentType === "practice_question" || c.contentType === "practice");
  const revisionNotes = topic.contents.filter((c) => c.contentType === "revision_note" || c.contentType === "revision");
  const modelAnswers = topic.contents.filter((c) => c.contentType === "model_answer");
  const previousPapers = topic.contents.filter((c) => c.contentType === "previous_paper");
  const studioResources = topic.contents.filter((c) =>
    c.contentType === "studio_board" ||
    c.contentType === "studio_video" ||
    c.contentType === "studio_3d",
  );

  const recordingNotes = studioResources.flatMap((resource) => {
    if (resource.contentType !== "studio_video") return [];
    try {
      const body = JSON.parse(resource.body || "{}");
      const url = canonicalTranscriptVideo(typeof body.url === "string" ? body.url : resource.fileUrl || "");
      return url ? [{ id: resource.id, title: resource.title, url }] : [];
    } catch { return []; }
  });

  const allPracticeAndRevision = [
    ...practiceQuestions,
    ...worksheets,
    ...revisionNotes,
    ...modelAnswers,
    ...previousPapers,
  ];

  const topicQuizzes =
    topic.quizzes && topic.quizzes.length > 0
      ? topic.quizzes
      : topic.quiz
        ? [topic.quiz]
        : [];

  const visitedSectionsRef = useRef(new Set<string>([initialSection]));

  const progressMilestones = useMemo(
    () =>
      buildTopicProgressMilestones({
        hasNotes: notes.length > 0,
        hasPractice: practiceQuestions.length > 0 || worksheets.length > 0,
        hasRevision: revisionNotes.length > 0,
        hasQuiz: topicQuizzes.some((q) => q.questions?.length > 0),
      }),
    [notes.length, practiceQuestions.length, worksheets.length, revisionNotes.length, topicQuizzes],
  );

  useEffect(() => {
    visitedSectionsRef.current = new Set([activeSection]);
  }, [topic.id, activeSection]);

  // Record genuine progress
  useEffect(() => {
    if (mode !== "student") return;
    if (!topic.id) return;

    visitedSectionsRef.current.add(activeSection);
    // Map unified section to milestone tabs
    const mappedVisited = new Set<any>();
    if (visitedSectionsRef.current.has("overview")) mappedVisited.add("overview");
    if (visitedSectionsRef.current.has("notes")) mappedVisited.add("notes");
    if (visitedSectionsRef.current.has("practice")) mappedVisited.add("practice");
    if (visitedSectionsRef.current.has("quiz")) mappedVisited.add("quiz");

    const progressPercent = computeTopicProgressPercent(mappedVisited, progressMilestones);

    void fetch(`/api/tenants/${site.tenant}/seniors/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicId: topic.id, progressPercent }),
    }).catch(() => {});
  }, [mode, activeSection, topic.id, site.tenant, progressMilestones]);

  const navBtnBase =
    "group relative inline-flex min-w-[7.5rem] flex-col items-start gap-0.5 rounded-xl border px-3.5 py-2 text-left transition active:scale-[0.98]";
  const navBtnEnabled =
    "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm";
  const navBtnDisabled =
    "cursor-not-allowed border-slate-100 bg-slate-50 opacity-40";

  return (
    <div className="w-full space-y-6 pb-8">
      {mode === "student" && ctx.tenant && (demoPreview ? <ScheduledMaterialsPreviewCard /> : process.env.NEXT_PUBLIC_SENIORS_ENABLE_SCHEDULED_MATERIALS === "true" ? <ScheduledMaterialsCard key={topic.id} tenant={ctx.tenant} topicId={topic.id} /> : null)}
      {/* ── Breadcrumb & Navigation Controls ── */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Link
            href={mode === "teacher-preview" ? ctx.sitePath("teacher/content") : ctx.sitePath("student/learn")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            aria-label="Back to Learn"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <nav className="flex flex-wrap items-center gap-1.5 font-medium">
            <Link
              href={mode === "teacher-preview" ? ctx.sitePath("teacher/content") : ctx.sitePath("student/learn")}
              className="hover:text-blue-600"
            >
              {mode === "teacher-preview" ? "Topic Studio" : "Learn"}
            </Link>
            <span className="text-slate-300">/</span>
            <span>{topic.subjectName}</span>
            <span className="text-slate-300">/</span>
            <span>Chapter {topic.chapterNumber}</span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-800">{topic.chapterName}</span>
          </nav>
        </div>

        {/* ── Primary Hero / Header ── */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 pb-5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 border border-blue-200">
                Topic {topic.topicPosition} of {topic.topicTotal}
              </div>
              {mode !== "teacher-preview" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleStar}
                    disabled={isStarring}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-bold transition",
                      isStarring && "opacity-60 cursor-wait",
                      isStarred
                        ? "border-amber-300 bg-amber-50 text-amber-800 shadow-xs hover:bg-amber-100"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                    )}
                    title={isStarred ? "Starred — Click to remove star" : "Star this topic for quick revision"}
                  >
                    <Star className={cn("h-3.5 w-3.5", isStarred ? "fill-amber-400 text-amber-500" : "text-slate-400")} />
                    <span>{isStarring ? "Saving…" : isStarred ? "Starred" : "Star Topic"}</span>
                  </button>
                  {starFeedback && (
                    <span className="text-[11px] font-semibold text-rose-600">
                      {starFeedback}
                    </span>
                  )}
                </div>
              )}
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              {topic.number} · {topic.title}
            </h1>
            <p className="text-xs text-slate-500 sm:text-sm">
              {topic.subjectName} • Chapter {topic.chapterNumber}: {topic.chapterName}
            </p>
          </div>

          {/* Sequential Topic Switchers */}
          <div className="flex shrink-0 items-stretch gap-2">
            {topic.prevSlug ? (
              <Link href={topicHref(topic.prevSlug)} className={cn(navBtnBase, navBtnEnabled)}>
                <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </span>
                <span className="line-clamp-1 max-w-[8rem] text-[10px] text-slate-400">
                  {topic.prevTitle || "Previous topic"}
                </span>
              </Link>
            ) : (
              <button disabled className={cn(navBtnBase, navBtnDisabled)}>
                <span className="flex items-center gap-1 text-xs font-bold text-slate-400">
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </span>
                <span className="text-[10px] text-slate-300">First topic</span>
              </button>
            )}

            {topic.nextSlug ? (
              <Link href={topicHref(topic.nextSlug)} className={cn(navBtnBase, navBtnEnabled, "items-end text-right")}>
                <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </span>
                <span className="line-clamp-1 max-w-[8rem] text-[10px] text-slate-400">
                  {topic.nextTitle || "Next topic"}
                </span>
              </Link>
            ) : (
              <button disabled className={cn(navBtnBase, navBtnDisabled, "items-end text-right")}>
                <span className="flex items-center gap-1 text-xs font-bold text-slate-400">
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </span>
                <span className="text-[10px] text-slate-300">Last topic</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Section Navigation Bar (Sections A through F) ── */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-slate-200">
        {UNIFIED_TOPIC_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              onClick={() => setActiveSection(sec.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition shadow-sm",
                isActive
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300",
              )}
            >
              <Icon className="h-4 w-4" />
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          SECTION A: OVERVIEW (Intro, Objectives, Key Concepts, Diagrams, Pre-class)
      ───────────────────────────────────────────────────────────── */}
      {activeSection === "overview" && (
        <div className="space-y-6">
          <div className="grid items-stretch gap-6 lg:grid-cols-5">
            <div className="flex flex-col gap-6 lg:col-span-3">
              {/* Learning Objective */}
              <StudentLiftCard className="p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
                    <Target className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Learning Objectives</h3>
                    <div className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {looksLikeHtml(topic.learningObjective) ? (
                        <RichHtmlContent html={topic.learningObjective} className="text-sm leading-relaxed" />
                      ) : (
                        topic.learningObjective || "Understand the foundational concepts and applications of this topic."
                      )}
                    </div>
                  </div>
                </div>
              </StudentLiftCard>

              {/* Introductory Teacher Notes / Explanation */}
              <StudentLiftCard className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">Introductory Concept & Explanation</h3>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                    Syllabus Overview
                  </span>
                </div>
                <div className="mt-3 text-sm leading-relaxed text-slate-600">
                  {looksLikeHtml(topic.teacherExplanation) ? (
                    <RichHtmlContent html={topic.teacherExplanation} className="text-sm leading-relaxed" />
                  ) : (
                    highlightKeywords(topic.teacherExplanation, topic.keywords)
                  )}
                </div>
              </StudentLiftCard>
            </div>

            {/* Visual Diagrams */}
            <StudentLiftCard className="flex flex-col p-5 lg:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">Visual Diagram</h3>
                <button
                  type="button"
                  onClick={() => setFocusOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <Maximize2 className="h-3 w-3" /> Focus View
                </button>
              </div>
              <div className="mt-4 flex flex-1 items-center justify-center rounded-xl bg-slate-50 p-3 border border-slate-100">
                <TopicDiagramCarousel
                  topic={topic}
                  diagramFailed={diagramFailed}
                  onDiagramError={() => setDiagramFailed(true)}
                  className="max-h-[260px] w-full object-contain"
                  compact
                />
              </div>
            </StudentLiftCard>
          </div>

          {/* Key Concepts & Terminology */}
          {topic.keywords.length > 0 && (
            <StudentLiftCard className="p-5">
              <h3 className="text-sm font-bold text-slate-900">Key Concepts & Terminology</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Core scientific and academic terms defined in this topic
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {topic.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-200"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </StudentLiftCard>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SECTION B: CLASSROOM SESSION (Lifecycle: Scheduled -> Live -> Recording)
      ───────────────────────────────────────────────────────────── */}
      {activeSection === "classroom" && (
        <div className="space-y-6">
          <StudentLiftCard className="p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200">
                <Video className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-bold text-slate-900">Classroom Session Status</h3>
                <p className="text-xs text-slate-500">
                  This topic is scheduled within your standard school class routine for {topic.subjectName}.
                </p>

                {/* Progressive Lifecycle Explanation */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 text-slate-700 font-semibold">
                    <Clock className="h-4 w-4 text-slate-400" />
                    <span>Scheduled Period Details</span>
                  </div>
                  <p className="text-slate-500 leading-relaxed">
                    View the daily timetable in the{" "}
                    <Link href={ctx.sitePath("student/classes")} className="font-bold text-blue-600 hover:underline">
                      Classes Schedule
                    </Link>{" "}
                    to see which day and period {topic.subjectName} meets in your assigned classroom.
                  </p>
                  <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-400">
                    {studioResources.some((resource) => resource.contentType === "studio_video") ? "Your teacher’s published video resources appear below." : "No live broadcast or recording is currently assigned to this topic."}
                  </div>
                </div>
              </div>
            </div>
          </StudentLiftCard>
          {/* Topic notes must belong to a recording published for this topic, not the latest subject transcript. */}
          {recordingNotes.map((recording) => (
            <RecordedClassCaptionsCard key={recording.id} ctx={ctx} subjectName={topic.subjectName}
              recordingUrl={recording.url} recordingTitle={recording.title} />
          ))}
          {studioResources.length > 0 && (
            <div className="space-y-4">
              {studioResources.map((sr) => (
                <StudioResourceCard
                  key={sr.id}
                  contentType={sr.contentType}
                  title={sr.title}
                  body={sr.body}
                  fileUrl={sr.fileUrl}
                  meta={`Published by ${sr.uploadedByName || "Teacher"} · ${formatDate(sr.updatedAt)}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SECTION C: NOTES & RESOURCES (Teacher Notes, Documents, Attachments)
      ───────────────────────────────────────────────────────────── */}
      {activeSection === "notes" && (
        <div className="space-y-4">
          {(topic.slug.includes("photosynthesis") ||
            topic.slug.includes("triangles-types") ||
            topic.slug.includes("bpt-thales") ||
            topic.slug.includes("quadratic-formula")) && (
            <StudentLiftCard className="p-5">
              <h3 className="mb-3 text-sm font-bold text-slate-900">
                Textbook Reference Diagram — {topic.title}
              </h3>
              <TopicDiagramCarousel
                topic={topic}
                diagramFailed={diagramFailed}
                onDiagramError={() => setDiagramFailed(true)}
                className="max-h-[360px] w-full object-contain"
              />
            </StudentLiftCard>
          )}
          {notes.length === 0 && studioResources.length === 0 ? (
            <StudentEmptyState
              title="Notes being prepared"
              description="Your teacher will publish official school notes and reading materials for this topic soon."
            />
          ) : (
            <>
              {notes.map((n) => (
                <ContentBlock
                  key={n.id}
                  icon={FileText}
                  tint="bg-indigo-50 text-indigo-700"
                  title={n.title}
                  body={n.body}
                  fileUrl={n.fileUrl}
                  embedNotes
                  meta={`Published by ${n.uploadedByName || "Teacher"} · ${formatDate(n.updatedAt)}`}
                />
              ))}
              {studioResources.map((sr) => (
                <StudioResourceCard
                  key={sr.id}
                  contentType={sr.contentType}
                  title={sr.title}
                  body={sr.body}
                  fileUrl={sr.fileUrl}
                  meta={`Published by ${sr.uploadedByName || "Teacher"} · ${formatDate(sr.updatedAt)}`}
                />
              ))}
            </>
          )}
          {/* Topic notes must belong to a recording published for this topic, not the latest subject transcript. */}
          {recordingNotes.map((recording) => (
            <RecordedClassCaptionsCard key={recording.id} ctx={ctx} subjectName={topic.subjectName}
              recordingUrl={recording.url} recordingTitle={recording.title} />
          ))}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SECTION D: PRACTICE & REVISION (Worksheets, Questions, Model Answers)
      ───────────────────────────────────────────────────────────── */}
      {activeSection === "practice" && (
        <div className="space-y-4">
          {allPracticeAndRevision.length === 0 && topic.homework.length === 0 ? (
            <StudentEmptyState
              title="No practice resources published yet"
              description="Practice questions, revision worksheets and linked homework will appear here when published."
            />
          ) : (
            <>
              {allPracticeAndRevision.map((p) => (
                <ContentBlock
                  key={p.id}
                  icon={Pencil}
                  tint="bg-amber-50 text-amber-700"
                  title={p.title}
                  body={p.body}
                  fileUrl={p.fileUrl}
                  meta={`Resource type: ${p.contentType.replace("_", " ")}`}
                />
              ))}

              {/* Linked Homework */}
              {topic.homework.length > 0 && (
                <StudentLiftCard className="p-5">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <ClipboardList className="h-5 w-5 text-blue-600" />
                    <h3 className="font-bold text-slate-900">Linked Homework Assignments</h3>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {topic.homework.map((h) => (
                      <li key={h.id}>
                        <Link
                          href={ctx.sitePath(`student/homework/${h.id}`)}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
                        >
                          <span>{h.title}</span>
                          <span className="text-slate-500">
                            Due {formatDate(h.dueAt)} • {h.questionCount} Questions
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </StudentLiftCard>
              )}
            </>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SECTION E: QUIZ (Assessment Panel, Questions, Feedback)
      ───────────────────────────────────────────────────────────── */}
      {activeSection === "quiz" && (
        <div className="space-y-4">
          {topicQuizzes.length > 0 ? (
            topicQuizzes.map((quiz) => (
              <StudentLiftCard key={quiz.id} className="p-5">
                {topicQuizzes.length > 1 && (
                  <h3 className="mb-4 text-base font-bold text-slate-900">{quiz.title}</h3>
                )}
                <StudentQuizPanel key={`${quiz.id}:${quiz.quizVersion ?? ""}`} quiz={quiz} />
              </StudentLiftCard>
            ))
          ) : (
            <StudentEmptyState
              title="No quiz published yet"
              description="Your teacher will publish a checkpoint quiz for this topic soon."
            />
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SECTION F: ASK A DOUBT (Contextual AI Tutor Chat)
      ───────────────────────────────────────────────────────────── */}
      {activeSection === "doubt" && (
        <div className="space-y-4">
          {mode === "student" && demoPreview ? <StudentAiDoubtChatPreview topicTitle={topic.title} /> : <StudentAiDoubtChat
            tenant={site.tenant}
            topicId={topic.id}
            topicSlug={topic.slug}
            topicTitle={topic.title}
          />}
        </div>
      )}
    </div>
  );
}
