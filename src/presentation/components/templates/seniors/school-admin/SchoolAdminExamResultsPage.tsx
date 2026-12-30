"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type AdminExamRow = {
  id: string;
  title: string;
  className: string;
  examAt: string;
  totalEntries: number;
  draftCount: number;
  publishedCount: number;
  subjects: string[];
};

export function SchoolAdminExamResultsPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [exams, setExams] = useState<AdminExamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!tenant) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/exam-results`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load exam results");
      setExams(json.exams ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [tenant]);

  useEffect(() => {
    void load();
  }, [load]);

  async function togglePublish(examId: string, action: "publish" | "unpublish") {
    setBusyId(`${examId}:${action}`);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/exam-results`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");
      setNotice(
        action === "publish"
          ? `Approved & published ${json.updatedCount} result record(s).`
          : `Unpublished ${json.updatedCount} result record(s) back to draft.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">Exam results & publishing</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Review draft marks entered by teachers and publish them to students and parents.
        </p>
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

      {loading ? <p className="text-sm text-neutral-500">Loading exams…</p> : null}

      {!loading && exams.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
          No exams found yet.
        </p>
      ) : null}

      <div className="space-y-3">
        {exams.map((exam) => (
          <div
            key={exam.id}
            className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 className="font-semibold text-neutral-900">
                {exam.title}{" "}
                {exam.className ? (
                  <span className="text-sm font-normal text-neutral-500">· {exam.className}</span>
                ) : null}
              </h2>
              <p className="mt-0.5 text-xs text-neutral-500">
                {exam.totalEntries} total entries · {exam.draftCount} draft ·{" "}
                {exam.publishedCount} published
                {exam.subjects.length ? ` · ${exam.subjects.join(", ")}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId !== null || exam.totalEntries === 0}
                onClick={() => void togglePublish(exam.id, "publish")}
                className="rounded-lg bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {busyId === `${exam.id}:publish` ? "Publishing…" : "Approve & publish"}
              </button>
              <button
                type="button"
                disabled={busyId !== null || exam.publishedCount === 0}
                onClick={() => void togglePublish(exam.id, "unpublish")}
                className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              >
                {busyId === `${exam.id}:unpublish` ? "Updating…" : "Unpublish"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
