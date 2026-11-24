"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileStack,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import type {
  SeniorsExamItem,
  SeniorsQuizQuestion,
  StudentPracticeTopic,
} from "@/domain/seniors/types";
import { formatDate } from "@/shared/lib/format-date";
import {
  StudentEmptyState,
  StudentLiftCard,
  StudentPageHero,
  STUDENT_ACCENT,
  STUDENT_ACCENT_SOFT,
  daysLeftPill,
} from "@/presentation/components/templates/seniors/student/StudentPageChrome";
import { StudentQuizPanel } from "@/presentation/components/templates/seniors/student/StudentHomeworkClients";
import { pingSeniorsGamification } from "@/presentation/components/templates/seniors/gamification/ping-seniors-gamification";

type PracticeQuizItem = {
  topicId: string;
  slug: string;
  title: string;
  subjectName: string;
  quiz: { id: string; title: string; questions: SeniorsQuizQuestion[] } | null;
};

type SessionResult = {
  topicId: string;
  title: string;
  score: number;
  maxScore: number;
  skipped?: boolean;
};

const OTHER_TOOLS = [
  {
    id: "papers" as const,
    title: "Previous papers",
    description: "Browse papers provided by the school.",
    Icon: FileStack,
    cta: "Open",
  },
  {
    id: "mock" as const,
    title: "Mock practice",
    description: "Jump into a topic quiz for timed-style practice.",
    Icon: ClipboardList,
    cta: "Open quiz",
  },
] as const;

type PickerMode = "weak" | "needs_practice" | "all";

export function StudentExamPrepPage({
  ctx,
  exams,
  weakTopics = [],
  needsPracticeTopics = [],
  continueLearningTopics = [],
  practiceTopics = [],
  papersHref = "student/learn",
  mockHref = "student/learn",
  continueLearningHref,
}: {
  ctx: SiteContext;
  exams: SeniorsExamItem[];
  weakTopics?: StudentPracticeTopic[];
  needsPracticeTopics?: StudentPracticeTopic[];
  continueLearningTopics?: StudentPracticeTopic[];
  practiceTopics?: StudentPracticeTopic[];
  papersHref?: string;
  mockHref?: string;
  continueLearningHref?: string;
}) {
  useEffect(() => {
    void pingSeniorsGamification(ctx.tenant, "exam");
  }, [ctx.tenant]);

  const upcoming = exams.filter((e) => e.daysLeft >= 0);
  const countLabel =
    upcoming.length === 0
      ? "No exams scheduled"
      : upcoming.length === 1
        ? "1 exam coming up"
        : `${upcoming.length} exams coming up`;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>("weak");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [sessionItems, setSessionItems] = useState<PracticeQuizItem[] | null>(
    null,
  );
  const [sessionIndex, setSessionIndex] = useState(0);
  const [sessionResults, setSessionResults] = useState<SessionResult[]>([]);
  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [summaryOpen, setSummaryOpen] = useState(false);

  useEffect(() => {
    if (!pickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sessionItems) setPickerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerOpen, sessionItems]);

  function openPicker(mode: PickerMode = "weak") {
    setPickerMode(mode);
    setSessionError("");
    if (mode === "weak") {
      if (weakTopics.length > 0) {
        setSelectedIds(weakTopics.map((t) => t.id));
        setShowAll(false);
      } else {
        setSelectedIds([]);
        setShowAll(true);
      }
    } else if (mode === "needs_practice") {
      if (needsPracticeTopics.length > 0) {
        setSelectedIds(needsPracticeTopics.map((t) => t.id));
        setShowAll(false);
      } else {
        setSelectedIds([]);
        setShowAll(true);
      }
    } else {
      setSelectedIds(
        practiceTopics
          .filter((t) => t.hasQuiz)
          .slice(0, 5)
          .map((t) => t.id),
      );
      setShowAll(true);
    }
    setPickerOpen(true);
  }

  function toggleId(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const listForPicker = showAll
    ? practiceTopics
    : pickerMode === "needs_practice"
      ? needsPracticeTopics
      : weakTopics;

  function handleSelectAll() {
    setSelectedIds(listForPicker.map((t) => t.id));
  }

  function handleClearAll() {
    setSelectedIds([]);
  }

  const resolvedContinueHref =
    continueLearningHref ||
    (continueLearningTopics.length > 0
      ? `student/learn/${continueLearningTopics[0].slug}`
      : "student/learn");

  async function startPractice() {
    if (selectedIds.length === 0) return;
    setLoadingSession(true);
    setSessionError("");
    try {
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/practice-quizzes?topicIds=${encodeURIComponent(selectedIds.join(","))}`,
        { cache: "no-store" },
      );
      const json = (await res.json()) as {
        ok?: boolean;
        items?: PracticeQuizItem[];
        error?: string;
      };
      if (!res.ok || !json.items) {
        throw new Error(json.error || "Failed to load practice");
      }
      if (json.items.length === 0) {
        throw new Error("No selected topics available for practice");
      }
      setSessionItems(json.items);
      setSessionIndex(0);
      setSessionResults([]);
      setSummaryOpen(false);
      setPickerOpen(false);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : "Failed to start");
    } finally {
      setLoadingSession(false);
    }
  }

  const current = sessionItems?.[sessionIndex] ?? null;

  function closeSession() {
    setSessionItems(null);
    setSessionIndex(0);
    setSessionResults([]);
    setSummaryOpen(false);
  }

  function finishAndShowSummary(result: SessionResult) {
    setSessionResults((prev) => [...prev, result]);
    setSessionItems(null);
    setSessionIndex(0);
    setSummaryOpen(true);
  }

  function handleQuizContinue(score: number, maxScore: number) {
    if (!current || !sessionItems) return;
    const entry: SessionResult = {
      topicId: current.topicId,
      title: current.title,
      score,
      maxScore,
    };
    if (sessionIndex + 1 >= sessionItems.length) {
      finishAndShowSummary(entry);
      return;
    }
    setSessionResults((prev) => [...prev, entry]);
    setSessionIndex((i) => i + 1);
  }

  function skipNotesOnly() {
    if (!current || !sessionItems) return;
    const entry: SessionResult = {
      topicId: current.topicId,
      title: current.title,
      score: 0,
      maxScore: 0,
      skipped: true,
    };
    if (sessionIndex + 1 >= sessionItems.length) {
      finishAndShowSummary(entry);
      return;
    }
    setSessionResults((prev) => [...prev, entry]);
    setSessionIndex((i) => i + 1);
  }

  // Preselected count display for the dialog
  const preselectedBaselineCount =
    pickerMode === "weak"
      ? weakTopics.length
      : pickerMode === "needs_practice"
        ? needsPracticeTopics.length
        : Math.min(practiceTopics.filter((t) => t.hasQuiz).length, 5);

  // Layout decision: exactly 1 upcoming exam vs multiple vs 0
  const hasSingleExam = exams.length === 1;
  const singleExam = hasSingleExam ? exams[0] : null;

  return (
    <div className="space-y-6">
      <StudentPageHero
        icon={CalendarDays}
        title="Exam Prep"
        subtitle="Revision mode using your school's content."
        meta={
          <span
            className="inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: STUDENT_ACCENT_SOFT, color: STUDENT_ACCENT }}
          >
            {countLabel}
          </span>
        }
      />

      {/* When exactly 1 upcoming exam: High-priority balanced banner */}
      {singleExam ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: STUDENT_ACCENT_SOFT, color: STUDENT_ACCENT }}
              >
                <CalendarDays className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Upcoming Examination
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${daysLeftPill(singleExam.daysLeft).className}`}
                  >
                    {daysLeftPill(singleExam.daysLeft).label}
                  </span>
                </div>
                <h3 className="mt-1 truncate text-base sm:text-lg font-bold text-slate-900">
                  <Link
                    href={ctx.sitePath(`student/exam-prep/${singleExam.id}`)}
                    className="hover:underline hover:text-[var(--sp-brand,#2563EB)] transition"
                  >
                    {singleExam.title}
                  </Link>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {singleExam.subjectName ? (
                    <span className="font-medium text-slate-700">{singleExam.subjectName} · </span>
                  ) : null}
                  {formatDate(singleExam.examAt)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 pt-1 sm:pt-0">
              <Link
                href={ctx.sitePath(`student/exam-prep/${singleExam.id}`)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sp-brand,#2563EB)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
                title="View full exam brief and syllabus mapping"
              >
                View exam brief
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Main Grid: Responsive 2-column layout */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* If multiple exams or no exams, render the upcoming exams timeline column */}
        {!hasSingleExam ? (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-slate-700">
                Upcoming exams
              </h2>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                {exams.length}
              </span>
            </div>

            {exams.length === 0 ? (
              <StudentEmptyState
                title="No upcoming exams"
                description="When your school schedules unit tests, they will show up here with countdown pills."
              />
            ) : (
              <ol className="relative space-y-3 border-l-2 border-[var(--sp-brand-border,#E2E8F0)] pl-5">
                {exams.map((exam, i) => {
                  const pill = daysLeftPill(exam.daysLeft);
                  return (
                    <li key={exam.id} className="relative">
                      <span
                        className="absolute -left-[1.55rem] top-5 flex h-3.5 w-3.5 rounded-full border-2 border-white shadow-xs"
                        style={{
                          backgroundColor:
                            i === 0 ? STUDENT_ACCENT : "var(--sp-brand-border, #CBD5E1)",
                        }}
                      />
                      <StudentLiftCard className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                              style={{
                                backgroundColor: STUDENT_ACCENT_SOFT,
                                color: STUDENT_ACCENT,
                              }}
                            >
                              <CalendarDays className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">
                                <Link
                                  href={ctx.sitePath(`student/exam-prep/${exam.id}`)}
                                  className="hover:underline hover:text-[var(--sp-brand,#2563EB)] transition"
                                >
                                  {exam.title}
                                </Link>
                              </p>
                              {exam.subjectName ? (
                                <p className="mt-0.5 text-sm text-slate-600">
                                  {exam.subjectName}
                                </p>
                              ) : null}
                              <p className="mt-1 text-xs text-slate-400">
                                {formatDate(exam.examAt)}
                              </p>
                              <div className="mt-2.5">
                                <Link
                                  href={ctx.sitePath(`student/exam-prep/${exam.id}`)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sp-brand,#2563EB)] hover:underline"
                                >
                                  View exam brief
                                  <ArrowRight className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${pill.className}`}
                          >
                            {pill.label}
                          </span>
                        </div>
                      </StudentLiftCard>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        ) : null}

        {/* Practice column (Targeted Practice) */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-slate-700">
              {hasSingleExam ? "Targeted Practice" : "Practice"}
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              {weakTopics.length > 0 ? (
                <span>{weakTopics.length} to review</span>
              ) : null}
              {needsPracticeTopics.length > 0 ? (
                <span>• {needsPracticeTopics.length} unattempted</span>
              ) : null}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {/* 1. Weak Topics */}
            <button
              type="button"
              onClick={() => openPicker("weak")}
              className="group flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3.5 text-left transition hover:bg-slate-50/70"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: STUDENT_ACCENT_SOFT, color: STUDENT_ACCENT }}
              >
                <Target className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    Weak topics
                  </span>
                  {weakTopics.length > 0 ? (
                    <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                      {weakTopics.length} to review
                    </span>
                  ) : (
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      None (&lt;60%)
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                  {weakTopics.length > 0
                    ? "Review topics with recent quiz scores below 60%"
                    : "No quiz scores below 60% — great work!"}
                </span>
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold"
                style={{ color: STUDENT_ACCENT }}
              >
                Start
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </button>

            {/* 2. Needs Practice */}
            <button
              type="button"
              onClick={() => openPicker("needs_practice")}
              className="group flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3.5 text-left transition hover:bg-slate-50/70"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Sparkles className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    Needs practice
                  </span>
                  {needsPracticeTopics.length > 0 ? (
                    <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                      {needsPracticeTopics.length} available
                    </span>
                  ) : (
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      All attempted
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                  {needsPracticeTopics.length > 0
                    ? "Published quizzes you have not attempted yet"
                    : "All published topic quizzes have been attempted"}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-600">
                Start
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </button>

            {/* 3. Continue Learning */}
            <Link
              href={ctx.sitePath(resolvedContinueHref)}
              className={`group flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50/70 ${
                !hasSingleExam ? "border-b border-slate-100" : ""
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <BookOpen className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    Continue learning
                  </span>
                  {continueLearningTopics.length > 0 ? (
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                      {continueLearningTopics.length} in progress
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                  {continueLearningTopics.length > 0
                    ? `Resume ${continueLearningTopics[0].title} in Learn`
                    : "Open your syllabus to start reading new topics"}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-600">
                Resume
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>

            {/* If multiple or no exams, show other tools in this same card */}
            {!hasSingleExam
              ? OTHER_TOOLS.map((tool, i) => {
                  const href =
                    tool.id === "papers"
                      ? papersHref
                      : tool.id === "mock"
                        ? mockHref
                        : "student/learn";
                  return (
                    <Link
                      key={tool.id}
                      href={ctx.sitePath(href)}
                      className={`group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/70 ${
                        i < OTHER_TOOLS.length - 1 ? "border-b border-slate-100" : ""
                      }`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                        <tool.Icon className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="text-sm font-semibold text-slate-900">
                          {tool.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                          {tool.description}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-400 group-hover:text-slate-600">
                        {tool.cta}
                        <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  );
                })
              : null}
          </div>
        </section>

        {/* When exactly 1 exam: Secondary balanced column for Revision Resources */}
        {hasSingleExam ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-slate-700">
                Revision Resources
              </h2>
              <span className="text-xs text-slate-400">Exam material</span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              {OTHER_TOOLS.map((tool) => {
                const href =
                  tool.id === "papers"
                    ? papersHref
                    : tool.id === "mock"
                      ? mockHref
                      : "student/learn";
                return (
                  <Link
                    key={tool.id}
                    href={ctx.sitePath(href)}
                    className="group flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 transition hover:bg-slate-50/70"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <tool.Icon className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-sm font-semibold text-slate-900">
                        {tool.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                        {tool.description}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-400 group-hover:text-slate-600">
                      {tool.cta}
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                );
              })}

              <Link
                href={ctx.sitePath("student/learn")}
                className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/70"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <BookOpen className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-sm font-semibold text-slate-900">
                    Browse all subjects
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                    Review chapters, diagrams and teacher notes across your syllabus
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-400 group-hover:text-slate-600">
                  Learn
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            </div>
          </section>
        ) : null}
      </div>

      {/* Practice Topic Selector Dialog (Unified, Reusable Component) */}
      <PracticeTopicSelectorDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        pickerMode={pickerMode}
        selectedIds={selectedIds}
        listForPicker={listForPicker}
        preselectedCount={preselectedBaselineCount}
        showAll={showAll}
        onToggleShowAll={() => setShowAll((v) => !v)}
        onToggleId={toggleId}
        onSelectAll={handleSelectAll}
        onClearAll={handleClearAll}
        onStart={() => void startPractice()}
        loadingSession={loadingSession}
        sessionError={sessionError}
      />

      {/* Multi-topic Practice Session Runner (Preserved) */}
      {sessionItems && current ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-[2px]">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-400">
                  {sessionIndex + 1} of {sessionItems.length}
                  {current.subjectName ? ` · ${current.subjectName}` : ""}
                </p>
                <p className="truncate text-base font-semibold tracking-tight text-slate-900">
                  {current.title}
                </p>
              </div>
              <button
                type="button"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                onClick={closeSession}
                aria-label="Exit practice"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {current.quiz ? (
                <StudentQuizPanel
                  key={current.quiz.id}
                  quiz={current.quiz}
                  autoStart
                  skipLastAttempt
                  embedded
                  continueLabel={
                    sessionIndex + 1 >= sessionItems.length
                      ? "Finish"
                      : "Next topic"
                  }
                  onContinue={({ score, maxScore }) =>
                    handleQuizContinue(score, maxScore)
                  }
                />
              ) : (
                <div className="py-8 text-center">
                  <p className="text-sm font-semibold text-slate-900">
                    No quiz on this topic yet
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Open notes in Learn, then continue.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Link
                      href={ctx.sitePath(`student/learn/${current.slug}`)}
                      className="rounded-xl bg-[var(--sp-brand,#2563EB)] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      Open notes
                    </Link>
                    <button
                      type="button"
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      onClick={skipNotesOnly}
                    >
                      {sessionIndex + 1 >= sessionItems.length
                        ? "Finish"
                        : "Next"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Practice Summary Dialog (Preserved) */}
      {summaryOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="presentation"
          onClick={closeSession}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Practice summary"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <p className="text-sm font-semibold text-slate-900">
                Practice complete
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {sessionResults.filter((r) => !r.skipped).length} quiz
                {sessionResults.filter((r) => !r.skipped).length === 1
                  ? ""
                  : "zes"}{" "}
                attempted
              </p>
            </div>
            <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto">
              {sessionResults.map((r) => (
                <li
                  key={r.topicId}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <span className="min-w-0 truncate text-sm font-medium text-slate-900">
                    {r.title}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--sp-brand-text,#1D4ED8)]">
                    {r.skipped
                      ? "Notes"
                      : `${r.score}/${r.maxScore} (${Math.round(
                          (r.score / Math.max(r.maxScore, 1)) * 100,
                        )}%)`}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-4">
              <button
                type="button"
                className="rounded-xl bg-[var(--sp-brand,#2563EB)] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                onClick={closeSession}
              >
                Done
              </button>
              <button
                type="button"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => {
                  setSummaryOpen(false);
                  openPicker();
                }}
              >
                Practice again
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Reusable Practice Topic Selector Dialog
 * Shared identically between Weak Topics and Needs Practice selections.
 * Content-driven height for short lists, constrained scrolling for long lists.
 */
function PracticeTopicSelectorDialog({
  open,
  onClose,
  pickerMode,
  selectedIds,
  listForPicker,
  preselectedCount,
  showAll,
  onToggleShowAll,
  onToggleId,
  onSelectAll,
  onClearAll,
  onStart,
  loadingSession,
  sessionError,
}: {
  open: boolean;
  onClose: () => void;
  pickerMode: PickerMode;
  selectedIds: string[];
  listForPicker: StudentPracticeTopic[];
  preselectedCount: number;
  showAll: boolean;
  onToggleShowAll: () => void;
  onToggleId: (id: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onStart: () => void;
  loadingSession: boolean;
  sessionError: string;
}) {
  if (!open) return null;

  const title =
    pickerMode === "needs_practice"
      ? "Select topics to practice"
      : pickerMode === "weak"
        ? "Select weak topics to review"
        : "Select topics from syllabus";

  const subtitle =
    pickerMode === "needs_practice"
      ? `${preselectedCount} unattempted ${preselectedCount === 1 ? "topic" : "topics"} preselected. Customize your selection below.`
      : pickerMode === "weak"
        ? `${preselectedCount} ${preselectedCount === 1 ? "topic" : "topics"} with recent quiz scores below 60% preselected.`
        : "Browse topics with available quizzes to build a focused practice session.";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Fixed at top */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          </div>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Toolbar: Counter + Quick Actions (Select all / Clear all / Filter toggle) */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs">
          <span className="font-medium text-slate-700">
            <span className="font-semibold text-slate-900">{selectedIds.length}</span>{" "}
            of {listForPicker.length} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSelectAll}
              className="font-medium text-[var(--sp-brand,#2563EB)] hover:underline"
            >
              Select all
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={onClearAll}
              className="font-medium text-slate-500 hover:text-slate-800 hover:underline"
            >
              Clear all
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
              onClick={onToggleShowAll}
            >
              {showAll
                ? pickerMode === "needs_practice"
                  ? "Show unattempted only"
                  : "Show weak only"
                : "Browse all topics"}
            </button>
          </div>
        </div>

        {/* Scrollable list: Reduced row height, restrained selection */}
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 py-3 max-h-[380px] sm:max-h-[420px]">
          {listForPicker.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-slate-500">
              {showAll
                ? "No topics in your syllabus yet."
                : pickerMode === "needs_practice"
                  ? "All available quizzes have been attempted. Browse all topics to practice again."
                  : "No weak topics right now — browse all topics to practice."}
            </p>
          ) : (
            listForPicker.map((topic) => {
              const checked = selectedIds.includes(topic.id);
              return (
                <label
                  key={topic.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
                    checked
                      ? "border-slate-300 bg-slate-50/90 text-slate-900 shadow-2xs"
                      : "border-slate-150 bg-white text-slate-700 hover:border-slate-200 hover:bg-slate-50/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[var(--sp-brand,#2563EB)] focus:ring-[var(--sp-brand,#2563EB)]/20 cursor-pointer"
                    checked={checked}
                    onChange={() => onToggleId(topic.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-medium text-slate-900 leading-snug">
                        {topic.number ? `${topic.number} ` : ""}
                        {topic.title}
                      </span>
                      {topic.hasQuiz &&
                      topic.lastQuizPercent !== null &&
                      topic.lastQuizPercent < 60 ? (
                        <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          Weak ({topic.lastQuizPercent}%)
                        </span>
                      ) : topic.hasQuiz && topic.lastQuizPercent === null ? (
                        <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                          Needs practice
                        </span>
                      ) : topic.progressPercent > 0 &&
                        topic.progressPercent < 100 ? (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                          In progress ({topic.progressPercent}%)
                        </span>
                      ) : null}
                      {!topic.hasQuiz ? (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          Notes only
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                      {topic.subjectName}
                      {topic.chapterName ? ` · ${topic.chapterName}` : ""}
                      {topic.reason ? ` · ${topic.reason}` : ""}
                    </span>
                  </span>
                </label>
              );
            })
          )}
        </div>

        {sessionError ? (
          <p className="border-t border-red-100 bg-red-50/50 px-5 py-2 text-xs text-red-600">
            {sessionError}
          </p>
        ) : null}

        {/* Footer: Fixed at bottom with explicit ready count and disabled Start state */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3.5">
          <span className="text-xs text-slate-500">
            {selectedIds.length === 0 ? (
              <span className="text-amber-600 font-medium">Select at least one topic</span>
            ) : (
              <span>
                <strong className="text-slate-800">{selectedIds.length}</strong>{" "}
                {selectedIds.length === 1 ? "topic" : "topics"} ready
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sp-brand,#2563EB)] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={selectedIds.length === 0 || loadingSession}
              onClick={onStart}
            >
              {loadingSession ? "Starting practice…" : "Start practice"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
