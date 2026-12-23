"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, BookOpen, CheckCircle2, ClipboardList, Target, TrendingUp } from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import type { SeniorsSubjectSummary } from "@/domain/seniors/types";
import { REVIEW_BELOW, type StudentProgressReport } from "@/domain/seniors/student-progress";
import { StudentPageHero } from "./StudentPageChrome";
import cards from "../shared/outlined-card.module.css";

const ink = "text-[var(--sp-text-strong,#18181B)]";
const muted = "text-[var(--sp-muted,#52525B)]";
const panel = `rounded-2xl border p-4 shadow-xs sm:p-5 ${cards.surface}`;
const button = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";
const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

function ScoreBar({ label, value, latest }: { label: string; value: number; latest?: boolean }) {
  return (
    <div className="grid grid-cols-[3.25rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs">
      <span className={muted}>{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--sp-surface-3,#E2E8F0)]" aria-hidden="true">
        <div className={`h-full rounded-full ${latest ? "bg-blue-600" : "bg-slate-400"}`} style={{ width: `${value}%` }} />
      </div>
      <span className={`text-right font-semibold tabular-nums ${ink}`}>{value}%</span>
    </div>
  );
}

export function StudentProgressPage({
  ctx, subjects, report,
}: {
  ctx: SiteContext;
  subjects: SeniorsSubjectSummary[];
  report: StudentProgressReport;
}) {
  const { review, resume, retakes, coverage } = report;
  const focus = review[0];
  const coveragePct = coverage.total ? Math.round(coverage.complete / coverage.total * 100) : null;
  const topicLink = (slug: string) => ctx.sitePath(`student/learn/${encodeURIComponent(slug)}`);
  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-6 sm:space-y-6 sm:pb-8">
      <StudentPageHero icon={BarChart3} title="Progress" subtitle="See what changed, read your feedback, and pick one thing to work on next." />

      <section aria-labelledby="progress-next" className={`${panel} flex flex-wrap items-start justify-between gap-4`}>
        <div className="min-w-0 flex-1 basis-64 space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300"><Target className="h-4 w-4" aria-hidden="true" /> Your next move</p>
          <h2 id="progress-next" className={`text-xl font-semibold ${ink} [overflow-wrap:anywhere]`}>
            {focus ? `Revisit ${focus.topic}` : resume ? `Continue ${resume.title}` : "Try a short quiz"}
          </h2>
          <p className={`max-w-xl text-sm ${muted}`}>
            {focus ? `Your latest quiz attempt for this topic was ${focus.percent}% (${focus.subject}). Review the explanation and try again.`
              : resume ? `You last worked on this lesson and recorded ${resume.percent}% completion. Pick up where you left off.`
              : report.quizzesScored ? "There’s no topic flagged by your recent scores. Practise another topic or revisit your feedback."
              : "Your first scored quiz gives you a starting point. Once you retry the same quiz, you’ll be able to compare the results."}
          </p>
        </div>
        <Link className={button} href={focus ? topicLink(focus.slug) : resume ? topicLink(resume.slug) : ctx.sitePath("student/learn")}>
          {focus ? "Review topic" : resume ? "Resume lesson" : "Open Learn"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>

      <section aria-label="Progress at a glance" className="grid gap-3 sm:grid-cols-3">
        <div className={`${panel} ${cards.cyan}`}>
          <p className={`text-sm font-semibold ${muted}`}>Recent quiz average</p>
          <p className={`mt-2 text-2xl font-semibold tabular-nums ${ink}`}>{report.quizAverage === null ? "No scores yet" : `${report.quizAverage}%`}</p>
          <p className={`mt-1 text-xs ${muted}`}>Latest scored attempt per quiz in your recent history.</p>
        </div>
        <div className={`${panel} ${cards.green}`}>
          <p className={`text-sm font-semibold ${muted}`}>Recently graded classwork</p>
          <p className={`mt-2 text-2xl font-semibold tabular-nums ${ink}`}>{report.returnedWork.length === 6 ? "6 shown" : report.returnedWork.length}</p>
          <p className={`mt-1 text-xs ${muted}`}>Results and feedback returned by your teachers.</p>
        </div>
        <div className={`${panel} ${cards.purple}`}>
          <p className={`text-sm font-semibold ${muted}`}>Syllabus completion</p>
          <p className={`mt-2 text-2xl font-semibold tabular-nums ${ink}`}>{coveragePct == null ? "Not set up yet" : `${coverage.complete} of ${coverage.total} topics`}</p>
          <p className={`mt-1 text-xs ${muted}`}>Topics marked complete. This isn’t a grade.</p>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section aria-labelledby="progress-retakes" className={panel}>
          <h2 id="progress-retakes" className={`flex items-center gap-2 font-semibold ${ink}`}><TrendingUp className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" /> How your retakes went</h2>
          <p className={`mt-1 text-sm ${muted}`}>Your previous and latest scores on the same quiz, out of the same total.</p>
          {!retakes.length ? <p className={`mt-4 text-sm ${muted}`}>No comparable retakes yet. Two scored attempts on the same quiz will show up here.</p> :
            <ul className="mt-4 space-y-4">
              {retakes.map(({ latest, previous, change }) => (
                <li key={latest.quizId} className="space-y-2 border-t border-[var(--sp-border,#E4E4E7)] pt-3">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <p className={`min-w-0 text-sm font-semibold ${ink} [overflow-wrap:anywhere]`}>{latest.quizTitle || latest.topic}</p>
                    <span className={`text-xs font-semibold ${ink}`}>{change === 0 ? "No change" : `${Math.abs(change)} percentage points ${change > 0 ? "up" : "down"}`}</span>
                  </div>
                  <ScoreBar label="Previous" value={previous.percent} />
                  <ScoreBar label="Latest" value={latest.percent} latest />
                </li>
              ))}
            </ul>}
        </section>

        <section aria-labelledby="progress-practice" className={`${panel} ${cards.amber}`}>
          <h2 id="progress-practice" className={`flex items-center gap-2 font-semibold ${ink}`}><BookOpen className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" /> Worth another practice round</h2>
          <p className={`mt-1 text-sm ${muted}`}>Up to three topics where your latest quiz score was below {REVIEW_BELOW}%.</p>
          {review.length ? (
            <ul className="mt-3 divide-y divide-[var(--sp-border,#E4E4E7)]">
              {review.map((item) => (
                <li key={item.slug}>
                  <Link href={topicLink(item.slug)} className="flex min-h-11 items-center justify-between gap-3 rounded-md py-2 focus-visible:outline-2">
                    <span className={`min-w-0 text-sm font-semibold ${ink} [overflow-wrap:anywhere]`}>
                      {item.topic} <span className={`block text-xs font-normal ${muted}`}>{item.subject}</span>
                    </span>
                    <span className={`flex shrink-0 items-center gap-1.5 text-sm ${ink}`}>{item.percent}% <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className={`mt-4 text-sm ${muted}`}>{report.quizzesScored ? "None of the latest topic scores in your recent history are below that mark." : "No quiz scores to recommend from yet. An unattempted quiz isn’t a low score."}</p>}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="progress-feedback" className={`${panel} ${cards.green}`}>
          <h2 id="progress-feedback" className={`flex items-center gap-2 font-semibold ${ink}`}><ClipboardList className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> Grades and teacher feedback</h2>
          {report.returnedWork.length ? (
            <ul className="mt-3 divide-y divide-[var(--sp-border,#E4E4E7)]">
              {report.returnedWork.map((work) => (
                <li key={work.id}>
                  <Link href={ctx.sitePath(`student/homework/${encodeURIComponent(work.id)}`)} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 focus-visible:outline-2">
                    <span className={`min-w-0 text-sm font-semibold ${ink} [overflow-wrap:anywhere]`}>
                      {work.title}<span className={`block text-xs font-normal ${muted}`}>{[work.subject, fmt.format(new Date(work.gradedAt))].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={`text-xs font-semibold ${ink}`}>{work.score === null ? (work.hasFeedback ? "Read feedback" : "Returned") : `Score: ${work.score}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className={`mt-3 text-sm ${muted}`}>Classwork will appear when your teacher returns it. Work waiting for a grade isn’t counted.</p>}
          <Link href={ctx.sitePath("student/homework")} className={`mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline ${ink}`}>Open Classwork <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </section>

        <section aria-labelledby="progress-attempts" className={`${panel} ${cards.cyan}`}>
          <h2 id="progress-attempts" className={`flex items-center gap-2 font-semibold ${ink}`}><CheckCircle2 className="h-4 w-4 shrink-0 text-cyan-700" aria-hidden="true" /> Recent quiz attempts</h2>
          {report.recentAttempts.length ? (
            <ul className="mt-3 divide-y divide-[var(--sp-border,#E4E4E7)]">
              {report.recentAttempts.map((attempt) => (
                <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className={`min-w-0 text-sm font-semibold ${ink} [overflow-wrap:anywhere]`}>
                    {attempt.quizTitle || attempt.topic}<span className={`block text-xs font-normal ${muted}`}>{attempt.subject} · {fmt.format(new Date(attempt.submittedAt))}</span>
                  </span>
                  <span className={`text-xs tabular-nums ${ink}`}>{attempt.score}/{attempt.maxScore} ({attempt.percent}%)</span>
                </li>
              ))}
            </ul>
          ) : <p className={`mt-3 text-sm ${muted}`}>Your scored attempts will appear here.</p>}
        </section>
      </div>

      {subjects.length > 0 ? (
        <details className={`${panel} ${cards.purple}`}>
          <summary className={`cursor-pointer font-semibold ${ink}`}>See syllabus completion by subject</summary>
          <ul className="mt-3 divide-y divide-[var(--sp-border,#E4E4E7)]">
            {subjects.map((s) => {
              const topics = s.chapters.flatMap((c) => c.topics);
              const done = topics.filter((t) => t.progressPercent >= 100).length;
              return <li key={s.id} className={`flex flex-wrap justify-between gap-2 py-2 text-sm ${ink}`}><span>{s.name}</span><span>{done} of {topics.length} topics complete</span></li>;
            })}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
