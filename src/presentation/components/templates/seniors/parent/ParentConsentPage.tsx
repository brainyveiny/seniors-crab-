"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ConsentFeatureNotice } from "@/domain/seniors/guardian-consent";

type ConsentHistoryItem = {
  id: string;
  feature: string;
  status: string;
  noticeVersion: string;
  method: string;
  grantedAt: string;
  withdrawnAt: string | null;
  evidenceRef: string;
};

type ActiveInfo = {
  status: string;
  grantedAt: string;
  noticeVersion: string;
  method: string;
};

type ConsentResponse = {
  noticeVersion: string;
  children: Array<{ id: string; fullName: string }>;
  selectedChild?: { id: string; fullName: string };
  features: ConsentFeatureNotice[];
  activeByFeature: Record<string, ActiveInfo | null>;
  history: ConsentHistoryItem[];
};

export function ParentConsentPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [data, setData] = useState<ConsentResponse | null>(null);
  const [childId, setChildId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyFeature, setBusyFeature] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(
    async (requestedChildId?: string) => {
      if (!tenant) return;
      setLoading(true);
      setError("");
      try {
        const q = requestedChildId ? `?childId=${encodeURIComponent(requestedChildId)}` : "";
        const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/parent/consent${q}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load consent centre");
        setData(json as ConsentResponse);
        setChildId(json.selectedChild?.id ?? "");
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

  async function toggle(feature: string, action: "grant" | "withdraw") {
    if (!childId || !data) return;
    setBusyFeature(feature);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/parent/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          childId,
          feature,
          action,
          noticeVersion: data.noticeVersion,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setNotice(
        action === "grant"
          ? "Consent recorded."
          : "Consent withdrawn immediately at the server.",
      );
      await load(childId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyFeature(null);
    }
  }

  async function requestDeletion() {
    if (!childId) return;
    const reason = window.prompt("Optional reason for deleting your child's non-essential records:");
    if (reason === null) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/privacy/deletion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request",
          requestedRole: "parent",
          childId,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit deletion request");
      setNotice("Deletion request submitted for school review.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">
            Guardian Consent Centre
          </h1>
          <p className="mt-0.5 text-xs text-neutral-500">
            ಪೋಷಕರ ಸಮ್ಮತಿ ಕೇಂದ್ರ · Notice {data?.noticeVersion ?? "2026-12-30-v1"}
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            Manage what data Seniors may use for your child. No tracking or targeted ads.
            Withdrawal takes effect immediately.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link href="/seniors/privacy" className="rounded-lg border border-neutral-200 bg-white px-3 py-2 font-medium text-neutral-700 hover:bg-neutral-50">
            Parent Privacy Notice
          </Link>
          <Link href="/seniors/privacy/students" className="rounded-lg border border-neutral-200 bg-white px-3 py-2 font-medium text-neutral-700 hover:bg-neutral-50">
            Student Notice
          </Link>
        </div>
      </div>

      {data && data.children.length > 1 ? (
        <label className="block max-w-xs text-sm">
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

      {loading ? <p className="text-sm text-neutral-500">Loading consents…</p> : null}

      {data?.features.map((f) => {
        const active = data.activeByFeature[f.feature];
        return (
          <section key={f.feature} className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold text-neutral-900">{f.title}</h2>
                <p className="text-xs text-neutral-500">{f.labelKn}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  active
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                    : "bg-neutral-100 text-neutral-600 ring-1 ring-neutral-200"
                }`}
              >
                {active ? "Granted" : "Not granted"}
              </span>
            </div>

            <dl className="grid gap-2 text-xs text-neutral-600 sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-neutral-800">What data</dt>
                <dd>{f.whatData}</dd>
              </div>
              <div>
                <dt className="font-semibold text-neutral-800">Why</dt>
                <dd>{f.whyNeeded}</dd>
              </div>
              <div>
                <dt className="font-semibold text-neutral-800">Retention</dt>
                <dd>{f.retention}</dd>
              </div>
              <div>
                <dt className="font-semibold text-neutral-800">If withdrawn</dt>
                <dd>{f.withdrawalEffect}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2 pt-1">
              {active ? (
                <button
                  type="button"
                  disabled={busyFeature !== null || !childId}
                  onClick={() => void toggle(f.feature, "withdraw")}
                  className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  {busyFeature === f.feature ? "Updating…" : "Withdraw consent"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyFeature !== null || !childId}
                  onClick={() => void toggle(f.feature, "grant")}
                  className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {busyFeature === f.feature ? "Saving…" : "Grant consent"}
                </button>
              )}
              {f.optionalFeatureOffByDefault ? (
                <span className="self-center text-[11px] text-neutral-500">
                  Platform switch is currently OFF.
                </span>
              ) : null}
            </div>
          </section>
        );
      })}

      {childId ? (
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <a
            href={`/api/tenants/${encodeURIComponent(tenant)}/seniors/privacy/export?childId=${encodeURIComponent(childId)}`}
            className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
          >
            Download child&apos;s data (JSON)
          </a>
          <button
            type="button"
            onClick={() => void requestDeletion()}
            className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Request data deletion
          </button>
        </section>
      ) : null}

      {data && data.history.length > 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-neutral-900">Consent history</h2>
          <ul className="mt-2 divide-y divide-neutral-100 text-xs text-neutral-600">
            {data.history.map((h) => (
              <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong className="text-neutral-900">{h.feature}</strong> · {h.status} · {h.method}
                  {h.evidenceRef ? ` · ref ${h.evidenceRef}` : ""}
                </span>
                <span>
                  {new Date(h.grantedAt).toLocaleDateString("en-IN")} (v{h.noticeVersion})
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
