"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Inbox,
  Info,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { ExamFocusGuard } from "@/presentation/components/templates/seniors/student/ExamFocusGuard";
import {
  SeniorsCard,
  SeniorsEmptyState,
  SeniorsProgressRing,
} from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { RichHtmlContent } from "@/presentation/components/practice/RichHtmlContent";
import { AssignmentCorrectedWork } from "@/presentation/components/templates/seniors/grading/AssignmentImageCorrections";
import type { AssignmentCorrectionPage, SeniorsHomeworkItem, SeniorsQuizQuestion } from "@/domain/seniors/types";
import { isRenderableImageUrl } from "@/domain/seniors/topic-diagrams";
import { uploadSeniorsAttachment } from "@/application/services/seniors-media-upload";
import { formatDate, formatDateTime } from "@/shared/lib/format-date";
import { sanitizeHrefUrl, sanitizeIframeSrcUrl, sanitizeImageSrcUrl } from "@/shared/lib/html-sanitize";
import { pingSeniorsGamification } from "@/presentation/components/templates/seniors/gamification/ping-seniors-gamification";
import { cn } from "@/shared/lib/utils";
import { StudentHeaderActions } from "@/presentation/components/templates/seniors/student/StudentHeaderActions";

const INPUT =
  "w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[var(--sp-brand)] focus:outline-none";
const BTN_PRIMARY =
  "rounded-lg bg-[var(--sp-brand)] px-4 py-2 text-sm font-semibold text-[var(--sp-on-brand)] hover:bg-[var(--sp-brand-hover)] disabled:opacity-60 transition";
const BTN_GHOST =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60 transition";

type ListFilter = "todo" | "submitted" | "graded" | "all" | "returned";

function getSubjectBadge(name: string): { bg: string; text: string; border: string } {
  const norm = name.toLowerCase();
  if (norm.includes("math")) return { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" };
  if (norm.includes("phys")) return { bg: "bg-sky-50", text: "text-sky-700", border: "border-sky-200" };
  if (norm.includes("chem")) return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" };
  if (norm.includes("bio")) return { bg: "bg-teal-50", text: "text-teal-700", border: "border-teal-200" };
  if (norm.includes("eng") || norm.includes("lit") || norm.includes("lang"))
    return { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200" };
  if (norm.includes("comp") || norm.includes("cs"))
    return { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" };
  if (norm.includes("art")) return { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200" };
  if (norm.includes("hist") || norm.includes("geo") || norm.includes("social"))
    return { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" };
  return { bg: "bg-gray-100", text: "text-gray-700", border: "border-gray-200" };
}

export function getHomeworkCardStatus(hw: SeniorsHomeworkItem): {
  deadlineBadge: { text: string; className: string } | null;
  submissionBadge: { text: string; className: string } | null;
  actionLabel: string;
} {
  const isPending = !hw.submissionStatus || hw.submissionStatus === "pending";
  const isSubmitted = hw.submissionStatus === "submitted";
  const isGraded = hw.submissionStatus === "graded";

  const hasDraft = Boolean(
    hw.hasDraft ??
    (hw.answerText?.trim() ||
      (Array.isArray(hw.attachmentUrls) && hw.attachmentUrls.length > 0) ||
      ("draftSaved" in hw && Boolean((hw as Record<string, unknown>).draftSaved))),
  );

  // 1. Deadline Status: evaluated independently, displayed for unsubmitted work
  let deadlineBadge: { text: string; className: string } | null = null;
  if (isPending) {
    if (hw.status === "overdue") {
      deadlineBadge = {
        text: "Overdue",
        className: "border-rose-200 bg-rose-50 text-rose-800 font-semibold",
      };
    } else if (hw.status === "due_today") {
      deadlineBadge = {
        text: "Due Today",
        className: "border-amber-200 bg-amber-50 text-amber-800 font-semibold",
      };
    } else if (hw.status === "due_soon") {
      deadlineBadge = {
        text: "Due Soon",
        className: "border-orange-200 bg-orange-50 text-orange-800 font-medium",
      };
    } else {
      deadlineBadge = {
        text: "Assigned",
        className: "border-stone-200 bg-stone-100 text-stone-700 font-medium",
      };
    }
  }

  // 2. Submission Status: evaluated independently
  let submissionBadge: { text: string; className: string } | null = null;
  if (isGraded) {
    submissionBadge = {
      text: hw.score != null ? `Graded · ${hw.score}${hw.maxMarks == null ? "" : `/${hw.maxMarks}`}` : "Graded",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold",
    };
  } else if (isSubmitted) {
    submissionBadge = {
      text: "Submitted",
      className: "border-sky-200 bg-sky-50 text-sky-800 font-semibold",
    };
  } else if (hasDraft) {
    submissionBadge = {
      text: "Draft Saved",
      className: "border-purple-200 bg-purple-50 text-purple-800 font-semibold",
    };
  }

  // 3. One Contextual Action:
  // - No draft: Start Assignment.
  // - Draft exists: Continue Working.
  // - Submitted: View Submission.
  // - Graded: View Evaluation.
  let actionLabel = "Start Assignment";
  if (isGraded) {
    actionLabel = "View Evaluation";
  } else if (isSubmitted) {
    actionLabel = "View Submission";
  } else if (hasDraft) {
    actionLabel = "Continue Working";
  } else {
    actionLabel = "Start Assignment";
  }

  return { deadlineBadge, submissionBadge, actionLabel };
}

export function getCardActionMeta(hw: SeniorsHomeworkItem): {
  label: string;
  urgencyBadge: { text: string; className: string };
} {
  const status = getHomeworkCardStatus(hw);
  const primaryBadge = status.submissionBadge ?? status.deadlineBadge ?? {
    text: "Assigned",
    className: "bg-gray-100 text-gray-700 border-gray-200",
  };
  return {
    label: status.actionLabel,
    urgencyBadge: primaryBadge,
  };
}

export function StudentHomeworkListClient({ items }: { items: SeniorsHomeworkItem[] }) {
  const ctx = useSeniorsSite();
  const [filter, setFilter] = useState<ListFilter>("todo");
  const [query, setQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");

  const todoItems = useMemo(
    () => items.filter((h) => !h.submissionStatus || h.submissionStatus === "pending"),
    [items],
  );

  const submittedItems = useMemo(
    () => items.filter((h) => h.submissionStatus === "submitted"),
    [items],
  );

  const gradedItems = useMemo(
    () => items.filter((h) => h.submissionStatus === "graded"),
    [items],
  );

  const overdueCount = useMemo(
    () => todoItems.filter((h) => h.status === "overdue").length,
    [todoItems],
  );

  const dueTodayCount = useMemo(
    () => todoItems.filter((h) => h.status === "due_today").length,
    [todoItems],
  );

  const hasUrgentWork = overdueCount > 0 || dueTodayCount > 0;

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    items.forEach((h) => {
      if (h.subjectName) set.add(h.subjectName);
    });
    return Array.from(set).sort();
  }, [items]);

  const currentViewBase = useMemo(() => {
    switch (filter) {
      case "todo":
        return todoItems;
      case "submitted":
        return submittedItems;
      case "graded":
      case "returned":
        return gradedItems;
      case "all":
      default:
        return items;
    }
  }, [filter, todoItems, submittedItems, gradedItems, items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return currentViewBase.filter((h) => {
      const matchesSearch =
        !q ||
        h.title.toLowerCase().includes(q) ||
        h.subjectName.toLowerCase().includes(q) ||
        h.chapterName.toLowerCase().includes(q);

      const matchesSubject =
        selectedSubject === "all" || h.subjectName === selectedSubject;

      return matchesSearch && matchesSubject;
    });
  }, [currentViewBase, query, selectedSubject]);

  const tabs: { id: ListFilter; label: string; count: number }[] = [
    { id: "todo", label: "To Do", count: todoItems.length },
    { id: "submitted", label: "Submitted", count: submittedItems.length },
    { id: "graded", label: "Graded", count: gradedItems.length },
    { id: "all", label: "All", count: items.length },
  ];

  return (
    <div className="relative space-y-6 pb-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sp-muted,#6B7280)]">
            Academic Work Management
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--sp-text-strong,#111827)] sm:text-3xl">
            Classwork
          </h1>
          <p className="mt-1 text-sm text-[var(--sp-muted,#6B7280)]">
            Organize coursework, track deadlines, submit assignments, and review teacher feedback.
          </p>
        </div>
        <StudentHeaderActions ctx={ctx} />
      </header>

      {/* ── Summary Counter Cards ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setFilter("todo")}
          className={cn(
            "flex items-center gap-4 rounded-2xl border p-4 text-left transition",
            filter === "todo"
              ? "border-[var(--sp-brand)] bg-[#F8FAFC] shadow-sm ring-1 ring-[var(--sp-brand)]"
              : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:shadow-sm",
          )}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-100">
            <Clock className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
              {todoItems.length}
            </p>
            <p className="text-xs font-semibold text-[#4B5563]">To Do</p>
            <p className="text-[11px] text-[#6B7280]">Pending completion</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("submitted")}
          className={cn(
            "flex items-center gap-4 rounded-2xl border p-4 text-left transition",
            filter === "submitted"
              ? "border-[var(--sp-brand)] bg-[#F8FAFC] shadow-sm ring-1 ring-[var(--sp-brand)]"
              : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:shadow-sm",
          )}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
            <Inbox className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
              {submittedItems.length}
            </p>
            <p className="text-xs font-semibold text-[#4B5563]">Submitted</p>
            <p className="text-[11px] text-[#6B7280]">Under evaluation</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("graded")}
          className={cn(
            "flex items-center gap-4 rounded-2xl border p-4 text-left transition",
            filter === "graded" || filter === "returned"
              ? "border-[var(--sp-brand)] bg-[#F8FAFC] shadow-sm ring-1 ring-[var(--sp-brand)]"
              : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:shadow-sm",
          )}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
            <FileCheck className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
              {gradedItems.length}
            </p>
            <p className="text-xs font-semibold text-[#4B5563]">Graded</p>
            <p className="text-[11px] text-[#6B7280]">Evaluation completed</p>
          </div>
        </button>
      </div>

      {/* ── Needs Your Attention: Compact Priority Summary (No Duplicate Cards) ── */}
      {hasUrgentWork && (filter === "todo" || filter === "all") ? (
        <section
          aria-label="Needs Your Attention"
          className="flex flex-col gap-3.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 transition sm:flex-row sm:items-center sm:justify-between shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-100 text-rose-700">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-950">
                Needs Your Attention
              </p>
              <p className="text-sm font-medium text-rose-900 mt-0.5">
                {overdueCount > 0 && dueTodayCount > 0
                  ? `${overdueCount} ${overdueCount === 1 ? "assignment is" : "assignments are"} overdue and ${dueTodayCount} ${dueTodayCount === 1 ? "is" : "are"} due today.`
                  : overdueCount > 0
                    ? `${overdueCount} ${overdueCount === 1 ? "assignment is" : "assignments are"} past the submission deadline.`
                    : `${dueTodayCount} ${dueTodayCount === 1 ? "assignment is" : "assignments are"} due today.`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (filter !== "todo") setFilter("todo");
                setSelectedSubject("all");
                setQuery("");
                const el = document.getElementById("main-assignment-list");
                if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-800 shadow-xs hover:bg-rose-50 hover:border-rose-400 transition"
            >
              <span>{overdueCount > 0 ? "View Overdue Work" : "View Due Today Work"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      ) : null}

      {/* ── Filters & Search ── */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Tabs — role="tablist" / role="tab" for screen-reader keyboard navigation */}
          <div
            role="tablist"
            aria-label="Assignment views"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1"
          >
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    active
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280] hover:text-[#111827]",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums",
                      active
                        ? "bg-[#F3F4F6] text-[#111827]"
                        : "bg-[#E5E7EB] text-[#4B5563]",
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              aria-label="Search assignments"
              placeholder="Search assignments…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={cn(INPUT, "pl-9 text-xs")}
            />
          </div>
        </div>

        {/* Subject Pills */}
        {availableSubjects.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedSubject("all")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                selectedSubject === "all"
                  ? "border-[var(--sp-brand)] bg-[var(--sp-brand)] text-[var(--sp-on-brand)]"
                  : "border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]",
              )}
            >
              All Subjects
            </button>
            {availableSubjects.map((sub) => {
              const isSel = selectedSubject === sub;
              return (
                <button
                  key={`pill-${sub}`}
                  type="button"
                  onClick={() => setSelectedSubject(sub)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition",
                    isSel
                      ? "border-[var(--sp-brand)] bg-[var(--sp-brand)] text-[var(--sp-on-brand)]"
                      : "border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]",
                  )}
                >
                  {sub}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* ── Assignment Cards List (Single Source of Truth) ── */}
      {filtered.length === 0 ? (
        <SeniorsEmptyState
          title={query ? "No matching assignments" : "No assignments in this view"}
          description={
            query
              ? "Try adjusting your search terms or subject filter."
              : filter === "todo"
                ? "You're all caught up! No pending assignments right now."
                : filter === "submitted"
                  ? "No assignments currently awaiting teacher evaluation."
                  : filter === "graded" || filter === "returned"
                    ? "No graded assignments yet."
                    : "No assignments have been published yet."
          }
        />
      ) : (
        <div id="main-assignment-list" className="space-y-3">
          {filtered.map((hw) => {
            const badge = getSubjectBadge(hw.subjectName);
            const cardStatus = getHomeworkCardStatus(hw);
            const isOverduePending =
              hw.status === "overdue" &&
              (!hw.submissionStatus || hw.submissionStatus === "pending");

            return (
              <div
                key={`hw-item-${hw.id}`}
                id={`hw-item-${hw.id}`}
                className={cn(
                  "group relative flex flex-col justify-between gap-4 rounded-2xl border bg-white p-5 transition hover:shadow-xs sm:flex-row sm:items-center",
                  isOverduePending
                    ? "border-rose-200/90 hover:border-rose-300"
                    : "border-stone-200 hover:border-stone-300",
                )}
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Subject badge */}
                    <span
                      className={cn(
                        "rounded-md border px-2.5 py-0.5 text-xs font-medium",
                        badge.bg,
                        badge.text,
                        badge.border,
                      )}
                    >
                      {hw.subjectName}
                    </span>

                    {/* Chapter Name */}
                    {hw.chapterName ? (
                      <span className="text-xs text-stone-500 font-medium">
                        · {hw.chapterName}
                      </span>
                    ) : null}

                    {/* Deadline Status Badge */}
                    {cardStatus.deadlineBadge ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]",
                          cardStatus.deadlineBadge.className,
                        )}
                      >
                        {cardStatus.deadlineBadge.text === "Overdue" ? (
                          <Clock className="h-3 w-3 text-rose-600" />
                        ) : cardStatus.deadlineBadge.text === "Due Today" ? (
                          <Clock className="h-3 w-3 text-amber-600" />
                        ) : null}
                        <span>{cardStatus.deadlineBadge.text}</span>
                      </span>
                    ) : null}

                    {/* Submission Status Badge (Strictly Independent from Deadline Status) */}
                    {cardStatus.submissionBadge ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]",
                          cardStatus.submissionBadge.className,
                        )}
                      >
                        {cardStatus.submissionBadge.text.startsWith("Graded") ? (
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        ) : cardStatus.submissionBadge.text === "Submitted" ? (
                          <Inbox className="h-3 w-3 text-sky-600" />
                        ) : cardStatus.submissionBadge.text === "Draft Saved" ? (
                          <FileText className="h-3 w-3 text-purple-600" />
                        ) : null}
                        <span>{cardStatus.submissionBadge.text}</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Assignment Title */}
                  <Link
                    href={ctx.sitePath(`student/homework/${hw.id}`)}
                    className="block text-base font-bold text-stone-900 transition group-hover:text-[var(--sp-brand)]"
                  >
                    {hw.title}
                  </Link>

                  {/* Academic Metadata Row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-stone-400" />
                      <span>Due {formatDate(hw.dueAt)}</span>
                    </span>

                    {hw.questionCount > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <HelpCircle className="h-3.5 w-3.5 text-stone-400" />
                        <span>
                          {hw.questionCount} {hw.questionCount === 1 ? "question" : "questions"}
                        </span>
                      </span>
                    ) : null}

                    {hw.maxMarks != null && hw.score == null ? <span>Maximum: {hw.maxMarks} marks</span> : null}
                    {hw.score != null ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Score: {hw.score}{hw.maxMarks == null ? "" : `/${hw.maxMarks}`}</span>
                      </span>
                    ) : null}

                    {hw.feedback?.trim() ? (
                      <span className="inline-flex items-center gap-1 text-stone-500">
                        <FileText className="h-3.5 w-3.5 text-stone-400" />
                        <span>Teacher feedback included</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Contextual Action Button */}
                <div className="flex shrink-0 items-center justify-between border-t border-stone-100 pt-3 sm:border-t-0 sm:pt-0">
                  <Link
                    href={ctx.sitePath(`student/homework/${hw.id}`)}
                    className={cn(
                      BTN_PRIMARY,
                      "inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap",
                    )}
                  >
                    <span>{cardStatus.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export type HomeworkDetailData = {
  id: string;
  title: string;
  description: string;
  subjectName: string;
  chapterName: string;
  dueAt: Date | string;
  assignedAt?: Date | string | null;
  teacherName?: string | null;
  questionCount: number;
  maxMarks?: number | null;
  attachmentUrls?: string[];
  status: string;
  submissionStatus: "pending" | "submitted" | "graded";
  answerText: string;
  submissionAttachmentUrls?: string[];
  corrections?: unknown;
  score: number | null;
  feedback: string;
  hasDraft?: boolean;
  draft?: {
    id: string;
    answerText: string;
    attachmentUrls: string[];
    updatedAt: string | Date;
    version?: number;
  } | null;
};

type UploadedFileItem = {
  id: string;
  url: string;
  name: string;
  size?: number;
  status: "uploading" | "ready" | "error";
  error?: string;
};

function formatSavedTime(date: Date | string): string {
  try {
    const d = typeof date === "string" ? new Date(date) : date;
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileNameFromUrl(url: string, fallbackIndex = 0): string {
  try {
    const raw = url.split("/").pop() || "";
    const decoded = decodeURIComponent(raw);
    const clean = decoded.replace(/^\d{10,13}[-_]/, "");
    return clean || `Attachment ${fallbackIndex + 1}`;
  } catch {
    return `Attachment ${fallbackIndex + 1}`;
  }
}

function isPdfUrl(url: string): boolean {
  return url.toLowerCase().includes(".pdf") || url.includes("application/pdf");
}

function getSubmissionStatus(
  hw: HomeworkDetailData,
  hasDraftSaved: boolean,
): { label: string; className: string } | null {
  if (hw.submissionStatus === "graded") {
    return {
      label: hw.score != null ? `Graded · ${hw.score}${hw.maxMarks == null ? "" : `/${hw.maxMarks}`}` : "Graded",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800 font-medium",
    };
  }
  if (hw.submissionStatus === "submitted") {
    return {
      label: "Submitted",
      className: "border-sky-200 bg-sky-50 text-sky-800 font-medium",
    };
  }
  if (hasDraftSaved) {
    return {
      label: "Draft Saved",
      className: "border-purple-200 bg-purple-50 text-purple-800 font-medium",
    };
  }
  return null;
}

export function StudentHomeworkDetailClient({
  homework,
}: {
  homework: HomeworkDetailData;
}) {
  const ctx = useSeniorsSite();
  const [answerText, setAnswerText] = useState(homework.answerText || "");
  const [confirmedSubmission, setConfirmedSubmission] = useState<Pick<HomeworkDetailData, "submissionStatus" | "answerText" | "submissionAttachmentUrls" | "score" | "feedback" | "corrections"> | null>(null);
  // Never label the local editor buffer as submitted. Only server records are final.
  const finalRecord = homework.submissionStatus === "graded" ? homework
    : confirmedSubmission ?? (homework.submissionStatus === "submitted" ? homework : null);
  const status = finalRecord?.submissionStatus ?? "pending";
  const [saving, setSaving] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [error, setError] = useState("");
  const score = status === "graded" ? finalRecord?.score ?? null : null;
  const feedback = status === "graded" ? finalRecord?.feedback ?? "" : "";
  const submittedFiles = (finalRecord?.submissionAttachmentUrls ?? []).map((url, i) => ({ id: `${url}-${i}`, url, name: getFileNameFromUrl(url, i) }));
  const [isConfirmingSubmit, setIsConfirmingSubmit] = useState(false);

  const isGraded = status === "graded";
  const isSubmitted = status === "submitted";
  const isPending = !isGraded && !isSubmitted;

  // Server-backed draft state
  const [draftStatus, setDraftStatus] = useState<"idle" | "unsaved" | "saving" | "saved" | "error">(
    homework.draft ? "saved" : "idle",
  );
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(() =>
    homework.draft?.updatedAt ? new Date(homework.draft.updatedAt) : null,
  );
  const lastSavedAtRef = useRef<Date | null>(
    homework.draft?.updatedAt ? new Date(homework.draft.updatedAt) : null,
  );
  const [conflictDraft, setConflictDraft] = useState<{
    id: string;
    answerText: string;
    attachmentUrls: string[];
    updatedAt: string;
  } | null>(null);
  const [draftError, setDraftError] = useState("");
  const draftVersionRef = useRef<number>(homework.draft?.version ?? 0);
  const saveSeqRef = useRef<number>(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lastSavedTextRef = useRef<string>(homework.draft?.answerText ?? homework.answerText ?? "");
  const answerTextRef = useRef(answerText);
  useEffect(() => {
    answerTextRef.current = answerText;
  }, [answerText]);

  // Initialize files with metadata
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>(() => {
    return (homework.submissionAttachmentUrls ?? []).map((url, i) => ({
      id: `${url}-${i}`,
      url,
      name: getFileNameFromUrl(url, i),
      status: "ready",
    }));
  });

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  const teacherFiles = homework.attachmentUrls ?? [];
  const subjectBadge = getSubjectBadge(homework.subjectName);

  const readyAttachmentUrls = useMemo(
    () => uploadedFiles.filter((f) => f.status === "ready").map((f) => f.url),
    [uploadedFiles],
  );

  const readyAttachmentUrlsRef = useRef(readyAttachmentUrls);
  useEffect(() => {
    readyAttachmentUrlsRef.current = readyAttachmentUrls;
  }, [readyAttachmentUrls]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const confirmServerSubmission = useCallback(async (record?: {
    status: string; answerText: string; attachmentUrls: string[]; score: number | null; feedback: string; corrections?: unknown;
  }) => {
    // A duplicate can be our lost response or a different device's work.
    // Read the authenticated, private record rather than guessing which one won.
    let final = record ? {
      submissionStatus: record.status, answerText: record.answerText,
      submissionAttachmentUrls: record.attachmentUrls, score: record.score,
      feedback: record.feedback, corrections: record.corrections,
    } : null;
    if (!final) {
      const res = await fetch(`/api/tenants/${ctx.tenant}/seniors/homework?id=${encodeURIComponent(homework.id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Could not confirm the submitted version. Please retry.");
      final = (await res.json()).assignment;
    }
    if (!final || (final.submissionStatus !== "submitted" && final.submissionStatus !== "graded") ||
        typeof final.answerText !== "string" || !Array.isArray(final.submissionAttachmentUrls)) {
      throw new Error("Could not confirm the submitted version. Please retry.");
    }
    // Invalidate outstanding draft callbacks so a late response cannot reopen final work.
    ++saveSeqRef.current;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = null;
    setConfirmedSubmission({ ...final, submissionStatus: final.submissionStatus });
    setDraftStatus("idle");
    setDraftError("");
    setConflictDraft(null);
    setIsConfirmingSubmit(false);
    setError("");
  }, [ctx.tenant, homework.id]);

  const persistDraft = useCallback(
    async (
      textToSave: string,
      urlsToSave: string[],
      expectedUpdatedAtOverride?: string | null,
    ) => {
      if (!isPending) return;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const seq = ++saveSeqRef.current;
      setDraftStatus("saving");
      setDraftError("");

      const expectedUpdatedAt =
        expectedUpdatedAtOverride !== undefined
          ? expectedUpdatedAtOverride
          : lastSavedAtRef.current
            ? lastSavedAtRef.current.toISOString()
            : null;

      try {
        const res = await fetch(`/api/tenants/${ctx.tenant}/seniors/homework/draft`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignmentId: homework.id,
            answerText: textToSave,
            attachmentUrls: urlsToSave,
            expectedUpdatedAt,
          }),
        });

        const json = await res.json();

        // Ignore stale response if an even newer save started
        if (seq !== saveSeqRef.current) return;

        if (!res.ok) {
          if (res.status === 409 && json.code === "DRAFT_CONFLICT") {
            if (json.serverDraft) {
              setConflictDraft(json.serverDraft);
            }
            setDraftStatus("error");
            setDraftError("A newer draft was saved from another session or device.");
            return;
          }
          if (json.code === "ALREADY_SUBMITTED") {
            await confirmServerSubmission();
            return;
          }
          throw new Error(json.error || "Failed to save draft");
        }

        if (json.draft) {
          const savedDate = new Date(json.draft.updatedAt);
          lastSavedAtRef.current = savedDate;
          lastSavedTextRef.current = textToSave;
          setLastSavedAt(savedDate);
          setConflictDraft(null);

          // Check if user kept editing while request was in flight
          const isLatest =
            answerTextRef.current === textToSave &&
            JSON.stringify(readyAttachmentUrlsRef.current) === JSON.stringify(urlsToSave);

          setDraftStatus(isLatest ? "saved" : "unsaved");
        }
      } catch (err) {
        if (seq !== saveSeqRef.current) return;
        setDraftStatus("error");
        setDraftError(err instanceof Error ? err.message : "Save failed");
      }
    },
    [ctx.tenant, homework.id, isPending, confirmServerSubmission],
  );

  function handleLoadLatestDraft() {
    if (!conflictDraft) return;
    setAnswerText(conflictDraft.answerText);
    answerTextRef.current = conflictDraft.answerText;
    lastSavedTextRef.current = conflictDraft.answerText;
    const date = new Date(conflictDraft.updatedAt);
    lastSavedAtRef.current = date;
    setLastSavedAt(date);

    setUploadedFiles(
      (conflictDraft.attachmentUrls ?? []).map((url, i) => ({
        id: `${url}-${i}`,
        url,
        name: getFileNameFromUrl(url, i),
        status: "ready",
      })),
    );

    setConflictDraft(null);
    setDraftStatus("saved");
    setDraftError("");
  }

  async function handleForceOverwriteDraft() {
    if (!conflictDraft) return;
    const latestServerToken = conflictDraft.updatedAt;
    setConflictDraft(null);
    // Overwrite sends the confirmed server draft's updatedAt token,
    // executing the standard atomic conditional update on the server.
    // Never bypasses concurrency checks.
    await persistDraft(answerTextRef.current, readyAttachmentUrlsRef.current, latestServerToken);
  }

  function handleAnswerChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const val = e.target.value;
    setAnswerText(val);
    if (isConfirmingSubmit) setIsConfirmingSubmit(false);
    if (!isPending) return;

    // Cancel the prior edit even if this change restores the saved text.
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (val !== lastSavedTextRef.current) {
      setDraftStatus("unsaved");
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void persistDraft(val, readyAttachmentUrlsRef.current);
      }, 1200);
    }
  }

  async function uploadFile(file: File | undefined, replaceId?: string) {
    if (!file) return;
    if (isConfirmingSubmit) setIsConfirmingSubmit(false);
    const tempId = `temp-${Date.now()}-${Math.random()}`;
    const newFileItem: UploadedFileItem = {
      id: tempId,
      url: "",
      name: file.name,
      size: file.size,
      status: "uploading",
    };

    // Keep the previous attachment until the replacement upload actually succeeds.
    // A disconnected or rejected upload must not remove previously saved work.
    if (!replaceId) {
      setUploadedFiles((prev) => [...prev, newFileItem]);
    }

    setUploadingCount((c) => c + 1);
    setError("");

    try {
      const url = await uploadSeniorsAttachment(ctx.tenant, file);
      setUploadedFiles((prev) =>
        prev.map((item) =>
          item.id === (replaceId ?? tempId) ? { ...newFileItem, url, status: "ready" } : item,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setUploadedFiles((prev) =>
        prev.map((item) =>
          item.id === tempId ? { ...item, status: "error", error: msg } : item,
        ),
      );
      setError(replaceId ? `Replacement failed; previous attachment kept. ${msg}` : msg);
    } finally {
      setUploadingCount((c) => Math.max(0, c - 1));
    }
  }

  function handleReplace(id: string) {
    setReplaceTargetId(id);
    if (replaceInputRef.current) {
      replaceInputRef.current.value = "";
      replaceInputRef.current.click();
    }
  }

  function handleRemove(index: number) {
    if (isConfirmingSubmit) setIsConfirmingSubmit(false);
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function turnIn(text = answerText) {
    if (uploadingCount > 0) {
      setError("Please wait for all file uploads to finish before submitting.");
      return;
    }
    const trimmedText = text.trim();
    if (!trimmedText && readyAttachmentUrls.length === 0) {
      setError("Please provide a written response or attach at least one file before submitting.");
      return;
    }
    // Cancel any pending debounced autosave so it cannot race with submission
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/tenants/${ctx.tenant}/seniors/homework`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId: homework.id,
          answerText: trimmedText || "Completed",
          attachmentUrls: readyAttachmentUrls,
          expectedUpdatedAt: lastSavedAtRef.current ? lastSavedAtRef.current.toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409 && json.code === "DRAFT_CONFLICT") {
          if (json.serverDraft) {
            setConflictDraft(json.serverDraft);
          }
          setDraftStatus("error");
          setDraftError("A newer draft was saved from another session. Please review before submitting.");
          setError("A newer version exists on the server. Please resolve the conflict before submitting.");
          return;
        }
        if (json.code === "ALREADY_SUBMITTED") {
          await confirmServerSubmission();
          return;
        }
        throw new Error(json.error || "Submission failed");
      }
      void pingSeniorsGamification(ctx.tenant, "homework");
      await confirmServerSubmission(json.submission);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSaving(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isConfirmingSubmit) {
      setIsConfirmingSubmit(true);
      return;
    }
    await turnIn(answerText);
  }

  const dueLabel = formatDateTime(homework.dueAt);
  const assignedLabel = homework.assignedAt ? formatDate(homework.assignedAt) : null;
  const isOverdue = homework.status === "overdue" && isPending;
  const wordCount = useMemo(() => {
    const t = answerText.trim();
    return t ? t.split(/\s+/).length : 0;
  }, [answerText]);
  const charCount = answerText.length;

  const hasContentEvidence = Boolean(answerText.trim() || readyAttachmentUrls.length > 0);
  const hasDraftContent = Boolean(
    homework.hasDraft ||
    homework.draft ||
    draftStatus === "saved" ||
    (isPending && hasContentEvidence)
  );
  const submissionStatus = getSubmissionStatus(homework, hasDraftContent);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* ── Top Header & Breadcrumb ── */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={ctx.sitePath("student/homework")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 transition hover:text-stone-900"
          >
            <ArrowRight className="h-3.5 w-3.5 rotate-180" />
            <span>Back to Classwork</span>
          </Link>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "rounded-md border px-2.5 py-0.5 text-xs font-medium",
                subjectBadge.bg,
                subjectBadge.text,
                subjectBadge.border,
              )}
            >
              {homework.subjectName}
            </span>
            {submissionStatus ? (
              <span
                className={cn(
                  "rounded-md border px-2.5 py-0.5 text-xs font-medium",
                  submissionStatus.className,
                )}
              >
                {submissionStatus.label}
              </span>
            ) : null}
          </div>
        </div>

        {/* Assignment Title & Academic Metadata Card */}
        <div className={`rounded-2xl border border-stone-200 p-5 shadow-xs sm:p-6 ${cardStyles.surface}`}>
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-1.5 max-w-3xl">
              {homework.chapterName ? (
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  {homework.chapterName}
                </p>
              ) : null}
              <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                {homework.title}
              </h1>
            </div>

            {/* Quick jump to submission on mobile */}
            <div className="block lg:hidden shrink-0">
              <a
                href="#student-workspace-panel"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <span>Jump to Work</span>
                <ArrowRight className="h-3 w-3" />
              </a>
            </div>
          </div>

          {/* Academic Metadata Row */}
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4 text-xs text-stone-600">
            <div
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1",
                isOverdue
                  ? "border-rose-200 bg-rose-50/70 text-rose-800 font-semibold"
                  : "border-stone-200 bg-stone-50 text-stone-700",
              )}
            >
              <Clock className={cn("h-3.5 w-3.5", isOverdue ? "text-rose-600" : "text-stone-500")} />
              <span>
                {isOverdue ? "Overdue · Deadline was " : "Due "}
                {dueLabel}
              </span>
            </div>

            {assignedLabel ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-stone-600">
                <Calendar className="h-3.5 w-3.5 text-stone-500" />
                <span>Assigned {assignedLabel}</span>
              </div>
            ) : null}

            {homework.teacherName ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-stone-700">
                <GraduationCap className="h-3.5 w-3.5 text-stone-500" />
                <span>Instructor: {homework.teacherName}</span>
              </div>
            ) : null}

            {homework.questionCount > 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-stone-700 font-medium">
                <HelpCircle className="h-3.5 w-3.5 text-stone-500" />
                <span>
                  {homework.questionCount} {homework.questionCount === 1 ? "Question" : "Questions"}
                </span>
              </div>
            ) : null}

            {homework.maxMarks != null && score == null ? <span>Maximum: {homework.maxMarks} marks</span> : null}
            {score != null ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Final Score: {score}{homework.maxMarks == null ? "" : `/${homework.maxMarks}`}</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* ── Main Two-Column Academic Workspace Layout ── */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* ════════ LEFT COLUMN: Assignment Brief & Teacher Resources (7 cols) ════════ */}
        <div className="space-y-6 lg:col-span-7">
          {/* Teacher Instructions Section */}
          <div className={`rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4 ${cardStyles.surface}`}>
            <div className="border-b border-stone-100 pb-3">
              <h2 className="text-base font-bold text-stone-900">Assignment Brief & Instructions</h2>
              <p className="text-xs text-stone-500 mt-0.5">Carefully review the prompt and guidelines before submitting your work.</p>
            </div>

            {homework.description?.trim() ? (
              <div className="space-y-3">
                <div className="prose prose-stone max-w-none text-sm leading-relaxed text-stone-800">
                  <RichHtmlContent
                    html={homework.description}
                    className="space-y-3 leading-relaxed text-stone-800"
                  />
                </div>
                {teacherFiles.length === 0 && homework.questionCount > 0 ? (
                  <p className="text-xs text-stone-500 border-t border-stone-100 pt-2.5 leading-relaxed">
                    {homework.questionCount} questions are indicated for this assignment, but separate question prompts or worksheets have not been provided here. Please follow your teacher&apos;s instructions.
                  </p>
                ) : null}
              </div>
            ) : teacherFiles.length > 0 ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700 space-y-1">
                <p className="font-semibold text-stone-900">Worksheet / Reference Document Assignment</p>
                <p className="leading-relaxed text-stone-600">
                  Question prompts and problem sets are contained in the teacher reference materials and worksheets attached below.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700 space-y-1">
                <p className="font-semibold text-stone-900">Questions Not Provided</p>
                <p className="leading-relaxed text-stone-600">
                  {homework.questionCount > 0
                    ? `${homework.questionCount} questions are indicated for this assignment, but separate question prompts or worksheets have not been provided here. Please follow your teacher's instructions.`
                    : "Separate question prompts or worksheets have not been provided here. Please follow your teacher's instructions."}
                </p>
              </div>
            )}
          </div>

          {/* Teacher Reference Materials & Worksheets */}
          {teacherFiles.length > 0 ? (
            <div className={`rounded-2xl border border-stone-200 p-6 shadow-xs space-y-4 ${cardStyles.surface}`}>
              <div className="border-b border-stone-100 pb-3">
                <h2 className="text-base font-bold text-stone-900">
                  Teacher Reference Materials & Worksheets ({teacherFiles.length})
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Official instructional materials, problem sets, and worksheets provided for this assignment.
                </p>
              </div>

              <div className="space-y-4">
                {teacherFiles.map((url, i) => {
                  const fileName = getFileNameFromUrl(url, i);
                  const isPdf = isPdfUrl(url);
                  return (
                    <div
                      key={`teacher-res-${i}`}
                      className="rounded-xl border border-stone-200 bg-stone-50/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="rounded-lg border border-stone-200 bg-white p-2">
                            <FileText className="h-4 w-4 text-stone-600" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-xs text-stone-900">
                              {fileName}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {isPdf ? "PDF Document / Worksheet" : "Reference Image"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {sanitizeHrefUrl(url) ? (
                            <>
                              <a
                                href={sanitizeHrefUrl(url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Preview</span>
                              </a>
                              <a
                                href={sanitizeHrefUrl(url)}
                                download={fileName}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
                              >
                                <Download className="h-3 w-3" />
                                <span>Download</span>
                              </a>
                            </>
                          ) : null}
                        </div>
                      </div>

                      {/* Interactive Document Preview */}
                      {isPdf && sanitizeHrefUrl(url) ? (
                        <div className="overflow-hidden rounded-lg border border-stone-200 bg-white">
                          <div className="flex items-center justify-between border-b border-stone-200 bg-stone-100/70 px-3 py-1.5 text-[11px] text-stone-600">
                            <span>Document Preview: {fileName}</span>
                            <a
                              href={sanitizeHrefUrl(url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-[var(--sp-brand,#8B0000)] hover:underline inline-flex items-center gap-1"
                            >
                              Expand Fullscreen <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </div>
                          {(sanitizeIframeSrcUrl(url)) ? (
                            <iframe
                              title={`Teacher resource ${i + 1}`}
                              src={sanitizeIframeSrcUrl(url)}
                              className="h-[400px] w-full"
                            />
                          ) : null}
                        </div>
                      ) : sanitizeImageSrcUrl(url) ? (
                        <div className="overflow-hidden rounded-lg border border-stone-200 bg-white p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sanitizeImageSrcUrl(url)}
                            alt={fileName}
                            className="max-h-80 w-auto max-w-full rounded-md object-contain mx-auto"
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Teacher Feedback Container (When evaluated) */}
          {isGraded && (feedback || score != null) ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-emerald-950">
                    Teacher Evaluation & Remarks
                  </h2>
                </div>
                {score != null ? (
                  <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-900 tabular-nums">
                    Score: {score}{homework.maxMarks == null ? "" : `/${homework.maxMarks}`}
                  </span>
                ) : null}
              </div>
              {Array.isArray(finalRecord?.corrections) && <AssignmentCorrectedWork tenant={ctx.tenant} urls={finalRecord.submissionAttachmentUrls ?? []} corrections={finalRecord.corrections as AssignmentCorrectionPage[]} />}
              {feedback ? (
                <div className="rounded-xl border border-emerald-200/60 bg-white p-4 text-xs leading-relaxed text-emerald-950 whitespace-pre-wrap">
                  {feedback}
                </div>
              ) : (
                <p className="text-xs text-emerald-800">Your teacher evaluated this assignment without additional written comments.</p>
              )}
            </div>
          ) : null}
        </div>

        {/* ════════ RIGHT COLUMN: Student Work Area (5 cols, sticky on desktop) ════════ */}
        <div id="student-workspace-panel" className="space-y-4 lg:col-span-5 lg:sticky lg:top-6">
          <div className={`rounded-2xl border border-stone-200 p-5 shadow-xs space-y-5 ${cardStyles.surface}`}>
            {/* Workspace Header & Dynamic Guidance */}
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-stone-900">Your Work</h2>
                <div className="mt-0.5 text-[11px]">
                  {isPending ? (
                    draftStatus === "saving" ? (
                      <span className="flex items-center gap-1.5 font-medium text-amber-600">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Saving…
                      </span>
                    ) : conflictDraft ? (
                      <span className="flex items-center gap-1 font-semibold text-amber-700">
                        <AlertCircle className="h-3 w-3 shrink-0 text-amber-600" />
                        Draft conflict detected
                      </span>
                    ) : draftStatus === "error" ? (
                      <span className="flex items-center gap-1 font-medium text-rose-600">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>Save failed</span>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => void persistDraft(answerText, readyAttachmentUrls)}
                          className="underline hover:text-rose-700 cursor-pointer"
                        >
                          Retry
                        </button>
                      </span>
                    ) : draftStatus === "unsaved" ? (
                      <span className="flex items-center gap-1.5 text-stone-500">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-stone-400" />
                        Unsaved changes.
                      </span>
                    ) : lastSavedAt ? (
                      <span className="flex items-center gap-1 font-medium text-emerald-700">
                        <FileCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Saved at {formatSavedTime(lastSavedAt)}.
                      </span>
                    ) : (
                      <span className="text-stone-500">Autosave starts when you begin writing.</span>
                    )
                  ) : (
                    <span className="text-stone-500">Recorded in academic profile</span>
                  )}
                </div>
              </div>
            </div>

            {/* ── Mode A: In Progress / Editable Workspace ── */}
            {isPending ? (
              <form onSubmit={submit} className="space-y-4">
                {/* Conflict Resolution Banner */}
                {conflictDraft ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>
                        <p className="font-bold text-amber-950">Draft Version Conflict</p>
                        <p className="mt-0.5 text-amber-800 leading-relaxed">
                          A newer draft was saved from another browser session or device at{" "}
                          <span className="font-semibold">{formatSavedTime(new Date(conflictDraft.updatedAt))}</span>.
                          Your local uncommitted text is still here.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleLoadLatestDraft}
                        className="rounded-lg bg-white border border-amber-300 px-3 py-1.5 font-bold text-amber-950 hover:bg-amber-100 transition shadow-xs text-xs"
                      >
                        Load Latest Version
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleForceOverwriteDraft()}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700 transition shadow-xs text-xs"
                      >
                        Overwrite Server Draft
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Error Banner */}
                {(error || (draftStatus === "error" && draftError && !conflictDraft)) ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 flex items-start gap-2">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{error || draftError}</span>
                  </div>
                ) : null}

                {/* Written Response Field */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="student-response-text"
                      className="text-xs font-semibold text-stone-700"
                    >
                      Written Response
                    </label>
                    <span className="text-[11px] tabular-nums text-stone-400">
                      {wordCount} {wordCount === 1 ? "word" : "words"} · {charCount} chars
                    </span>
                  </div>
                  <textarea
                    id="student-response-text"
                    rows={6}
                    value={answerText}
                    onChange={handleAnswerChange}
                    placeholder="Type your answers, structured responses, or explanatory notes here…"
                    className="w-full rounded-xl border border-stone-200 bg-stone-50/40 p-3 text-xs leading-relaxed text-stone-900 placeholder:text-stone-400 focus:bg-white focus:border-stone-400 focus:outline-none focus:ring-1 focus:ring-stone-400 transition"
                    disabled={saving || uploadingCount > 0}
                  />
                  <p className="text-[11px] text-stone-500">
                    Provide your written response below, or attach documents as instructed by your teacher.
                  </p>
                </div>

                {/* Uploaded Files Section */}
                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-stone-700">
                      Attached Files ({uploadedFiles.length})
                    </p>
                    {uploadingCount > 0 ? (
                      <span className="text-[11px] font-semibold text-amber-600 animate-pulse">
                        Uploading {uploadingCount} {uploadingCount === 1 ? "file" : "files"}…
                      </span>
                    ) : null}
                  </div>

                  {uploadedFiles.length > 0 ? (
                    <ul className="space-y-2">
                      {uploadedFiles.map((file, i) => (
                        <li
                          key={file.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/60 p-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-stone-500" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-stone-900">{file.name}</p>
                              <div className="flex items-center gap-2 text-[10px] text-stone-500">
                                {file.size ? <span>{formatFileSize(file.size)}</span> : null}
                                {file.status === "uploading" ? (
                                  <span className="font-semibold text-amber-600">Uploading…</span>
                                ) : file.status === "error" ? (
                                  <span className="font-semibold text-rose-600">{file.error || "Failed"}</span>
                                ) : (
                                  <span className="font-medium text-emerald-600">Ready</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {file.status === "ready" && sanitizeHrefUrl(file.url) ? (
                              <a
                                href={sanitizeHrefUrl(file.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-md p-1.5 text-stone-500 hover:bg-stone-200 hover:text-stone-900 transition"
                                title="Preview file"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleReplace(file.id)}
                              disabled={saving || uploadingCount > 0}
                              className="rounded-md p-1.5 text-stone-500 hover:bg-stone-200 hover:text-stone-900 transition cursor-pointer"
                              title="Replace file"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemove(i)}
                              disabled={saving || uploadingCount > 0}
                              className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Remove file"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {/* Add File Trigger */}
                  <label
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50/50 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 hover:border-stone-400 transition"
                  >
                    <Upload className="h-3.5 w-3.5 text-stone-500" />
                    <span>{uploadingCount > 0 ? "Uploading attachment…" : "Attach File (PDF, JPG, PNG)"}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf,image/*"
                      className="hidden"
                      disabled={uploadingCount > 0 || saving}
                      onChange={(e) => {
                        void uploadFile(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>

                  {/* Hidden Replace Target Input */}
                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept="application/pdf,.pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (replaceTargetId !== null) {
                        void uploadFile(e.target.files?.[0], replaceTargetId);
                        setReplaceTargetId(null);
                      }
                      e.target.value = "";
                    }}
                  />

                  <p className="text-[10px] text-stone-400 text-center">
                    Supported: PDF, JPG, PNG, WebP, GIF (up to 4 MB each)
                  </p>
                </div>

                {/* Pre-submission Review Panel */}
                {isConfirmingSubmit ? (
                  <div className="rounded-xl border border-[var(--sp-brand,#8B0000)]/30 bg-stone-50 p-4 text-xs space-y-3">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-[var(--sp-brand,#8B0000)] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold text-stone-900">Review Before Final Submission</p>
                        <p className="text-stone-600 text-[11px] leading-relaxed">
                          Please verify your submission package before locking:
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-stone-200 bg-white p-3 space-y-1.5 text-stone-700">
                      <div className="flex justify-between items-center">
                        <span className="text-stone-500">Written response:</span>
                        <span className="font-semibold text-stone-900">
                          {wordCount > 0 ? `${wordCount} words` : "None provided"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-stone-500">Attached files:</span>
                        <span className="font-semibold text-stone-900">
                          {readyAttachmentUrls.length > 0
                            ? `${readyAttachmentUrls.length} ${readyAttachmentUrls.length === 1 ? "file" : "files"}`
                            : "None attached"}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-md bg-amber-50 border border-amber-200/80 p-2 text-[11px] text-amber-900">
                      <strong>Note:</strong> Once submitted, your work is locked and sent to your instructor. You will not be able to edit this submission until reviewed.
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsConfirmingSubmit(false)}
                        disabled={saving}
                        className="flex-1 rounded-lg border border-stone-200 bg-white py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
                      >
                        Back to Editing
                      </button>
                      <button
                        type="button"
                        onClick={() => void turnIn(answerText)}
                        disabled={saving}
                        className="flex-1 rounded-lg bg-[var(--sp-brand,#8B0000)] py-2 text-xs font-semibold text-white hover:bg-[var(--sp-brand-hover,#700000)] transition cursor-pointer"
                      >
                        {saving ? "Submitting…" : "Confirm & Submit"}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Standard Submission Button Row */
                  <div className="space-y-2 pt-2 border-t border-stone-100">
                    <div className="flex items-center gap-2">
                      {hasContentEvidence ? (
                        <button
                          type="button"
                          onClick={() => void persistDraft(answerText, readyAttachmentUrls)}
                          disabled={saving || draftStatus === "saving"}
                          className="rounded-lg border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
                          title="Save draft immediately"
                        >
                          {draftStatus === "saving" ? "Saving…" : "Save Draft"}
                        </button>
                      ) : null}
                      <button
                        type="submit"
                        disabled={saving || uploadingCount > 0 || !hasContentEvidence}
                        className={cn(
                          BTN_PRIMARY,
                          "flex-1 justify-center text-xs font-semibold py-2.5",
                        )}
                      >
                        {saving ? "Submitting Assignment…" : "Review & Submit Assignment"}
                      </button>
                    </div>

                    {!hasContentEvidence && !saving ? (
                      <p className="text-center text-[11px] text-stone-500">
                        Provide a response or attach requested files to submit.
                      </p>
                    ) : null}
                  </div>
                )}
              </form>
            ) : (
              /* ── Mode B: Submitted or Graded View ── */
              <div className="space-y-4">
                {isGraded ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 font-semibold text-emerald-950">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>Assignment Evaluated</span>
                    </div>
                    {score != null ? (
                      <p className="mt-1.5 text-lg font-bold text-emerald-900 tabular-nums">
                        Grade: {score}{homework.maxMarks == null ? "" : `/${homework.maxMarks}`}
                      </p>
                    ) : null}
                    <p className="mt-1 text-emerald-800 text-[11px] leading-relaxed">
                      Your submission has been evaluated. Review teacher feedback and corrections in the panel on the left.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-900">
                    <div className="flex items-center gap-2 font-semibold text-sky-950">
                      <Clock className="h-4 w-4 text-sky-600" />
                      <span>Submitted & Awaiting Review</span>
                    </div>
                    <p className="mt-1 text-sky-800 text-[11px] leading-relaxed">
                      Your work has been submitted to your instructor and recorded in your student profile.
                    </p>
                  </div>
                )}

                {/* Submitted Response Review */}
                <div className="space-y-1.5 border-t border-stone-100 pt-3 text-xs">
                  <p className="font-semibold text-stone-700">Submitted Response</p>
                  {finalRecord?.answerText.trim() ? (
                    <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3.5 text-xs leading-relaxed text-stone-800 whitespace-pre-wrap">
                      {finalRecord.answerText}
                    </div>
                  ) : (
                    <p className="text-xs italic text-stone-400">No written text was submitted.</p>
                  )}
                </div>

                {/* Submitted Files Review */}
                {submittedFiles.length > 0 ? (
                  <div className="space-y-2 border-t border-stone-100 pt-3 text-xs">
                    <p className="font-semibold text-stone-700">
                      Submitted Attachments ({submittedFiles.length})
                    </p>
                    <ul className="space-y-1.5">
                      {submittedFiles.map((f) => (
                        <li
                          key={f.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-stone-500" />
                            <span className="truncate font-medium text-stone-900">{f.name}</span>
                          </div>
                          {sanitizeHrefUrl(f.url) ? (
                            <a
                              href={sanitizeHrefUrl(f.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 font-semibold text-[var(--sp-brand,#8B0000)] hover:underline inline-flex items-center gap-1"
                            >
                              <span>View</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* Submission Finalized & Preserved Notice */}
                <div className="border-t border-stone-100 pt-3">
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-600">
                    <p className="font-semibold text-stone-800">Academic Integrity Notice</p>
                    <p className="mt-1 leading-relaxed text-[11px] text-stone-500">
                      Submissions are permanently preserved in your academic record. Resubmission is disabled once finalized.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function QuizContainerShell({
  embedded,
  children,
}: {
  embedded: boolean;
  children: React.ReactNode;
}) {
  if (embedded) return <div className="space-y-5">{children}</div>;
  return <SeniorsCard>{children}</SeniorsCard>;
}

export function StudentQuizPanel({
  quiz,
  autoStart = false,
  skipLastAttempt = false,
  embedded = false,
  continueLabel,
  onContinue,
}: {
  quiz: { id: string; title: string; quizVersion?: string; questions: SeniorsQuizQuestion[] };
  autoStart?: boolean;
  skipLastAttempt?: boolean;
  /** Practice session / modal -no nested card, hide duplicate title */
  embedded?: boolean;
  continueLabel?: string;
  onContinue?: (result: { score: number; maxScore: number }) => void;
}) {
  const ctx = useSeniorsSite();
  const [started, setStarted] = useState(autoStart);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{
    score: number;
    maxScore: number;
    answers: Record<string, number>;
    quizVersion?: string | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingSubmission, setPendingSubmission] = useState<{ key: string; answers: Record<string, number> } | null>(null);
  const submitting = useRef(false);
  const interacted = useRef(autoStart);
  const [error, setError] = useState("");
  const [brokenDiagrams, setBrokenDiagrams] = useState<Record<string, boolean>>({});
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [openSolutionIds, setOpenSolutionIds] = useState<Record<string, boolean>>({});

  const questions = useMemo(
    () =>
      quiz.questions.map((q, i) => ({
        ...q,
        id: q.id || `q${i + 1}`,
      })),
    [quiz.questions],
  );

  const quizIdentity = `${quiz.id}:${quiz.quizVersion ?? ""}`;
  const [prevQuizId, setPrevQuizId] = useState(quizIdentity);
  if (prevQuizId !== quizIdentity) {
    setPrevQuizId(quizIdentity);
    setStarted(autoStart);
    setAnswers({});
    setResult(null);
    setPendingSubmission(null);
    setError("");
    setSolutionsOpen(false);
    setOpenSolutionIds({});
    setBrokenDiagrams({});
  }

  useEffect(() => {
    if (skipLastAttempt) return;
    let cancelled = false;
    async function loadLastAttempt() {
      try {
        const res = await fetch(
          `/api/tenants/${ctx.tenant}/seniors/quiz-attempts?quizId=${encodeURIComponent(quiz.id)}`,
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          lastAttempt?: {
            score: number | null;
            maxScore: number | null;
            answers?: Record<string, number>;
            quizVersion?: string | null;
          } | null;
        };
        if (cancelled || interacted.current || !json.lastAttempt) return;
        const attemptAnswers =
          json.lastAttempt.answers && typeof json.lastAttempt.answers === "object"
            ? json.lastAttempt.answers
            : {};
        setResult({
          score: json.lastAttempt.score ?? 0,
          maxScore: json.lastAttempt.maxScore ?? (questions.length || 1),
          answers: attemptAnswers,
          quizVersion: json.lastAttempt.quizVersion,
        });
        setAnswers(attemptAnswers);
        setSolutionsOpen(false);
        setOpenSolutionIds({});
      } catch {
        // Ignore - student can still start fresh
      }
    }
    void loadLastAttempt();
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, quiz.id, quiz.quizVersion, questions.length, skipLastAttempt]);

  async function submit() {
    if (submitting.current) return;
    interacted.current = true;
    const submission = pendingSubmission ?? { key: crypto.randomUUID(), answers: { ...answers } };
    submitting.current = true;
    setPendingSubmission(submission);
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/tenants/${ctx.tenant}/seniors/quiz-attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quizId: quiz.id, quizVersion: quiz.quizVersion, answers: submission.answers, submissionKey: submission.key }),
      });
      const json = await res.json();
      if (!res.ok) {
        // 5xx or interrupted requests may already have committed. Retry exactly
        // the same answers and key; only a definite client rejection unlocks editing.
        if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) setPendingSubmission(null);
        throw new Error(json.error || "Submit failed");
      }
      void pingSeniorsGamification(ctx.tenant, "quiz");
      setResult({
        score: json.attempt.score,
        maxScore: json.attempt.maxScore,
        answers: submission.answers,
        quizVersion: json.attempt.quizVersion,
      });
      setPendingSubmission(null);
      setStarted(false);
      setSolutionsOpen(false);
      setOpenSolutionIds({});
    } catch (err) {
      setError(err instanceof TypeError ? "Connection interrupted. Retry submission to confirm your score." : err instanceof Error ? err.message : "Submit failed");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  function startRetake() {
    interacted.current = true;
    setResult(null);
    setPendingSubmission(null);
    setAnswers({});
    setStarted(true);
    setError("");
    setSolutionsOpen(false);
    setOpenSolutionIds({});
  }

  function toggleSolution(id: string) {
    setOpenSolutionIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const optionLetter = (i: number) => String.fromCharCode(65 + i);

  if (questions.length === 0) {
    return (
      <SeniorsEmptyState
        title="Quiz not ready"
        description="Your teacher has not added questions yet."
      />
    );
  }

  if (result && !started) {
    const pct = Math.round((result.score / Math.max(result.maxScore, 1)) * 100);
    const reviewAvailable = Boolean(quiz.quizVersion && result.quizVersion === quiz.quizVersion);
    return (
      <QuizContainerShell embedded={embedded}>
        {!embedded ? <p className="font-semibold text-[#111827]">{quiz.title}</p> : null}
        <div className={cn("flex items-center gap-4", !embedded && "mt-4")}>
          <SeniorsProgressRing percent={pct} />
          <div>
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-[#111827]">
              {result.score}/{result.maxScore}
            </p>
            <p className="text-sm text-[#6B7280]">
              {onContinue ? `${pct}% this attempt` : "Your last attempt"}
            </p>
          </div>
        </div>

        {!reviewAvailable ? (
          <p className="mt-5 text-sm text-[#6B7280]">This result is retained, but its question version differs or is unknown. Retake the current quiz to review its answers.</p>
        ) : <div className="mt-5">
          <button
            type="button"
            className="flex w-full items-center justify-between border-y border-[#F3F4F6] px-1 py-3 text-left hover:bg-[#F9FAFB]"
            onClick={() => setSolutionsOpen((v) => !v)}
            aria-expanded={solutionsOpen}
          >
            <span className="text-sm font-medium text-[#111827]">
              {solutionsOpen ? "Hide solutions" : "Review answers"}
            </span>
            <span className="text-xs text-[#9CA3AF]">{solutionsOpen ? "▴" : "▾"}</span>
          </button>

          {solutionsOpen ? (
            <div className="mt-3 divide-y divide-[#F3F4F6]">
              {questions.map((q, qi) => {
                const selected = result.answers[q.id];
                const correct = q.correctIndex;
                const isCorrect = selected === correct;
                const open = Boolean(openSolutionIds[q.id]);
                return (
                  <div key={q.id} className="py-2">
                    <button
                      type="button"
                      className="flex w-full items-start justify-between gap-3 py-2 text-left"
                      onClick={() => toggleSolution(q.id)}
                      aria-expanded={open}
                    >
                      <div className="min-w-0 text-sm text-[#1F2937]">
                        <span className="font-medium text-[#6B7280]">{qi + 1}. </span>
                        <RichHtmlContent html={q.prompt} as="span" className="inline" />
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-[11px] font-medium",
                          isCorrect ? "text-[#15803D]" : "text-[#B91C1C]",
                        )}
                      >
                        {isCorrect ? "Correct" : "Incorrect"}
                      </span>
                    </button>

                    {open ? (
                      <div className="pb-2 pl-4">
                        {isRenderableImageUrl(q.diagramUrl ?? "") && !brokenDiagrams[q.id] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={sanitizeImageSrcUrl(q.diagramUrl)}
                            alt={`Question ${qi + 1} diagram`}
                            className="mb-3 max-h-32 rounded-lg border border-[#E5E7EB] object-contain"
                            onError={() =>
                              setBrokenDiagrams((prev) => ({ ...prev, [q.id]: true }))
                            }
                          />
                        ) : null}
                        <ul className="space-y-1">
                          {q.options.map((opt, oi) => {
                            const isSel = selected === oi;
                            const isAns = correct === oi;
                            return (
                              <li
                                key={`${q.id}-sol-${oi}`}
                                className={cn(
                                  "flex gap-2 px-1 py-1.5 text-sm",
                                  isAns
                                    ? "font-medium text-[#15803D]"
                                    : isSel
                                      ? "text-[#B91C1C]"
                                      : "text-[#4B5563]",
                                )}
                              >
                                <span className="w-5 shrink-0 text-xs font-medium text-[#9CA3AF]">
                                  {optionLetter(oi)}.
                                </span>
                                <span className="min-w-0">
                                  <RichHtmlContent html={opt} as="span" className="inline" />
                                  {isAns ? (
                                    <span className="ml-1.5 text-[11px]">(answer)</span>
                                  ) : null}
                                  {isSel && !isAns ? (
                                    <span className="ml-1.5 text-[11px]">(yours)</span>
                                  ) : null}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        {q.explanation?.trim() ? (
                          <div className="mt-2 text-sm text-[#4B5563]">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-[#9CA3AF]">
                              Explanation
                            </p>
                            <RichHtmlContent
                              html={q.explanation}
                              className="mt-1 text-sm leading-relaxed"
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>}

        {onContinue ? (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-[#F3F4F6] pt-4">
            <button
              type="button"
              className={BTN_PRIMARY}
              onClick={() =>
                onContinue({ score: result.score, maxScore: result.maxScore })
              }
            >
              {continueLabel || "Continue"}
            </button>
            <button type="button" className={BTN_GHOST} onClick={startRetake}>
              Retake
            </button>
          </div>
        ) : (
          <button type="button" className={`${BTN_PRIMARY} mt-5`} onClick={startRetake}>
            Retake quiz
          </button>
        )}
      </QuizContainerShell>
    );
  }

  if (!started) {
    return (
      <QuizContainerShell embedded={embedded}>
        {!embedded ? <p className="font-semibold text-[#111827]">{quiz.title}</p> : null}
        <p className={cn("text-sm text-[#6B7280]", !embedded && "mt-1")}>
          {questions.length} question{questions.length === 1 ? "" : "s"}
        </p>
        <button
          type="button"
          className={`${BTN_PRIMARY} mt-4`}
          onClick={() => { interacted.current = true; setStarted(true); }}
        >
          Start quiz
        </button>
      </QuizContainerShell>
    );
  }

  const answered = Object.keys(answers).length;

  return (
    <ExamFocusGuard active={started && !result}>
      <QuizContainerShell embedded={embedded}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!embedded ? (
          <p className="font-semibold text-[#111827]">{quiz.title}</p>
        ) : (
          <p className="text-xs font-medium text-[#6B7280]">
            {answered}/{questions.length} answered
          </p>
        )}
        {result ? (
          <button type="button" className={BTN_GHOST} onClick={() => setStarted(false)}>
            Back to score
          </button>
        ) : !embedded ? (
          <p className="text-xs text-[#9CA3AF]">
            {answered}/{questions.length} answered
          </p>
        ) : null}
      </div>

      <div className={cn("divide-y divide-[#F3F4F6]", !embedded && "mt-4")}>
        {questions.map((q, qi) => (
          <div key={q.id} className="py-5 first:pt-2 last:pb-2">
            <div className="text-sm leading-relaxed text-[#111827]">
              <span className="mr-1.5 font-medium text-[#9CA3AF]">{qi + 1}.</span>
              <RichHtmlContent html={q.prompt} as="span" className="inline font-medium" />
            </div>
            {isRenderableImageUrl(q.diagramUrl ?? "") && !brokenDiagrams[q.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sanitizeImageSrcUrl(q.diagramUrl)}
                alt={`Question ${qi + 1} diagram`}
                className="mt-3 max-h-36 w-auto max-w-full rounded-lg border border-[#E5E7EB] object-contain"
                onError={() => setBrokenDiagrams((prev) => ({ ...prev, [q.id]: true }))}
              />
            ) : q.diagramUrl?.trim() && brokenDiagrams[q.id] ? (
              <p className="mt-3 text-xs text-[#6B7280]">Diagram could not be loaded.</p>
            ) : null}
            <div className="mt-3 space-y-1.5">
              {q.options.map((opt, oi) => {
                const selected = answers[q.id] === oi;
                return (
                  <label
                    key={`${q.id}-${oi}`}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2.5 text-sm transition",
                      selected
                        ? "bg-[#F0F5FF] ring-1 ring-[var(--sp-brand)]/35"
                        : "hover:bg-[#F9FAFB]",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold",
                        selected
                          ? "bg-[var(--sp-brand)] text-[var(--sp-on-brand)]"
                          : "bg-[#F3F4F6] text-[#6B7280]",
                      )}
                    >
                      {optionLetter(oi)}
                    </span>
                    <input
                      type="radio"
                      className="sr-only"
                      name={q.id}
                      checked={selected}
                      disabled={saving || pendingSubmission !== null}
                      onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                    />
                    <RichHtmlContent
                      html={opt}
                      as="span"
                      className="inline min-w-0 flex-1 leading-snug text-[#374151]"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}
      <div className="sticky bottom-0 border-t border-[#F3F4F6] bg-white pt-4">
        <button
          type="button"
          className={BTN_PRIMARY}
          disabled={saving || answered < questions.length}
          onClick={submit}
        >
          {saving ? "Submitting…" : pendingSubmission ? "Retry submission" : "Submit answers"}
        </button>
      </div>
    </QuizContainerShell>
    </ExamFocusGuard>
  );
}
