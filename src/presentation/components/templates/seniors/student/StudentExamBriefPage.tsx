"use client";

import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  Sparkles,
} from "lucide-react";
import type { StudentExamBriefData } from "@/domain/seniors/types";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { formatDate, formatDateTime } from "@/shared/lib/format-date";
import {
  StudentEmptyState,
  StudentLiftCard,
  daysLeftPill,
  STUDENT_ACCENT,
  STUDENT_ACCENT_SOFT,
} from "@/presentation/components/templates/seniors/student/StudentPageChrome";

export function StudentExamBriefPage({ brief }: { brief: StudentExamBriefData }) {
  const ctx = useSeniorsSite();

  const isCancelled = brief.explicitStatus === "cancelled";
  const isPostponed = brief.explicitStatus === "postponed";
  const isCompleted = brief.status === "completed";
  const isScheduled = brief.status === "scheduled";

  const showCountdown = isScheduled && brief.daysLeft >= 0;
  const pill = showCountdown ? daysLeftPill(brief.daysLeft) : null;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Back navigation */}
      <div>
        <Link
          href={ctx.sitePath("student/exam-prep")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Exam Prep
        </Link>
      </div>

      {/* Status Warning Banners */}
      {isCancelled ? (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-red-900">Exam Cancelled</h4>
            <p className="mt-0.5 text-xs text-red-700">
              This examination has been cancelled by the school. Scheduled preparation and assessment sessions are no longer required for this date.
            </p>
          </div>
        </div>
      ) : isPostponed ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-amber-900">Exam Postponed</h4>
            <p className="mt-0.5 text-xs text-amber-700">
              This examination has been postponed. The original date is shown for reference. The school will announce the revised date soon.
            </p>
          </div>
        </div>
      ) : isCompleted ? (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-slate-500 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-slate-900">Examination Concluded</h4>
            <p className="mt-0.5 text-xs text-slate-600">
              This examination was scheduled for {formatDate(brief.examAt)} and has concluded. You can continue studying the syllabus topics anytime.
            </p>
          </div>
        </div>
      ) : null}

      {/* Hero Exam Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-xs"
              style={{ backgroundColor: STUDENT_ACCENT_SOFT, color: STUDENT_ACCENT }}
            >
              <CalendarDays className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Exam Brief
                </span>
                {isCancelled ? (
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                    Cancelled
                  </span>
                ) : isPostponed ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    Postponed
                  </span>
                ) : isCompleted ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                    Completed
                  </span>
                ) : pill ? (
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${pill.className}`}>
                    {pill.label}
                  </span>
                ) : null}
              </div>

              <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                {brief.title}
              </h1>

              <p className="mt-1 text-sm text-slate-600">
                {brief.subjectName ? (
                  <span className="font-semibold text-slate-800">{brief.subjectName} · </span>
                ) : null}
                <span>{brief.className || "Whole school"}</span>
              </p>

              <p className="mt-1.5 text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Scheduled date: {formatDateTime(brief.examAt)}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Specifications Grid: Duration & Marks */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-slate-100 pt-5">
          <div className="rounded-xl bg-slate-50 p-3">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Duration</span>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {brief.durationMinutes != null ? `${brief.durationMinutes} mins` : "Not specified"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Total Marks</span>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {brief.totalMarks != null ? `${brief.totalMarks} marks` : "Not specified"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Passing Marks</span>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {brief.passingMarks != null ? `${brief.passingMarks} marks` : "Not specified"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Syllabus Scope</span>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {brief.summary.totalTopics > 0
                ? `${brief.summary.totalTopics} topic${brief.summary.totalTopics === 1 ? "" : "s"}`
                : "No topics linked"}
            </p>
          </div>
        </div>
      </section>

      {/* School Instructions Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
            Exam Instructions
          </h2>
        </div>
        {brief.instructions?.trim() ? (
          <div className="mt-3 rounded-xl bg-slate-50/70 p-4 border border-slate-100">
            <p className="whitespace-pre-wrap text-sm text-slate-700 leading-relaxed font-sans">
              {brief.instructions}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400 italic">
            No special instructions provided by the school for this exam.
          </p>
        )}
      </section>

      {/* Syllabus Topics & Student Preparation Evidence */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Exam Syllabus</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Curriculum chapters and topics mapped by the school, paired with your learning progress.
            </p>
          </div>
        </div>

        {/* Compact Preparation Evidence Summary (Counters only, no composite readiness score) */}
        {brief.summary.totalTopics > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <span className="font-semibold text-slate-700">Preparation status:</span>
            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-600">
              {brief.summary.notStartedCount} not started
            </span>
            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-medium text-blue-700">
              {brief.summary.inProgressCount} in progress
            </span>
            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-medium text-emerald-700">
              {brief.summary.quizAttemptedCount} quiz attempted
            </span>
            {brief.summary.needsReviewCount > 0 ? (
              <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-medium text-amber-800">
                {brief.summary.needsReviewCount} needs review (&lt;60%)
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Grouped Syllabus Topics List */}
        {brief.syllabusGroups.length === 0 ? (
          <StudentEmptyState
            title="No syllabus topics mapped"
            description="The school has not mapped curriculum topics to this exam yet. Check back closer to the exam date."
          />
        ) : (
          <div className="space-y-4">
            {brief.syllabusGroups.map((group) => (
              <div key={group.subjectId} className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                {/* Subject Header */}
                <div className="border-b border-slate-100 bg-slate-50/80 px-5 py-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-slate-500" />
                    {group.subjectName}
                  </h3>
                </div>

                {/* Chapters */}
                <div className="divide-y divide-slate-100">
                  {group.chapters.map((chapter) => (
                    <div key={chapter.chapterId} className="p-4 sm:p-5 space-y-3">
                      <p className="text-xs font-bold text-slate-600">
                        {chapter.chapterNumber ? `Chapter ${chapter.chapterNumber}: ` : ""}
                        {chapter.chapterName}
                      </p>

                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden bg-white">
                        {chapter.topics.map((topic) => {
                          const isWeak = topic.prepStatus === "needs_review";
                          const isAttempted = topic.prepStatus === "quiz_attempted";
                          const isInProgress = topic.prepStatus === "in_progress";

                          return (
                            <div
                              key={topic.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-slate-50/60 transition"
                            >
                              <div className="min-w-0 space-y-1">
                                <p className="text-sm font-semibold text-slate-900 leading-snug">
                                  {topic.number ? <span className="text-slate-400 font-normal">{topic.number} </span> : null}
                                  {topic.title}
                                </p>

                                {/* Separate, distinct indicators for learning and assessment */}
                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                  {/* Learning Progress Indicator */}
                                  <span
                                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                      topic.progressPercent >= 100
                                        ? "bg-slate-100 text-slate-700"
                                        : topic.progressPercent > 0
                                          ? "bg-blue-50 text-blue-700 border border-blue-100"
                                          : "bg-slate-50 text-slate-500"
                                    }`}
                                  >
                                    {topic.progressPercent >= 100
                                      ? "Content read"
                                      : topic.progressPercent > 0
                                        ? `Reading: ${topic.progressPercent}%`
                                        : "Not started"}
                                  </span>

                                  {/* Assessment Indicator */}
                                  {isWeak ? (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                      <AlertTriangle className="h-3 w-3 text-amber-600" />
                                      Needs review ({topic.lastQuizPercent}%)
                                    </span>
                                  ) : isAttempted ? (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                      Quiz score: {topic.lastQuizPercent}%
                                    </span>
                                  ) : topic.hasQuiz ? (
                                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                                      Quiz unattempted
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-400 italic">
                                      No quiz available
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Useful Topic Actions */}
                              <div className="flex shrink-0 items-center gap-2 pt-1 sm:pt-0">
                                <Link
                                  href={ctx.sitePath(`student/learn/${topic.slug}`)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                                  title={`Study ${topic.title} in Learn`}
                                >
                                  <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                                  Study topic
                                </Link>

                                {topic.hasQuiz && !isCancelled ? (
                                  <Link
                                    href={ctx.sitePath(`student/learn/${topic.slug}?tab=quiz`)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--sp-brand,#2563EB)] px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#1D4ED8] transition"
                                    title={`Practice quiz for ${topic.title}`}
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Practice
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
