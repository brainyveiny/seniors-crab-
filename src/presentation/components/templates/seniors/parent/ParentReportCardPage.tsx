"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { AttendanceSummary } from "@/domain/seniors/exam-results";

type ReportCardPayload = {
  school: { name: string; logoUrl: string; brandColor: string } | null;
  children: Array<{ id: string; fullName: string }>;
  selectedChild: { id: string; fullName: string; rollNumber: string; className: string } | null;
  exams: Array<{
    examId: string;
    title: string;
    examAt: string;
    className: string;
    totalObtained: number;
    totalMax: number;
    absentCount?: number;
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
      enteredByName: string;
    }>;
  }>;
  attendance: AttendanceSummary | null;
  observations: Array<{
    id: string;
    teacherName: string;
    subjectName: string;
    kind: string;
    body: string;
    createdAt: string;
  }>;
};

export function ParentReportCardPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [data, setData] = useState<ReportCardPayload | null>(null);
  const [childId, setChildId] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (requestedChildId?: string) => {
      if (!tenant) return;
      setLoading(true);
      setError("");
      try {
        const q = requestedChildId ? `?childId=${encodeURIComponent(requestedChildId)}` : "";
        const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/parent/report-card${q}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load report card");
        setData(json as ReportCardPayload);
        setChildId(json.selectedChild?.id ?? "");
        if (json.exams?.length > 0) {
          setSelectedExamId((prev) =>
            json.exams.some((e: { examId: string }) => e.examId === prev)
              ? prev
              : json.exams[0].examId,
          );
        } else {
          setSelectedExamId("");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    },
    [tenant],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const activeExam = data?.exams.find((e) => e.examId === selectedExamId) ?? data?.exams[0] ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">Term report card</h1>
          <p className="mt-0.5 text-sm text-neutral-600">
            Published marks, attendance, and teacher remarks for your linked child.
          </p>
        </div>
        {activeExam ? (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800"
          >
            Print / Save PDF
          </button>
        ) : null}
      </div>

      <div className="grid gap-3 print:hidden sm:grid-cols-2">
        {data && data.children.length > 1 ? (
          <label className="block text-sm">
            <span className="font-medium text-neutral-700">Child</span>
            <select
              className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
              value={childId}
              onChange={(e) => void load(e.target.value)}
            >
              {data.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {data && data.exams.length > 1 ? (
          <label className="block text-sm">
            <span className="font-medium text-neutral-700">Exam / Term</span>
            <select
              className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
            >
              {data.exams.map((e) => (
                <option key={e.examId} value={e.examId}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 print:hidden">
          {error}
        </p>
      ) : null}

      {loading ? <p className="text-sm text-neutral-500">Loading report card…</p> : null}

      {!loading && data && !activeExam ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
          No published term report card is available yet.
        </p>
      ) : null}

      {data && activeExam && data.selectedChild ? (
        <article className="rounded-xl border border-neutral-300 bg-white p-5 shadow-sm print:border-0 print:p-0 print:shadow-none sm:p-8">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-neutral-900 pb-4">
            <div className="flex items-center gap-3">
              {data.school?.logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={data.school.logoUrl}
                  alt={data.school.name}
                  className="h-12 w-12 rounded-lg object-contain"
                />
              ) : null}
              <div>
                <h2 className="text-lg font-bold text-neutral-900 sm:text-xl">
                  {data.school?.name || "School"}
                </h2>
                <p className="text-xs uppercase tracking-wide text-neutral-600">
                  Progress Report · {activeExam.title}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-neutral-600">
              <p>{new Date(activeExam.examAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
            </div>
          </header>

          <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-neutral-500">Student</dt>
              <dd className="font-semibold text-neutral-900">{data.selectedChild.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Class</dt>
              <dd className="font-semibold text-neutral-900">
                {data.selectedChild.className || activeExam.className || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Roll no.</dt>
              <dd className="font-semibold text-neutral-900">
                {data.selectedChild.rollNumber || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Attendance</dt>
              <dd className="font-semibold text-neutral-900">
                {data.attendance
                  ? `${data.attendance.percentage}% (${data.attendance.present}/${data.attendance.totalDays})`
                  : "—"}
              </dd>
            </div>
          </dl>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-300 text-left text-xs uppercase tracking-wide text-neutral-600">
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3 text-right">Marks</th>
                  <th className="py-2 pr-3 text-center">Grade</th>
                  <th className="py-2">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {activeExam.subjects.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2.5 pr-3 font-medium text-neutral-900">{sub.subject}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-neutral-900">
                      {sub.isAbsent ? "Absent" : `${sub.marksObtained} / ${sub.maxMarks}`}
                    </td>
                    <td className="py-2.5 pr-3 text-center font-bold text-neutral-800">
                      {sub.isAbsent ? "AB" : sub.grade}
                    </td>
                    <td className="py-2.5 text-neutral-600">{sub.remarks || "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-neutral-900 font-bold text-neutral-900">
                  <td className="py-2.5 pr-3">Total</td>
                  <td className="py-2.5 pr-3 text-right">
                    {activeExam.totalObtained} / {activeExam.totalMax}
                  </td>
                  <td className="py-2.5 pr-3 text-center">{activeExam.overallGrade}</td>
                  <td className="py-2.5">
                    {activeExam.percentage}%
                    {activeExam.absentCount ? (
                      <span className="ml-2 text-xs font-normal text-neutral-500">
                        ({activeExam.absentCount} AB excluded)
                      </span>
                    ) : null}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {data.observations.length > 0 ? (
            <section className="mt-5 border-t border-neutral-200 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                Teacher observations
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm text-neutral-700">
                {data.observations.slice(0, 5).map((obs) => (
                  <li key={obs.id}>
                    <span className="font-medium text-neutral-900">
                      {obs.subjectName || obs.teacherName || "Teacher"}:
                    </span>{" "}
                    {obs.body}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <footer className="mt-8 grid grid-cols-2 gap-8 pt-6 text-center text-xs text-neutral-500">
            <div className="border-t border-neutral-300 pt-2">Class Teacher Signature</div>
            <div className="border-t border-neutral-300 pt-2">Principal Signature</div>
          </footer>
        </article>
      ) : null}
    </div>
  );
}
