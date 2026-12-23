"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useEffect, useState } from "react";
import { Info, Loader2 } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import type { AcademicHealthReport } from "@/application/seniors/academic-health";
import { formatDuration } from "@/shared/lib/academic-health";
import { formatDate } from "@/shared/lib/format-date";
import { cn } from "@/shared/lib/utils";

const BAND_STYLE = {
  ready: { label: "Ready", className: "bg-[#ECFDF5] text-[#047857]" },
  building: { label: "Building", className: "bg-[#FFFBEB] text-[#B45309]" },
  "at-risk": { label: "At risk", className: "bg-[#FDF2F2] text-[#C1121F]" },
} as const;

function Hint({ text }: { text: string }) {
  return (
    <span className="ml-1 inline-flex cursor-help align-middle text-[#9CA3AF]" title={text} aria-label={text}>
      <Info className="h-3.5 w-3.5" />
    </span>
  );
}

function Kpi({
  label,
  value,
  sub,
  hint,
}: {
  label: string;
  value: string;
  sub?: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E5E5E5] bg-white p-4">
      <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
        {label}
        {hint ? <Hint text={hint} /> : null}
      </p>
      <p className="mt-1 text-[28px] font-semibold tracking-[-0.02em] text-[#111111]">{value}</p>
      {sub ? <p className="text-[13px] text-[#6B7280]">{sub}</p> : null}
    </div>
  );
}

function Bar({ value, tone = "red" }: { value: number; tone?: "red" | "dark" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3F3F0]">
      <div
        className={cn("h-full rounded-full", tone === "red" ? "bg-[#C1121F]" : "bg-[#111111]")}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function SchoolAdminAcademicHealthPage() {
  const ctx = useSeniorsSite();
  const [report, setReport] = useState<AcademicHealthReport | null>(null);
  const [error, setError] = useState("");
  const [openGrade, setOpenGrade] = useState<string | null>(null);

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    fetch(`/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/school-admin/health`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as {
          report?: AcademicHealthReport;
          error?: string;
        };
        if (!res.ok || !json.report) throw new Error(json.error || "Could not load report");
        if (!cancelled) setReport(json.report);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load report");
      });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant]);

  if (error) {
    return (
      <div className="rounded-xl border border-[#C1121F]/30 bg-[#FDF2F2] p-4 text-sm text-[#C1121F]">
        {error}
      </div>
    );
  }
  if (!report) {
    return (
      <div className="flex items-center gap-2 text-sm text-[#6B7280]">
        <Loader2 className="h-4 w-4 animate-spin" /> Building the academic health report…
      </div>
    );
  }

  const s = report.summary;
  const a = report.assumptions;

  return (
    <div className="space-y-6">
      {!report.hasActiveYear ? (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-3 text-sm text-[#92400E]">
          No active academic year is set, so all topics are counted.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Content ready"
          value={`${s.contentReadyPct}%`}
          sub={`${s.gapTopics} topics with no content yet`}
          hint={a.contentReady}
        />
        <Kpi
          label="Student completion"
          value={`${s.studentCompletionPct}%`}
          sub="Across all classes"
          hint={a.studentCompletion}
        />
        <Kpi
          label="Exam readiness"
          value={s.examReadiness == null ? "—" : `${s.examReadiness}/100`}
          sub={`${s.upcomingExamCount} exams in the next 45 days`}
          hint={a.readiness}
        />
        <Kpi
          label="Doubts (30 days)"
          value={String(s.doubts30d)}
          sub={`${s.doubts7d} this week · median reply ${formatDuration(s.medianTurnaroundSeconds)}`}
          hint={a.doubts}
        />
      </div>

      <section className="rounded-2xl border border-[#E5E5E5] bg-white">
        <div className="border-b border-[#E5E5E5] px-5 py-4">
          <h3 className="text-[18px] font-medium text-[#111111]">Syllabus completion by grade</h3>
          <p className="text-[13px] text-[#6B7280]">
            Open a class to see each subject. Content ready
            <Hint text={a.contentReady} /> · Student completion
            <Hint text={a.studentCompletion} />
          </p>
        </div>
        {report.grades.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[#6B7280]">No classes yet.</p>
        ) : (
          <ul className="divide-y divide-[#E5E5E5]">
            {report.grades.map((g) => {
              const open = openGrade === g.id;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => setOpenGrade(open ? null : g.id)}
                    aria-expanded={open}
                    className="grid w-full grid-cols-[1fr_auto] items-center gap-4 px-5 py-3 text-left hover:bg-[#F8F8F6] sm:grid-cols-[180px_1fr_1fr_auto]"
                  >
                    <span>
                      <span className="block text-sm font-medium text-[#111111]">{g.label}</span>
                      <span className="text-xs text-[#6B7280]">
                        {g.studentCount} students · {g.subjects.length} subjects
                      </span>
                    </span>
                    <span className="hidden sm:block">
                      <span className="mb-1 flex justify-between text-xs text-[#6B7280]">
                        <span>Content ready</span>
                        <span>{g.contentReadyPct}%</span>
                      </span>
                      <Bar value={g.contentReadyPct} tone="dark" />
                    </span>
                    <span className="hidden sm:block">
                      <span className="mb-1 flex justify-between text-xs text-[#6B7280]">
                        <span>Student completion</span>
                        <span>{g.studentCompletionPct}%</span>
                      </span>
                      <Bar value={g.studentCompletionPct} />
                    </span>
                    <span className="text-xs text-[#6B7280]">{open ? "Hide" : "Subjects"}</span>
                  </button>
                  {open ? (
                    <div className="overflow-x-auto px-5 pb-4">
                      <table className="w-full min-w-[560px] text-sm">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-[0.04em] text-[#6B7280]">
                            <th className="py-2 font-medium">Subject</th>
                            <th className="py-2 font-medium">Topics</th>
                            <th className="py-2 font-medium">Content ready</th>
                            <th className="py-2 font-medium">Completion</th>
                            <th className="py-2 font-medium">Quiz avg</th>
                            <th className="py-2 font-medium">
                              Readiness
                              <Hint text={a.readiness} />
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.subjects.map((sub) => (
                            <tr key={sub.id} className="border-t border-[#F3F3F0]">
                              <td className="py-2 font-medium text-[#111111]">{sub.name}</td>
                              <td className="py-2 text-[#6B7280]">{sub.topicCount}</td>
                              <td className="py-2">{sub.contentReadyPct}%</td>
                              <td className="py-2">{sub.studentCompletionPct}%</td>
                              <td className="py-2">
                                {sub.quizAvgPct == null ? "—" : `${sub.quizAvgPct}%`}
                              </td>
                              <td className="py-2">
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[11px] font-medium",
                                    BAND_STYLE[sub.band].className,
                                  )}
                                >
                                  {sub.readiness} · {BAND_STYLE[sub.band].label}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className={`rounded-2xl border p-5 lg:col-span-2 ${cardStyles.surface} ${cardStyles.purple}`}>
          <h3 className="text-[18px] font-medium text-[#111111]">
            Exam readiness
            <Hint text={a.readiness} />
          </h3>
          <p className="text-[13px] text-[#6B7280]">Upcoming exams in the next 45 days, per class.</p>
          <ul className="mt-3 space-y-2">
            {report.upcomingExams.length === 0 ? (
              <li className="text-sm text-[#6B7280]">No exams scheduled.</li>
            ) : (
              report.upcomingExams.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#111111]">{e.title}</p>
                    <p className="text-xs text-[#6B7280]">
                      {e.classLabel} · {e.subjectName} · {formatDate(e.examAt)} ({e.daysLeft}d)
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium",
                      BAND_STYLE[e.band].className,
                    )}
                  >
                    {e.readiness}/100 · {BAND_STYLE[e.band].label}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
        <section className={`rounded-2xl border p-5 ${cardStyles.surface} ${cardStyles.purple}`}>
          <h3 className="text-[18px] font-medium text-[#111111]">
            Doubt resolution
            <Hint text={a.doubts} />
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-[#F8F8F6] p-3">
              <dt className="text-xs text-[#6B7280]">Median reply</dt>
              <dd className="text-lg font-semibold text-[#111111]">
                {formatDuration(s.medianTurnaroundSeconds)}
              </dd>
            </div>
            <div className="rounded-xl bg-[#F8F8F6] p-3">
              <dt className="text-xs text-[#6B7280]">Unanswered</dt>
              <dd className="text-lg font-semibold text-[#111111]">{s.unansweredDoubts}</dd>
            </div>
            <div className="col-span-2 rounded-xl bg-[#F8F8F6] p-3">
              <dt className="text-xs text-[#6B7280]">Students asking (30 days)</dt>
              <dd className="text-lg font-semibold text-[#111111]">{s.studentsAsking}</dd>
            </div>
          </dl>
          <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
            Doubts by subject
          </p>
          <ul className="mt-2 space-y-2">
            {report.doubtsBySubject.length === 0 ? (
              <li className="text-sm text-[#6B7280]">No doubts asked in the last 30 days.</li>
            ) : (
              report.doubtsBySubject.map((d) => (
                <li key={d.name}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-[#111111]">{d.name}</span>
                    <span className="text-[#6B7280]">{d.count}</span>
                  </div>
                  <Bar value={(d.count / Math.max(1, report.doubtsBySubject[0]!.count)) * 100} />
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <details className="rounded-2xl border border-[#E5E5E5] bg-white p-5 text-[13px] text-[#6B7280]">
        <summary className="cursor-pointer font-medium text-[#111111]">How these numbers are calculated</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          {Object.values(a).map((line) => (
            <li key={line}>{line}</li>
          ))}
          <li>Report generated {formatDate(report.generatedAt)}.</li>
        </ul>
      </details>
    </div>
  );
}
