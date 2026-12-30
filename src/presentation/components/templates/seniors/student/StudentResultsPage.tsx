"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { AttendanceSummary } from "@/domain/seniors/exam-results";

type StudentExamGroup = {
  examId: string;
  title: string;
  examAt: string;
  className: string;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  overallGrade: string;
  subjects: Array<{
    id: string;
    subject: string;
    marksObtained: number;
    maxMarks: number;
    isAbsent?: boolean;
    grade: string;
    remarks: string;
  }>;
};

export function StudentResultsPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [exams, setExams] = useState<StudentExamGroup[]>([]);
  const [attendance, setAttendance] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/student/results`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load results");
        if (cancelled) return;
        setExams(json.exams ?? []);
        setAttendance(json.attendance ?? null);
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

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">My exam results</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Published subject-wise marks and attendance summary.
        </p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {attendance ? (
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
          <div>
            <p className="text-xs text-neutral-500">Attendance</p>
            <p className="text-xl font-bold text-neutral-900">{attendance.percentage}%</p>
          </div>
          <div>
            <p className="text-xs text-neutral-500">Present</p>
            <p className="text-xl font-bold text-emerald-700">{attendance.present}</p>
          </div>
          <div>
            <p className="text-xs text-neutral-500">Absent</p>
            <p className="text-xl font-bold text-red-700">{attendance.absent}</p>
          </div>
        </div>
      ) : null}

      {loading ? <p className="text-sm text-neutral-500">Loading results…</p> : null}

      {!loading && exams.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
          No published exam results yet.
        </p>
      ) : null}

      {exams.map((exam) => (
        <section key={exam.examId} className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-3">
            <div>
              <h2 className="font-semibold text-neutral-900">{exam.title}</h2>
              <p className="text-xs text-neutral-500">
                {exam.className || "Class"} · {new Date(exam.examAt).toLocaleDateString("en-IN")}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-neutral-900">
                {exam.totalObtained} / {exam.totalMax} ({exam.percentage}%)
              </p>
              <p className="text-xs font-semibold text-neutral-600">Grade {exam.overallGrade}</p>
            </div>
          </div>
          <div className="divide-y divide-neutral-100">
            {exam.subjects.map((sub) => (
              <div key={sub.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-neutral-900">{sub.subject}</p>
                  {sub.remarks ? <p className="text-xs text-neutral-500">{sub.remarks}</p> : null}
                </div>
                <p className="text-sm font-semibold text-neutral-900">
                  {sub.isAbsent ? "Absent" : `${sub.marksObtained} / ${sub.maxMarks}`}{" "}
                  <span className="ml-1 rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-bold text-neutral-700">
                    {sub.isAbsent ? "AB" : sub.grade}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
