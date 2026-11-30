"use client";

import { useCallback, useEffect, useState } from "react";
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
    kind: "crisis_helpline" | "stressed";
    note: string;
    createdAt: string;
    followedUp: boolean;
  }[];
};

export function WellbeingTriagePage() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;

  const [data, setData] = useState<TriageData | null>(null);

  const loadData = useCallback(async () => {
    if (!tenant) return;
    const res = await fetch(
      `/api/tenants/${encodeURIComponent(tenant)}/seniors/wellbeing-triage`,
    );
    if (res.ok) {
      setData((await res.json()) as TriageData);
    }
  }, [tenant]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
    if (res.ok) await loadData();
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
              Counselor &amp; Wellbeing Triage
            </h2>
            <p className="text-xs text-[#71717A]">
              Privacy-safe 14-day student stress signals—private AI chat transcripts are never exposed.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Privacy Guarded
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
                No high-stress or crisis alerts logged in the past 14 days.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                      al.kind === "crisis_helpline"
                        ? "border-rose-200 bg-rose-50/70"
                        : "border-[#E4E4E7] bg-[#FAFAFA]"
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="flex items-center gap-1.5 font-bold text-[#18181B]">
                        <AlertTriangle
                          className={`h-3.5 w-3.5 ${
                            al.kind === "crisis_helpline" ? "text-rose-600" : "text-amber-600"
                          }`}
                        />
                        {al.studentName}
                        {al.className ? (
                          <span className="font-normal text-[#71717A]">· {al.className}</span>
                        ) : null}
                      </p>
                      <p className="text-[#52525B]">
                        {al.note || "Reported feeling stressed in daily check-in."}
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
      ) : (
        <div className="h-40 animate-pulse rounded-2xl bg-[#F4F4F5]" />
      )}
    </div>
  );
}
