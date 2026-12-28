"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, FileCheck2, Loader2, Sparkles } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";

type SubjectiveEvaluation = {
  id: string;
  studentName: string;
  question: string;
  markingScheme: string;
  studentAnswer: string;
  maxMarks: number;
  suggestedMarks: number;
  breakdown: string;
  missingPoints: string[];
  mode: string;
  createdAt: string;
};

export function SubjectiveGradingPage({ mode }: { mode: "teacher" | "student" }) {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;

  const [question, setQuestion] = useState(
    "Explain the role of chlorophyll and stomata in photosynthesis.",
  );
  const [markingScheme, setMarkingScheme] = useState(
    "Chlorophyll absorbs light energy in chloroplasts\nStomata allow CO2 intake and oxygen release\nLight energy splits water and converts CO2 into glucose",
  );
  const [studentAnswer, setStudentAnswer] = useState("");
  const [maxMarks, setMaxMarks] = useState(5);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluations, setEvaluations] = useState<SubjectiveEvaluation[]>([]);

  const loadHistory = useCallback(async () => {
    if (!tenant) return;
    const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/grading`);
    if (res.ok) {
      const json = (await res.json()) as { evaluations?: SubjectiveEvaluation[] };
      setEvaluations(json.evaluations ?? []);
    }
  }, [tenant]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !studentAnswer.trim()) return;
    setEvaluating(true);
    setError(null);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/grading`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, markingScheme, studentAnswer, maxMarks }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Evaluation failed");
      setStudentAnswer("");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className={`flex items-center gap-3 rounded-2xl border p-4 shadow-xs ${cardStyles.surface} ${cardStyles.green}`}>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
          <FileCheck2 className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            Subjective Answer Evaluator
          </h2>
          <p className="text-xs text-[#71717A]">
            {mode === "teacher"
              ? "Review preliminary marking suggestions against your board marking scheme. Only a teacher can award official marks."
              : "Practice long-form answers with approximate feedback. This does not assign school grades."}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleEvaluate}
        className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs"
      >
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-9">
            <label className="mb-1 block text-xs font-semibold text-[#3F3F46]">
              Exam Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
              className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-[#3F3F46]">
              Max Marks
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={maxMarks}
              onChange={(e) => setMaxMarks(Number(e.target.value) || 5)}
              className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3F3F46]">
              Marking Scheme Checkpoints (one per line)
            </label>
            <textarea
              rows={4}
              value={markingScheme}
              onChange={(e) => setMarkingScheme(e.target.value)}
              required
              className="w-full rounded-xl border border-[#E4E4E7] p-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3F3F46]">
              {mode === "teacher" ? "Student Answer" : "Your Answer"}
            </label>
            <textarea
              rows={4}
              value={studentAnswer}
              onChange={(e) => setStudentAnswer(e.target.value)}
              required
              placeholder="Write or paste the long-form answer here..."
              className="w-full rounded-xl border border-[#E4E4E7] p-3 text-xs"
            />
          </div>
        </div>

        {error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={evaluating || !studentAnswer.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-50"
        >
          {evaluating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          Get Marking Suggestions
        </button>
      </form>

      {evaluations.length > 0 ? (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#71717A]">
            Recent Evaluations
          </h3>
          {evaluations.map((ev) => (
            <div
              key={ev.id}
              className={`space-y-2 rounded-2xl border p-4 shadow-xs ${cardStyles.surface} ${cardStyles.green}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#18181B]">{ev.question}</p>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Suggested: {ev.suggestedMarks} / {ev.maxMarks}
                </span>
              </div>
              <p className="text-xs text-[#52525B]">{ev.breakdown}</p>
              {ev.missingPoints.length > 0 ? (
                <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-semibold">Points to review (not proof of omission):</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5">
                    {ev.missingPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
