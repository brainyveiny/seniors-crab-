"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { computeExamGrade } from "@/domain/seniors/exam-results";

type ExamSummary = {
  id: string;
  title: string;
  subjectName: string;
  examAt: string;
  targetClassId: string | null;
  className: string;
  totalMarks: number | null;
};

type AssignmentPair = {
  classId: string;
  className: string;
  subjectName: string;
};

type StudentRow = {
  id: string;
  fullName: string;
  rollNumber: string;
};

type ExistingResult = {
  id: string;
  studentId: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  grade: string;
  remarks: string;
  status: string;
  version: number;
};

type DraftRow = {
  marks: string;
  remarks: string;
  expectedVersion?: number;
  status?: string;
};

export function TeacherExamMarksPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [assignments, setAssignments] = useState<AssignmentPair[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<"draft" | "publish" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/teacher/exam-results`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load exams");
        if (cancelled) return;
        setExams(json.exams ?? []);
        setAssignments(json.assignments ?? []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenant]);

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? null,
    [exams, selectedExamId],
  );

  const allowedSubjects = useMemo(() => {
    if (!selectedExam?.targetClassId) return [];
    return assignments
      .filter((a) => a.classId === selectedExam.targetClassId)
      .map((a) => a.subjectName);
  }, [assignments, selectedExam]);

  async function loadRoster(examId: string, subject: string) {
    if (!examId || !subject) return;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const url = `/api/tenants/${encodeURIComponent(tenant)}/seniors/teacher/exam-results?examId=${encodeURIComponent(examId)}&subject=${encodeURIComponent(subject)}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load class roster");
      setStudents(json.students ?? []);
      const results = (json.results ?? []) as ExistingResult[];
      const map: Record<string, DraftRow> = {};
      if (results.length > 0) setMaxMarks(String(results[0].maxMarks));
      else if (json.exam?.totalMarks) setMaxMarks(String(json.exam.totalMarks));
      for (const s of (json.students ?? []) as StudentRow[]) {
        const hit = results.find((r) => r.studentId === s.id);
        map[s.id] = {
          marks: hit ? String(hit.marksObtained) : "",
          remarks: hit?.remarks ?? "",
          expectedVersion: hit?.version,
          status: hit?.status,
        };
      }
      setDrafts(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load roster");
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }

  async function saveMarks(mode: "draft" | "publish") {
    if (!selectedExamId || !selectedSubject) return;
    setError("");
    setNotice("");
    const parsedMax = Number(maxMarks);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0 || parsedMax > 1000) {
      setError("Max marks must be between 1 and 1000.");
      return;
    }

    const entries = [];
    for (const s of students) {
      const row = drafts[s.id];
      if (!row || row.marks.trim() === "") continue;
      const val = Number(row.marks);
      if (!Number.isFinite(val) || val < 0 || val > parsedMax) {
        setError(`Invalid marks for ${s.fullName}: enter a number from 0 to ${parsedMax}.`);
        return;
      }
      entries.push({
        studentId: s.id,
        marksObtained: val,
        maxMarks: parsedMax,
        remarks: row.remarks ?? "",
        ...(row.expectedVersion !== undefined ? { expectedVersion: row.expectedVersion } : {}),
      });
    }

    if (entries.length === 0) {
      setError("Enter marks for at least one student before saving.");
      return;
    }

    setSaving(mode);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/teacher/exam-results`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: selectedExamId, subject: selectedSubject, mode, entries }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save marks");
      setNotice(
        mode === "publish"
          ? `Published marks for ${json.savedCount} student(s).`
          : `Saved draft marks for ${json.savedCount} student(s).`,
      );
      await loadRoster(selectedExamId, selectedSubject);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save marks");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">Exam marks entry</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Enter marks for your assigned classes and subjects. Drafts stay private until published.
        </p>
      </div>

      <div className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <label className="block text-sm">
          <span className="font-medium text-neutral-700">Exam</span>
          <select
            className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-sm"
            value={selectedExamId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedExamId(id);
              const ex = exams.find((x) => x.id === id);
              const firstSub = ex?.targetClassId
                ? assignments.find((a) => a.classId === ex.targetClassId)?.subjectName ?? ""
                : "";
              setSelectedSubject(firstSub);
              setStudents([]);
              if (id && firstSub) void loadRoster(id, firstSub);
            }}
          >
            <option value="">Select exam…</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} {ex.className ? `(${ex.className})` : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="font-medium text-neutral-700">Subject</span>
          <select
            className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-sm"
            value={selectedSubject}
            disabled={!selectedExamId}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              if (selectedExamId && e.target.value) void loadRoster(selectedExamId, e.target.value);
            }}
          >
            <option value="">Select subject…</option>
            {allowedSubjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="font-medium text-neutral-700">Max marks</span>
          <input
            type="number"
            inputMode="decimal"
            min={1}
            max={1000}
            className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"
            value={maxMarks}
            onChange={(e) => setMaxMarks(e.target.value)}
          />
        </label>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}

      {loading && students.length === 0 ? (
        <p className="text-sm text-neutral-500">Loading…</p>
      ) : null}

      {!loading && selectedExamId && allowedSubjects.length === 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          You are not assigned to any subject for this class.
        </p>
      ) : null}

      {students.length > 0 ? (
        <div className="space-y-3">
          {students.map((s) => {
            const row = drafts[s.id] ?? { marks: "", remarks: "" };
            const num = row.marks.trim() === "" ? null : Number(row.marks);
            const grade =
              num !== null && Number.isFinite(num) && Number(maxMarks) > 0
                ? computeExamGrade(num, Number(maxMarks))
                : "—";
            return (
              <div
                key={s.id}
                className="rounded-xl border border-neutral-200 bg-white p-3.5 shadow-sm sm:grid sm:grid-cols-[1fr_110px_60px_1fr] sm:items-center sm:gap-3"
              >
                <div className="mb-2 flex items-center justify-between sm:mb-0 sm:block">
                  <div>
                    <p className="text-sm font-semibold text-neutral-900">{s.fullName}</p>
                    <p className="text-xs text-neutral-500">
                      {s.rollNumber ? `Roll ${s.rollNumber}` : "Student"}
                      {row.status ? (
                        <span className="ml-2 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium capitalize text-neutral-700">
                          {row.status}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <span className="rounded-md bg-neutral-100 px-2 py-1 text-xs font-bold text-neutral-800 sm:hidden">
                    {grade}
                  </span>
                </div>

                <label className="block text-xs text-neutral-500 sm:text-sm">
                  <span className="sm:hidden">Marks (0–{maxMarks})</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={Number(maxMarks) || 100}
                    step="0.5"
                    placeholder={`0–${maxMarks}`}
                    aria-label={`Marks for ${s.fullName}`}
                    className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm sm:mt-0"
                    value={row.marks}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [s.id]: { ...row, marks: e.target.value },
                      }))
                    }
                  />
                </label>

                <div className="hidden text-center text-sm font-bold text-neutral-800 sm:block">
                  {grade}
                </div>

                <label className="mt-2 block text-xs text-neutral-500 sm:mt-0 sm:text-sm">
                  <span className="sm:hidden">Remarks</span>
                  <input
                    type="text"
                    maxLength={500}
                    placeholder="Optional teacher remark"
                    aria-label={`Remarks for ${s.fullName}`}
                    className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm sm:mt-0"
                    value={row.remarks}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [s.id]: { ...row, remarks: e.target.value },
                      }))
                    }
                  />
                </label>
              </div>
            );
          })}

          <div className="sticky bottom-3 flex flex-wrap gap-2 rounded-xl border border-neutral-200 bg-white/95 p-3 shadow-md backdrop-blur">
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void saveMarks("draft")}
              className="flex-1 rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60 sm:flex-none"
            >
              {saving === "draft" ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void saveMarks("publish")}
              className="flex-1 rounded-lg bg-neutral-900 px-4 py-3 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 sm:flex-none"
            >
              {saving === "publish" ? "Publishing…" : "Publish marks"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
