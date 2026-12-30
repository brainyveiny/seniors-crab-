"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { SeniorsCard, SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { formatDate } from "@/shared/lib/format-date";

type Summary = {
  classes: { id: string; label: string }[];
  classId: string | null;
  from: string;
  to: string;
  truncated: boolean;
  totalQuestions: number;
  totalStudents: number;
  topics: {
    topicTitle: string;
    subjectName: string;
    questions: number;
    students: number;
    keywords: string[];
    sampleQuestions: string[];
  }[];
  keywords: { word: string; count: number }[];
  confusions: { topicTitle: string; confusion: string; count: number; suggestion: string }[];
  ai: {
    provider: string;
    overview: string;
    confusions: { topicTitle: string; confusion: string; suggestion: string }[];
  } | null;
  aiStatus: "used" | "offline" | "failed" | "skipped";
};

const SELECT =
  "rounded-xl border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#C1121F] focus:outline-none";

/**
 * Weekly summary of the doubts students in the teacher's classes asked the AI
 * doubt solver: aggregate activity by currently assigned topic.
 */
export function TeacherDoubtSummaryPage() {
  const ctx = useSeniorsSite();
  const [classId, setClassId] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    const qs = classId ? `?classId=${encodeURIComponent(classId)}` : "";
    Promise.resolve()
      .then(() => {
        if (!cancelled) {
          setLoading(true);
          setSummary(null);
          setError("");
        }
        return fetch(`/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/teacher/doubt-summary${qs}`, {
          cache: "no-store",
        });
      })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as { summary?: Summary; error?: string };
        if (!res.ok || !json.summary) throw new Error(json.error || "Could not load the summary");
        if (!cancelled) setSummary(json.summary);
      })
      .catch((err) => {
        if (!cancelled) {
          setSummary(null);
          setError(err instanceof Error ? err.message : "Could not load the summary");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, classId, nonce]);

  const confusions =
    summary?.ai && summary.ai.confusions.length > 0
      ? summary.ai.confusions.map((c) => ({ ...c, count: 0 }))
      : (summary?.confusions ?? []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-[#6B7280]">
          {summary ? `${formatDate(summary.from)} to ${formatDate(summary.to)}` : "Last 7 days"}
        </p>
        <div className="flex items-center gap-2">
          <select
            className={SELECT}
            value={classId}
            onChange={(e) => { setSummary(null); setClassId(e.target.value); }}
            aria-label="Class"
          >
            <option value="">All my classes</option>
            {(summary?.classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => { setSummary(null); setNonce((n) => n + 1); }}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-white px-3 text-sm font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">{error}</p>
      ) : null}

      {loading && !summary ? (
        <div className="flex items-center gap-2 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" /> Building the summary…
        </div>
      ) : summary && summary.totalQuestions === 0 ? (
        <SeniorsEmptyState
          title="No doubts this week"
          description="When students ask topic-linked doubts in your assigned subjects, aggregate counts appear here. Private conversation text is not shared."
        />
      ) : summary ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <SeniorsCard className="p-4">
              <p className="text-xs font-medium text-[#6B7280]">Questions counted{summary.truncated ? " (latest 500)" : ""}</p>
              <p className="mt-1 text-3xl font-bold text-[#111827]">{summary.totalQuestions}</p>
            </SeniorsCard>
            <SeniorsCard className="p-4">
              <p className="text-xs font-medium text-[#6B7280]">Students asking</p>
              <p className="mt-1 text-3xl font-bold text-[#111827]">{summary.totalStudents}</p>
            </SeniorsCard>
            <SeniorsCard className="p-4">
              <p className="text-xs font-medium text-[#6B7280]">Topics with doubts</p>
              <p className="mt-1 text-3xl font-bold text-[#111827]">{summary.topics.length}</p>
            </SeniorsCard>
          </div>

          <SeniorsCard className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#111827]">
                <Sparkles className="h-4 w-4 text-[#C1121F]" /> Overview
              </h2>
              <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563]">
                {summary.aiStatus === "used"
                  ? `AI summary (${summary.ai?.provider})`
                  : summary.aiStatus === "offline"
                    ? "AI offline: topic counts"
                    : summary.aiStatus === "failed"
                      ? "AI unavailable: topic counts"
                      : "Topic counts"}
              </span>
            </div>
            <p className="mt-2 text-sm text-[#374151]">
              {summary.ai?.overview ||
                `${summary.totalQuestions} questions from ${summary.totalStudents} students. Most asked about ${summary.topics
                  .slice(0, 3)
                  .map((t) => t.topicTitle)
                  .join(", ")}.`}
            </p>
            <p className="mt-2 text-xs text-[#6B7280]">Aggregate counts only; student question text stays private.</p>
          </SeniorsCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SeniorsCard className="p-5">
              <h2 className="text-base font-bold text-[#111827]">Top topics</h2>
              <ul className="mt-3 space-y-3">
                {summary.topics.slice(0, 8).map((t) => (
                  <li key={`${t.subjectName}-${t.topicTitle}`} className="rounded-xl border border-[#E5E7EB] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111827]">{t.topicTitle}</p>
                        <p className="text-xs text-[#6B7280]">{t.subjectName || "No topic selected"}</p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#374151]">
                        {t.questions} questions · {t.students} students
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </SeniorsCard>

            <SeniorsCard className="p-5">
              <h2 className="text-base font-bold text-[#111827]">Topics to revisit</h2>
              {confusions.length === 0 ? (
                <p className="mt-3 text-sm text-[#6B7280]">No repeating topic pattern this week.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {confusions.map((c, i) => (
                    <li key={`${c.topicTitle}-${i}`} className="rounded-xl border border-[#E5E7EB] p-3">
                      <p className="text-sm font-semibold text-[#111827]">{c.confusion}</p>
                      <p className="text-xs text-[#6B7280]">
                        {c.topicTitle || "General"}
                        {c.count > 1 ? ` · ${c.count} questions` : ""}
                      </p>
                      {c.suggestion ? <p className="mt-1 text-xs text-[#374151]">{c.suggestion}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </SeniorsCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
