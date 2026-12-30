"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, CircleAlert, RefreshCw } from "lucide-react";
import type { SchoolSetupChecklist } from "@/domain/seniors/school-setup-checklist";

export function SchoolAdminSetupChecklistPage() {
  const params = useParams();
  const tenant = typeof params.tenant === "string" ? params.tenant : "";

  const [checklist, setChecklist] = useState<SchoolSetupChecklist | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!tenant) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/setup-checklist`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load setup checklist");
      setChecklist(json as SchoolSetupChecklist);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load setup checklist");
    } finally {
      setLoading(false);
    }
  }, [tenant]);

  useEffect(() => {
    void load();
  }, [load]);

  const tenantHref = (path: string) => `/${encodeURIComponent(tenant)}/${path}`;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">
            Guided School Setup
          </h1>
          <p className="mt-0.5 text-xs text-neutral-500">
            ಮಾರ್ಗದರ್ಶಿತ ಶಾಲಾ ಸಂರಚನೆ · Resume anytime where you left off
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            Progress is calculated live from your school&apos;s saved data. Reloading or signing
            out never loses your place.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh status
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {checklist ? (
        <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-neutral-900">
                {checklist.completedCount} of {checklist.totalCount} steps complete
              </p>
              <p className="text-xs text-neutral-500">
                {checklist.readyForParents
                  ? "School is ready for teachers, students, and linked parents."
                  : "Complete remaining steps before inviting real families."}
              </p>
            </div>
            <span className="text-2xl font-bold text-neutral-900">
              {checklist.percentComplete}%
            </span>
          </div>

          <div
            className="h-3 w-full overflow-hidden rounded-full bg-neutral-100"
            role="progressbar"
            aria-valuenow={checklist.percentComplete}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="School setup progress"
          >
            <div
              className={`h-full rounded-full transition-all ${
                checklist.percentComplete === 100 ? "bg-emerald-600" : "bg-neutral-900"
              }`}
              style={{ width: `${checklist.percentComplete}%` }}
            />
          </div>

          {checklist.nextStep ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="text-xs text-amber-900">
                <p className="font-semibold">
                  Resume Step {checklist.nextStep.order}: {checklist.nextStep.title}
                </p>
                {checklist.nextStep.warning ? <p className="mt-0.5">{checklist.nextStep.warning}</p> : null}
              </div>
              <Link
                href={tenantHref(checklist.nextStep.href)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
              All 10 onboarding steps are complete.
            </div>
          )}
        </section>
      ) : null}

      {loading && !checklist ? (
        <p className="text-sm text-neutral-500">Checking live setup status…</p>
      ) : null}

      {checklist ? (
        <ol className="space-y-3">
          {checklist.steps.map((step) => {
            const isNext = checklist.nextStep?.key === step.key;
            return (
              <li
                key={step.key}
                className={`rounded-xl border bg-white p-4 shadow-sm ${
                  isNext ? "border-neutral-900 ring-1 ring-neutral-900/10" : "border-neutral-200"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    {step.complete ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-neutral-400">#{step.order}</span>
                        <h2 className="text-sm font-semibold text-neutral-900">{step.title}</h2>
                        <span className="text-xs text-neutral-500">({step.labelKn})</span>
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                          {step.countLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-600">{step.description}</p>
                      {step.warning ? (
                        <p className="mt-1 text-xs font-medium text-amber-800">{step.warning}</p>
                      ) : null}
                    </div>
                  </div>
                  <Link
                    href={tenantHref(step.href)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                      step.complete
                        ? "border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                        : "bg-neutral-900 text-white hover:bg-neutral-800"
                    }`}
                  >
                    {step.complete ? "Open" : "Finish step"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}

      <section className="flex flex-wrap gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs">
        <a
          href={`/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/consent?format=csv`}
          className="inline-flex min-h-[38px] items-center rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-medium text-neutral-800 hover:bg-neutral-100"
        >
          Export consent CSV
        </a>
        <Link
          href={tenantHref("school-admin/exam-results")}
          className="inline-flex min-h-[38px] items-center rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-medium text-neutral-800 hover:bg-neutral-100"
        >
          Review exam results
        </Link>
        <Link
          href={tenantHref("school-admin/health")}
          className="inline-flex min-h-[38px] items-center rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-medium text-neutral-800 hover:bg-neutral-100"
        >
          Academic health & reports
        </Link>
      </section>
    </div>
  );
}
