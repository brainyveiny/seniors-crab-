"use client";

import Link from "next/link";
import cardStyles from "../shared/outlined-card.module.css";
import { useEffect, useState } from "react";
import { ArrowRight, BatteryLow, CheckCircle2, Flame, HeartHandshake, Smile, Sparkles } from "lucide-react";

type MoodId = "calm" | "focused" | "tired" | "stressed";

const MOODS: {
  id: MoodId;
  label: string;
  tip: string;
  pillClass: string;
  Icon: typeof Smile;
}[] = [
  {
    id: "calm",
    label: "Calm & Ready",
    tip: "Great headspace—tackle your highest-priority topic first.",
    pillClass: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
    Icon: Smile,
  },
  {
    id: "focused",
    label: "Focused",
    tip: "Ride the momentum with a 20-minute practice sprint.",
    pillClass: "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100",
    Icon: Sparkles,
  },
  {
    id: "tired",
    label: "Tired",
    tip: "Try a 5-minute break, hydrate, and stick to light revision notes.",
    pillClass: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
    Icon: BatteryLow,
  },
  {
    id: "stressed",
    label: "Stressed",
    tip: "Take 3 slow breaths. Focus on just one small subtopic—you can also message your teacher.",
    pillClass: "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100",
    Icon: Flame,
  },
];

export function WellbeingPulseWidget({ tenant }: { tenant: string }) {
  const [selected, setSelected] = useState<MoodId | null>(null);
  const [savedMood, setSavedMood] = useState<MoodId | null>(null);
  const [shareWithSchool, setShareWithSchool] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/student/wellbeing`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { todayEntry?: { mood?: string } | null } | null) => {
        if (cancelled || !data?.todayEntry?.mood) return;
        const m = data.todayEntry.mood as MoodId;
        if (MOODS.some((x) => x.id === m)) {
          setSavedMood(m);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tenant]);

  const submitMood = async (mood: MoodId) => {
    setSelected(mood);
    setSaving(true);
    setSaveError(false);
    try {
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/wellbeing`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mood, shareWithSchool }),
        },
      );
      if (res.ok) {
        setSavedMood(mood);
        setShareWithSchool(false);
      } else setSaveError(true);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const activeInfo = MOODS.find((m) => m.id === (savedMood ?? selected));

  return (
    <div className={`rounded-2xl border p-4 shadow-xs ${cardStyles.surface} ${cardStyles.rose}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <HeartHandshake className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#18181B]">10-Second Study Check-In</p>
            <p className="text-[11px] text-[#71717A]">
              How are you feeling about your study load today?
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {savedMood ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              Checked in today
            </span>
          ) : null}
          <Link
            href={`/${encodeURIComponent(tenant)}/student/wellbeing`}
            className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#18181B] hover:bg-[#F4F4F5]"
          >
            Find support
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <label className="mt-3 flex items-start gap-2 text-xs text-[#52525B]">
        <input type="checkbox" checked={shareWithSchool} disabled={saving}
          onChange={(event) => setShareWithSchool(event.target.checked)} />
        Share my next mood check-in and name with my school admins and assigned teachers.
      </label>
      <p className="mt-1 text-[11px] text-[#52525B]">Optional. Check-ins are not monitored for urgent help.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {MOODS.map(({ id, label, pillClass, Icon }) => {
          const isActive = (savedMood ?? selected) === id;
          return (
            <button
              key={id}
              type="button"
              disabled={saving}
              onClick={() => void submitMood(id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${pillClass} ${
                isActive ? "ring-2 ring-[#18181B] ring-offset-1" : ""
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {saveError && <p role="status" className="mt-2 text-xs text-rose-700">Check-in wasn’t saved. You can try again.</p>}

      {activeInfo ? (
        <p className="mt-2.5 rounded-xl bg-[#FAFAFA] px-3 py-2 text-xs text-[#52525B]">
          {activeInfo.tip}
        </p>
      ) : null}
    </div>
  );
}
