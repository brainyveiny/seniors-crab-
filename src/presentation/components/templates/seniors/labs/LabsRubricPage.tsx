"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, ClipboardCheck, FlaskConical, Plus, Send } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";

type LabDefinition = {
  id: string;
  title: string;
  subject: string;
  className?: string;
  steps: string[];
  rubric: { criterion: string; maxMarks: number }[];
  createdByName: string;
  createdAt: string;
};

type LabSubmission = {
  id: string;
  labId: string;
  studentId: string;
  studentName: string;
  completedSteps: number[];
  observations: string;
  score: number | null;
  maxScore: number;
  teacherFeedback: string;
  submittedAt: string;
};

type TeachingOption = { classId: string; className: string; subjectId: string; subjectName: string };

export function LabsRubricPage({ mode }: { mode: "teacher" | "student" }) {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;

  const [labs, setLabs] = useState<LabDefinition[]>([]);
  const [submissions, setSubmissions] = useState<LabSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  // Teacher create form
  const [title, setTitle] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [teachingOptions, setTeachingOptions] = useState<TeachingOption[]>([]);
  const selectedPair = teachingOptions.find((entry) => entry.subjectId === selectedSubjectId)
    ?? (teachingOptions.length === 1 ? teachingOptions[0] : null);
  const [error, setError] = useState("");
  const [stepsText, setStepsText] = useState(
    "Prepare specimen slide\nFocus under 10x & 40x objective\nRecord labeled observation",
  );
  const [rubricText, setRubricText] = useState(
    "Slide & Apparatus Setup: 3\nObservation Accuracy: 4\nConclusion & Viva: 3",
  );
  const [creating, setCreating] = useState(false);

  // Student active lab state
  const [checkedByLab, setCheckedByLab] = useState<Record<string, number[]>>({});
  const [obsByLab, setObsByLab] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  // Teacher grading state
  const [gradeScore, setGradeScore] = useState<Record<string, string>>({});
  const [gradeFeedback, setGradeFeedback] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!tenant) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/labs`);
      if (res.ok) {
        const json = (await res.json()) as {
          labs?: LabDefinition[];
          submissions?: LabSubmission[];
          teachingOptions?: TeachingOption[];
        };
        setLabs(json.labs ?? []);
        setSubmissions(json.submissions ?? []);
        setTeachingOptions(json.teachingOptions ?? []);
      } else {
        setLabs([]);
        setSubmissions([]);
        setTeachingOptions([]);
        setError("Could not load practical labs. Refresh to retry.");
      }
    } catch {
      setError("Could not load practical labs. Refresh to retry.");
    } finally {
      setLoading(false);
    }
  }, [tenant]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !tenant || !selectedPair) return;
    setError("");
    setCreating(true);
    try {
      const steps = stepsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const rubric = rubricText
        .split("\n")
        .map((line) => {
          const [crit, marks] = line.split(":");
          return {
            criterion: (crit ?? "").trim(),
            maxMarks: Math.max(1, Number((marks ?? "2").trim()) || 2),
          };
        })
        .filter((r) => r.criterion);

      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/labs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_lab", title, classId: selectedPair.classId, subjectId: selectedPair.subjectId, steps, rubric }),
      });
      if (res.ok) {
        setTitle("");
        await loadData();
      } else {
        setError("Could not publish the lab. Check the class, subject, and rubric and try again.");
      }
    } catch {
      setError("Could not publish the lab. Try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleStudentSubmit = async (lab: LabDefinition) => {
    if (!tenant) return;
    setError("");
    setSubmittingId(lab.id);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/labs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_lab",
          labId: lab.id,
          completedSteps: checkedByLab[lab.id] ?? [],
          observations: obsByLab[lab.id] ?? "",
        }),
      });
      if (res.ok) await loadData();
      else if (res.status === 409) {
        await loadData();
        setError("You already submitted this lab.");
      } else setError("Could not submit the lab. Your work is still here; try again.");
    } catch {
      setError("Could not submit the lab. Your work is still here; try again.");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleGrade = async (subId: string) => {
    if (!tenant) return;
    const rawScore = gradeScore[subId]?.trim() ?? "";
    const score = Number(rawScore);
    setError("");
    if (!rawScore || !Number.isFinite(score) || score < 0) {
      setError("Enter a valid score before saving the grade.");
      return;
    }
    const feedback = gradeFeedback[subId] ?? "";
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/labs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "grade_lab", submissionId: subId, score, feedback }),
      });
      if (res.ok) await loadData();
      else setError("Could not save the grade. Check the score and try again.");
    } catch {
      setError("Could not save the grade. Try again.");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className={`flex items-center gap-3 rounded-2xl border p-4 shadow-xs ${cardStyles.surface} ${cardStyles.amber}`}>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <FlaskConical className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-[#18181B]">
            Practical Labs &amp; Skill Rubrics
          </h2>
          <p className="text-xs text-[#71717A]">
            Step-by-step experiment checklists, coding/clinical tasks, and structured rubric grading.
          </p>
        </div>
      </div>

      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">{error}</p> : null}

      {mode === "teacher" ? (
        <form
          onSubmit={handleCreateLab}
          className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs"
        >
          <p className="text-xs font-bold text-[#18181B]">Create New Practical / Skill Rubric</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Practical title (e.g. Stomata Observation Lab)"
              className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
            />
            <select
              aria-label="Class and subject"
              value={selectedPair?.subjectId ?? ""}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              required
              className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
            >
              <option value="">Choose class and subject</option>
              {teachingOptions.map((pair) => <option key={pair.subjectId} value={pair.subjectId}>{pair.className} / {pair.subjectName}</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                Checklist Steps (one per line)
              </label>
              <textarea
                rows={4}
                value={stepsText}
                onChange={(e) => setStepsText(e.target.value)}
                className="w-full rounded-xl border border-[#E4E4E7] p-2.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                Rubric Criteria (Criterion: Marks)
              </label>
              <textarea
                rows={4}
                value={rubricText}
                onChange={(e) => setRubricText(e.target.value)}
                className="w-full rounded-xl border border-[#E4E4E7] p-2.5 text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={creating || !selectedPair}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
          >
            <Plus className="h-3.5 w-3.5" />
            Publish Practical Lab
          </button>
        </form>
      ) : null}

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-[#F4F4F5]" />
      ) : labs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-8 text-center text-xs text-[#71717A]">
          No practical labs published yet.
        </div>
      ) : (
        <div className="space-y-4">
          {labs.map((lab) => {
            const labSubs = submissions.filter((s) => s.labId === lab.id);
            const mySub = mode === "student" ? (labSubs.find((row) => row.score != null) ?? labSubs[0]) : null;
            const totalMarks = lab.rubric.reduce((a, b) => a + b.maxMarks, 0) || 10;
            const checked = checkedByLab[lab.id] ?? [];

            return (
              <div
                key={lab.id}
                className={`space-y-3 rounded-2xl border p-5 shadow-xs ${cardStyles.surface} ${cardStyles.amber}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {lab.className ? lab.className + " / " : ""}{lab.subject} · {totalMarks} Marks
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-[#18181B]">{lab.title}</h3>
                  </div>
                  <span className="text-[11px] text-[#71717A]">By {lab.createdByName}</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#3F3F46]">Practical Steps</p>
                    {lab.steps.map((step, idx) => (
                      <label
                        key={idx}
                        className="flex items-start gap-2 rounded-xl border border-[#F4F4F5] bg-[#FAFAFA] px-3 py-2 text-xs text-[#18181B]"
                      >
                        {mode === "student" ? (
                          <input
                            type="checkbox"
                            checked={checked.includes(idx)}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...checked, idx]
                                : checked.filter((x) => x !== idx);
                              setCheckedByLab((p) => ({ ...p, [lab.id]: next }));
                            }}
                            className="mt-0.5"
                          />
                        ) : (
                          <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span>{step}</span>
                      </label>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#3F3F46]">Grading Rubric</p>
                    {lab.rubric.map((r, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-xl border border-[#F4F4F5] bg-[#FAFAFA] px-3 py-2 text-xs"
                      >
                        <span className="text-[#18181B]">{r.criterion}</span>
                        <span className="font-semibold text-[#52525B]">{r.maxMarks} pts</span>
                      </div>
                    ))}
                  </div>
                </div>

                {mode === "student" ? (
                  mySub ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                      <p className="font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Submitted ({mySub.completedSteps.length}/{lab.steps.length} steps)
                        {mySub.score !== null ? ` · Score: ${mySub.score}/${mySub.maxScore}` : " · Pending review"}
                      </p>
                      {mySub.teacherFeedback ? (
                        <p className="mt-1 text-emerald-800">Feedback: {mySub.teacherFeedback}</p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 border-t border-[#F4F4F5] pt-3 sm:flex-row">
                      <input
                        type="text"
                        value={obsByLab[lab.id] ?? ""}
                        onChange={(e) => setObsByLab((p) => ({ ...p, [lab.id]: e.target.value }))}
                        placeholder="Record your observation / result or repo link..."
                        className="flex-1 rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={submittingId === lab.id}
                        onClick={() => void handleStudentSubmit(lab)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Submit Lab
                      </button>
                    </div>
                  )
                ) : labSubs.length > 0 ? (
                  <div className="space-y-2 border-t border-[#F4F4F5] pt-3">
                    <p className="text-xs font-semibold text-[#18181B]">
                      Student Submissions ({labSubs.length})
                    </p>
                    {labSubs.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAFAFA] p-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#18181B]">
                            {sub.studentName} ({sub.completedSteps.length}/{lab.steps.length} steps)
                          </p>
                          <p className="text-[#52525B]">{sub.observations || "No observation note"}</p>
                        </div>
                        {sub.score !== null ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-800">
                            Graded: {sub.score}/{sub.maxScore}
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={sub.maxScore}
                              placeholder={`0-${sub.maxScore}`}
                              value={gradeScore[sub.id] ?? ""}
                              onChange={(e) =>
                                setGradeScore((p) => ({ ...p, [sub.id]: e.target.value }))
                              }
                              className="w-16 rounded-lg border border-[#E4E4E7] px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="Feedback"
                              value={gradeFeedback[sub.id] ?? ""}
                              onChange={(e) =>
                                setGradeFeedback((p) => ({ ...p, [sub.id]: e.target.value }))
                              }
                              className="w-36 rounded-lg border border-[#E4E4E7] px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleGrade(sub.id)}
                              className="rounded-lg bg-[#18181B] px-2.5 py-1 font-semibold text-white"
                            >
                              Save
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
