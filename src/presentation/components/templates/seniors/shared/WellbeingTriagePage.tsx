"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, HeartHandshake, ShieldCheck } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";

type TriageData = {
  counts: { calm: number; focused: number; tired: number; stressed: number };
  totalCheckins: number;
  alerts: {
    id: string;
    studentName: string;
    className: string;
    kind: "stressed";
    createdAt: string;
    followedUp: boolean;
  }[];
};

export function WellbeingTriagePage() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;

  const [result, setResult] = useState<{ tenant: string; data?: TriageData; error?: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const data = result?.tenant === tenant ? result.data : undefined;
  const failed = result?.tenant === tenant && result.error;

  useEffect(() => {
    if (!tenant) return;
    const controller = new AbortController();
    fetch("/api/tenants/" + encodeURIComponent(tenant) + "/seniors/wellbeing-triage", {
      signal: controller.signal, cache: "no-store",
    }).then(async (response) => {
      if (!response.ok) throw new Error("Check-in request failed");
      const payload = await response.json() as TriageData;
      if (!controller.signal.aborted) setResult({ tenant, data: payload });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ tenant, error: true });
    });
    return () => controller.abort();
  }, [tenant, refresh]);

  const markFollowup = async (eventId: string) => {
    if (!tenant) return;
    const res = await fetch(
      `/api/tenants/${encodeURIComponent(tenant)}/seniors/wellbeing-triage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }),
      },
    );
    if (res.ok) setRefresh((current) => current + 1);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <HeartHandshake className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#18181B]">
              Shared Student Check-Ins
            </h2>
            <p className="text-xs text-[#71717A]">
              Check-ins students chose to share in the past 14 days. This is not an emergency alert system.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Opt-in sharing
        </span>
      </div>

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                { label: "Calm & Ready", value: data.counts.calm, cls: "bg-emerald-50 text-emerald-800" },
                { label: "Focused", value: data.counts.focused, cls: "bg-blue-50 text-blue-800" },
                { label: "Tired", value: data.counts.tired, cls: "bg-amber-50 text-amber-800" },
                { label: "Stressed", value: data.counts.stressed, cls: "bg-rose-50 text-rose-800" },
              ] as const
            ).map((card) => (
              <div key={card.label} className={`rounded-2xl p-4 ${card.cls}`}>
                <p className="text-xs font-semibold">{card.label}</p>
                <p className="mt-1 text-2xl font-bold">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#18181B]">
              Student Check-In Alerts ({data.alerts.length})
            </h3>

            {data.alerts.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                No shared high-stress check-ins in the past 14 days.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="flex items-center gap-1.5 font-bold text-[#18181B]">
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-amber-600"
                        />
                        {al.studentName}
                        {al.className ? (
                          <span className="font-normal text-[#71717A]">· {al.className}</span>
                        ) : null}
                      </p>
                      <p className="text-[#52525B]">
                        Chose to share a stressed check-in.
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        {new Date(al.createdAt).toLocaleString()}
                      </p>
                    </div>

                    {al.followedUp ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Follow-up Logged
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void markFollowup(al.id)}
                        className="rounded-xl bg-[#18181B] px-3 py-1.5 font-semibold text-white hover:bg-[#27272A]"
                      >
                        Mark Follow-up
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : failed ? (
        <p role="status" className="rounded-2xl border border-slate-200 p-4 text-sm">Shared check-ins are unavailable. Try refreshing the page.</p>
      ) : (
        <div className="h-40 animate-pulse rounded-2xl bg-[#F4F4F5]" />
      )}
    </div>
  );
}
