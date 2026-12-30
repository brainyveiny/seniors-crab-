"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CONSENT_FEATURES } from "@/domain/seniors/guardian-consent";

type MissingCoreRow = {
  studentId: string;
  studentName: string;
  className: string;
  rollNumber: string;
  linkedGuardianIds: string[];
};

type CoverageData = {
  noticeVersion: string;
  totalStudents: number;
  byFeature: Record<string, number>;
  missingCoreCount: number;
  missingCore: MissingCoreRow[];
};

type DeletionReq = {
  id: string;
  studentId: string;
  requestedRole: string;
  status: string;
  legalHold: boolean;
  legalHoldReason: string;
  reason: string;
  createdAt: string;
};

export function SchoolAdminConsentPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [coverage, setCoverage] = useState<CoverageData | null>(null);
  const [requests, setRequests] = useState<DeletionReq[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [paper, setPaper] = useState({
    studentId: "",
    guardianId: "",
    feature: "core_academic",
    evidenceRef: "",
    secondConfirmation: false,
  });

  const load = useCallback(async () => {
    if (!tenant) return;
    try {
      const [cRes, dRes] = await Promise.all([
        fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/consent`),
        fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/privacy/deletion`),
      ]);
      const cJson = await cRes.json();
      const dJson = await dRes.json();
      if (!cRes.ok) throw new Error(cJson.error || "Failed to load consent coverage");
      setCoverage(cJson as CoverageData);
      setRequests(dJson.requests ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }, [tenant]);

  useEffect(() => {
    void load();
  }, [load]);

  async function recordPaper(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...paper,
          noticeVersion: coverage?.noticeVersion,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not record paper consent");
      setNotice("Paper consent recorded with audit reference.");
      setPaper({ studentId: "", guardianId: "", feature: "core_academic", evidenceRef: "", secondConfirmation: false });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  async function deletionAction(requestId: string, action: string, extra?: Record<string, unknown>) {
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/privacy/deletion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action, ...(extra ?? {}) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");
      setNotice(`Deletion request updated (${action}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">
            Consent Coverage & Privacy Lifecycle
          </h1>
          <p className="mt-0.5 text-sm text-neutral-600">
            Track verifiable parental consent, record signed paper forms, and process deletion requests.
          </p>
        </div>
        <a
          href={`/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/consent?format=csv`}
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
        >
          Export CSV
        </a>
      </div>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {notice ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p> : null}

      {coverage ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">Total students</p>
            <p className="text-2xl font-bold text-neutral-900">{coverage.totalStudents}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs text-amber-800">Missing core consent</p>
            <p className="text-2xl font-bold text-amber-900">{coverage.missingCoreCount}</p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">Live AI granted</p>
            <p className="text-2xl font-bold text-neutral-900">{coverage.byFeature.live_ai ?? 0}</p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">Wellbeing sharing</p>
            <p className="text-2xl font-bold text-neutral-900">{coverage.byFeature.wellbeing_sharing ?? 0}</p>
          </div>
        </div>
      ) : null}

      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-neutral-900">Record school-assisted paper consent</h2>
        <p className="mt-0.5 text-xs text-neutral-500">
          Requires a linked guardian, non-sensitive paper reference ID, and second confirmation. Never upload scans or IDs.
        </p>
        <form onSubmit={recordPaper} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            required
            placeholder="Student ID"
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm"
            value={paper.studentId}
            onChange={(e) => setPaper({ ...paper, studentId: e.target.value })}
          />
          <input
            required
            placeholder="Linked Guardian ID"
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm"
            value={paper.guardianId}
            onChange={(e) => setPaper({ ...paper, guardianId: e.target.value })}
          />
          <select
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
            value={paper.feature}
            onChange={(e) => setPaper({ ...paper, feature: e.target.value })}
          >
            {CONSENT_FEATURES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <input
            required
            placeholder="Evidence ref (e.g. Binder-2026-041)"
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm"
            value={paper.evidenceRef}
            onChange={(e) => setPaper({ ...paper, evidenceRef: e.target.value })}
          />
          <label className="flex items-center gap-2 text-xs text-neutral-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={paper.secondConfirmation}
              onChange={(e) => setPaper({ ...paper, secondConfirmation: e.target.checked })}
            />
            I confirm a signed paper consent form from the verified guardian is on file at the school.
          </label>
          <button
            type="submit"
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 sm:w-fit"
          >
            Record paper consent
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-neutral-900">Deletion requests</h2>
        {requests.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No deletion requests yet.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {requests.map((r) => (
              <div key={r.id} className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-neutral-600">
                  <p className="font-semibold text-neutral-900">
                    Student {r.studentId} · {r.status}
                    {r.legalHold ? <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-red-700">Legal hold</span> : null}
                  </p>
                  <p>{r.reason || "No reason provided"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void deletionAction(r.id, "set_legal_hold", { legalHold: !r.legalHold })}
                    className="rounded border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700"
                  >
                    {r.legalHold ? "Lift hold" : "Legal hold"}
                  </button>
                  {r.status === "pending" ? (
                    <button
                      type="button"
                      onClick={() => void deletionAction(r.id, "approve")}
                      className="rounded bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Approve
                    </button>
                  ) : null}
                  {r.status === "approved" && !r.legalHold ? (
                    <button
                      type="button"
                      onClick={() => void deletionAction(r.id, "execute")}
                      className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Execute
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
