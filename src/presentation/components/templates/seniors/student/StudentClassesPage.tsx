"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  GraduationCap,
  MapPin,
  Play,
  Sparkles,
  User,
} from "lucide-react";
import type { SeniorsStudentTimetableData, SeniorsTimetablePeriod } from "@/domain/seniors/types";
import type { SiteContext } from "@/application/hooks/use-site-context";
import {
  isoWeekday,
  periodsForDay,
  timeToMinutes,
  weekdayLabel,
} from "@/domain/seniors/timetable-utils";

const DAYS = [1, 2, 3, 4, 5, 6]; // Mon–Sat
const SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Explicit demo tenant allowlist. Never expose mock data to unknown or real tenants. */
const DEMO_TENANT_ALLOWLIST = new Set(["riverside-demo", "demo", "demo-school"]);

interface Props {
  ctx: SiteContext;
  data: SeniorsStudentTimetableData;
}

export type PeriodState = "completed" | "in_progress" | "starting_soon" | "upcoming" | "break";

const DEMO_FALLBACK_PERIODS: SeniorsTimetablePeriod[] = [
  // Monday
  { id: "m1", dayOfWeek: 1, periodIndex: 1, startTime: "08:30", endTime: "09:20", subjectName: "Mathematics", teacherName: "Dr. Sarah Jenkins", room: "Room 204", isBreak: false },
  { id: "m2", dayOfWeek: 1, periodIndex: 2, startTime: "09:25", endTime: "10:15", subjectName: "Physics", teacherName: "Prof. Alan Turing", room: "Lab 2", isBreak: false },
  { id: "m3", dayOfWeek: 1, periodIndex: 3, startTime: "10:15", endTime: "10:35", subjectName: "Morning Break", teacherName: "", room: "", isBreak: true },
  { id: "m4", dayOfWeek: 1, periodIndex: 4, startTime: "10:35", endTime: "11:25", subjectName: "Chemistry", teacherName: "Mrs. Marie Curie", room: "Chem Lab", isBreak: false },
  { id: "m5", dayOfWeek: 1, periodIndex: 5, startTime: "11:30", endTime: "12:20", subjectName: "English Literature", teacherName: "Mr. William Shakespeare", room: "Room 102", isBreak: false },
  { id: "m6", dayOfWeek: 1, periodIndex: 6, startTime: "12:20", endTime: "13:05", subjectName: "Lunch Break", teacherName: "", room: "Cafeteria", isBreak: true },
  { id: "m7", dayOfWeek: 1, periodIndex: 7, startTime: "13:05", endTime: "13:55", subjectName: "Computer Science", teacherName: "Ms. Ada Lovelace", room: "CS Lab 1", isBreak: false },
  // Tuesday
  { id: "t1", dayOfWeek: 2, periodIndex: 1, startTime: "08:30", endTime: "09:20", subjectName: "Chemistry", teacherName: "Mrs. Marie Curie", room: "Chem Lab", isBreak: false },
  { id: "t2", dayOfWeek: 2, periodIndex: 2, startTime: "09:25", endTime: "10:15", subjectName: "Mathematics", teacherName: "Dr. Sarah Jenkins", room: "Room 204", isBreak: false },
  { id: "t3", dayOfWeek: 2, periodIndex: 3, startTime: "10:15", endTime: "10:35", subjectName: "Morning Break", teacherName: "", room: "", isBreak: true },
  { id: "t4", dayOfWeek: 2, periodIndex: 4, startTime: "10:35", endTime: "11:25", subjectName: "Biology", teacherName: "Dr. Gregor Mendel", room: "Bio Lab", isBreak: false },
  { id: "t5", dayOfWeek: 2, periodIndex: 5, startTime: "11:30", endTime: "12:20", subjectName: "History", teacherName: "Mr. Edward Gibbon", room: "Room 105", isBreak: false },
  // Wednesday
  { id: "w1", dayOfWeek: 3, periodIndex: 1, startTime: "08:30", endTime: "09:20", subjectName: "Physics", teacherName: "Prof. Alan Turing", room: "Lab 2", isBreak: false },
  { id: "w2", dayOfWeek: 3, periodIndex: 2, startTime: "09:25", endTime: "10:15", subjectName: "English Literature", teacherName: "Mr. William Shakespeare", room: "Room 102", isBreak: false },
  { id: "w3", dayOfWeek: 3, periodIndex: 3, startTime: "10:15", endTime: "10:35", subjectName: "Morning Break", teacherName: "", room: "", isBreak: true },
  { id: "w4", dayOfWeek: 3, periodIndex: 4, startTime: "10:35", endTime: "11:25", subjectName: "Mathematics", teacherName: "Dr. Sarah Jenkins", room: "Room 204", isBreak: false },
  { id: "w5", dayOfWeek: 3, periodIndex: 5, startTime: "11:30", endTime: "12:20", subjectName: "Physical Education", teacherName: "Coach Carter", room: "Sports Ground", isBreak: false },
  // Thursday
  { id: "th1", dayOfWeek: 4, periodIndex: 1, startTime: "08:30", endTime: "09:20", subjectName: "Computer Science", teacherName: "Ms. Ada Lovelace", room: "CS Lab 1", isBreak: false },
  { id: "th2", dayOfWeek: 4, periodIndex: 2, startTime: "09:25", endTime: "10:15", subjectName: "Mathematics", teacherName: "Dr. Sarah Jenkins", room: "Room 204", isBreak: false },
  { id: "th3", dayOfWeek: 4, periodIndex: 3, startTime: "10:15", endTime: "10:35", subjectName: "Morning Break", teacherName: "", room: "", isBreak: true },
  { id: "th4", dayOfWeek: 4, periodIndex: 4, startTime: "10:35", endTime: "11:25", subjectName: "Physics Lab", teacherName: "Prof. Alan Turing", room: "Lab 2", isBreak: false },
  { id: "th5", dayOfWeek: 4, periodIndex: 5, startTime: "11:30", endTime: "12:20", subjectName: "Chemistry", teacherName: "Mrs. Marie Curie", room: "Chem Lab", isBreak: false },
  // Friday
  { id: "f1", dayOfWeek: 5, periodIndex: 1, startTime: "08:30", endTime: "09:20", subjectName: "Biology", teacherName: "Dr. Gregor Mendel", room: "Bio Lab", isBreak: false },
  { id: "f2", dayOfWeek: 5, periodIndex: 2, startTime: "09:25", endTime: "10:15", subjectName: "English Literature", teacherName: "Mr. William Shakespeare", room: "Room 102", isBreak: false },
  { id: "f3", dayOfWeek: 5, periodIndex: 3, startTime: "10:15", endTime: "10:35", subjectName: "Morning Break", teacherName: "", room: "", isBreak: true },
  { id: "f4", dayOfWeek: 5, periodIndex: 4, startTime: "10:35", endTime: "11:25", subjectName: "Mathematics", teacherName: "Dr. Sarah Jenkins", room: "Room 204", isBreak: false },
  { id: "f5", dayOfWeek: 5, periodIndex: 5, startTime: "11:30", endTime: "12:20", subjectName: "Art & Design", teacherName: "Ms. Georgia O'Keeffe", room: "Art Studio", isBreak: false },
  // Saturday
  { id: "s1", dayOfWeek: 6, periodIndex: 1, startTime: "08:30", endTime: "09:20", subjectName: "Weekly Assessment", teacherName: "All Faculty", room: "Main Hall", isBreak: false },
  { id: "s2", dayOfWeek: 6, periodIndex: 2, startTime: "09:25", endTime: "10:15", subjectName: "Club Activities", teacherName: "Activity Mentors", room: "Auditorium", isBreak: false },
];

function getSubjectBadge(subjectName: string): { bg: string; text: string; border: string } {
  const norm = subjectName.toLowerCase();
  if (norm.includes("math")) return { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" };
  if (norm.includes("phys")) return { bg: "bg-sky-50", text: "text-sky-700", border: "border-sky-200" };
  if (norm.includes("chem")) return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" };
  if (norm.includes("bio")) return { bg: "bg-teal-50", text: "text-teal-700", border: "border-teal-200" };
  if (norm.includes("eng") || norm.includes("lit")) return { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" };
  if (norm.includes("comp") || norm.includes("cs")) return { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" };
  if (norm.includes("art")) return { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200" };
  if (norm.includes("hist") || norm.includes("geo")) return { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" };
  return { bg: "bg-slate-50", text: "text-slate-700", border: "border-slate-200" };
}

function calculatePeriodState(
  period: SeniorsTimetablePeriod,
  isToday: boolean,
  currentMinutes: number,
): PeriodState {
  if (period.isBreak) return "break";
  if (!isToday) return "upcoming";

  const start = timeToMinutes(period.startTime);
  const end = timeToMinutes(period.endTime);

  if (currentMinutes >= end) {
    return "completed";
  }
  if (currentMinutes >= start && currentMinutes < end) {
    return "in_progress";
  }
  if (start - currentMinutes <= 15 && start - currentMinutes > 0) {
    return "starting_soon";
  }
  return "upcoming";
}

function PeriodCard({
  period,
  state,
  ctx,
}: {
  period: SeniorsTimetablePeriod;
  state: PeriodState;
  ctx: SiteContext;
}) {
  if (period.isBreak) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3">
        <Coffee className="h-4 w-4 text-slate-400" />
        <span className="text-xs font-semibold text-slate-400">
          {period.startTime} – {period.endTime}
        </span>
        <span className="h-1 w-1 rounded-full bg-slate-300" />
        <span className="text-xs font-medium text-slate-500">
          {period.subjectName || "Break / Recess"}
        </span>
      </div>
    );
  }

  const badge = getSubjectBadge(period.subjectName);

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border p-4 sm:p-5 transition-all duration-200 ${
        state === "in_progress"
          ? "border-blue-400 bg-blue-50/70 shadow-md ring-2 ring-blue-500/20"
          : state === "starting_soon"
            ? "border-amber-300 bg-amber-50/50 shadow-sm"
            : state === "completed"
              ? "border-slate-200 bg-slate-50/60 opacity-75"
              : "border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-sm"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-bold ${badge.bg} ${badge.text} ${badge.border}`}
            >
              {period.subjectName}
            </span>

            {/* Timetable Period Statuses */}
            {state === "in_progress" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                In Progress
              </span>
            )}

            {/* LIVE action (displayed alongside In Progress status ONLY when real live session exists) */}
            {state === "in_progress" && Boolean(period.isLiveActive && period.liveUrl) && (
              <a
                href={period.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm transition-transform active:scale-95"
                title="Join Live Classroom"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                </span>
                LIVE
              </a>
            )}

            {/* Watch Recording action (ONLY when a real recording URL is available) */}
            {state === "completed" && Boolean(period.recordingUrl) && (
              <a
                href={period.recordingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 hover:bg-purple-700 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm transition"
                title="Watch Class Recording"
              >
                <Play className="h-2.5 w-2.5 fill-current text-white" />
                Watch Recording
              </a>
            )}
            {state === "starting_soon" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                <Clock className="h-2.5 w-2.5" />
                Starting Soon
              </span>
            )}
            {state === "completed" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                <CheckCircle2 className="h-2.5 w-2.5 text-slate-500" />
                Completed
              </span>
            )}
            {state === "upcoming" && (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                Upcoming
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {period.startTime} – {period.endTime}
            </span>
            {period.teacherName && (
              <span className="flex items-center gap-1">
                <User className="h-3.5 w-3.5 text-slate-400" />
                {period.teacherName}
              </span>
            )}
            {period.room && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {period.room}
              </span>
            )}
          </div>

          {period.note && (
            <p className="inline-block rounded-md bg-amber-50/90 px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200/60">
              Note: {period.note}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between sm:flex-col sm:items-end sm:justify-start gap-2 pt-1 border-t sm:border-t-0 border-slate-100">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
            Period {period.periodIndex}
          </span>
          <div className="flex items-center gap-2">
            {state === "in_progress" && Boolean(period.isLiveActive && period.liveUrl) && (
              <a
                href={period.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-xs font-bold text-white shadow-sm transition"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                Join Live
              </a>
            )}
            <Link
              href={ctx.sitePath(`student/learn?subject=${encodeURIComponent(period.subjectName)}`)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              Study Subject <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudentClassesPage({ ctx, data }: Props) {
  const backendPeriods = data?.schoolPeriods ?? data?.periods ?? [];
  const isDemo =
    DEMO_TENANT_ALLOWLIST.has(ctx.tenant) ||
    (typeof process !== "undefined" && process.env.NODE_ENV === "development" && !ctx.tenant);

  const periods =
    backendPeriods.length > 0
      ? backendPeriods
      : isDemo
        ? DEMO_FALLBACK_PERIODS
        : [];

  const className = data?.className || (isDemo ? "Grade 10 - Section A" : "");
  const now = new Date();
  const todayIso = isoWeekday(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [activeDay, setActiveDay] = useState(
    DAYS.includes(todayIso) ? todayIso : 1,
  );

  const isSelectedDayToday = activeDay === todayIso;

  // Periods for today
  const todayPeriods = useMemo(
    () => periodsForDay(periods, todayIso).sort((a, b) => a.periodIndex - b.periodIndex),
    [periods, todayIso],
  );

  const todayLessons = useMemo(
    () => todayPeriods.filter((p) => !p.isBreak),
    [todayPeriods],
  );

  // Periods for active selected day
  const dayPeriods = useMemo(
    () =>
      periodsForDay(periods, activeDay).sort(
        (a, b) => a.periodIndex - b.periodIndex,
      ),
    [periods, activeDay],
  );

  // Determine current, next, and day completion
  const { current, next, allCompletedToday } = useMemo(() => {
    if (todayLessons.length === 0) {
      return { current: null, next: null, allCompletedToday: false };
    }

    let cur: SeniorsTimetablePeriod | null = null;
    let nxt: SeniorsTimetablePeriod | null = null;
    let completedCount = 0;

    for (const p of todayLessons) {
      const start = timeToMinutes(p.startTime);
      const end = timeToMinutes(p.endTime);
      if (currentMinutes >= start && currentMinutes < end) {
        cur = p;
      } else if (currentMinutes < start && !nxt) {
        nxt = p;
      }
      if (currentMinutes >= end) {
        completedCount++;
      }
    }

    return {
      current: cur,
      next: nxt,
      allCompletedToday: completedCount === todayLessons.length && todayLessons.length > 0,
    };
  }, [todayLessons, currentMinutes]);

  // Compute actual date string for the week's days
  const weekDates = useMemo(() => {
    const today = new Date();
    const currDay = today.getDay(); // 0=Sun, 1=Mon...
    const distanceToMon = currDay === 0 ? -6 : 1 - currDay;
    const monday = new Date(today);
    monday.setDate(today.getDate() + distanceToMon);

    const dates: Record<number, string> = {};
    DAYS.forEach((d) => {
      const dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + (d - 1));
      dates[d] = dayDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    });
    return dates;
  }, []);

  if (periods.length === 0) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <BookOpen className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-800">No Timetable Published</h2>
          <p className="max-w-sm text-sm text-slate-500">
            Your school has not published the class timetable yet. Please check back later or contact your school administrator.
          </p>
        </div>
      </div>
    );
  }

  const activeFocus = current ?? next;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">My Classes</h1>
            {className && (
              <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-600">
                {className}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Review your daily class routine, periods, and room assignments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={ctx.sitePath("student/learn")}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Open Syllabus
          </Link>
        </div>
      </div>

      {/* ── Focus Hero: Ongoing Class / Next Class / School Day Completed ── */}
      {allCompletedToday ? (
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-emerald-50 via-teal-50 to-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                School Day Completed
              </div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                All scheduled classes for today are complete!
              </h2>
              <p className="text-xs text-slate-600">
                Great job today. Catch up on assigned homework or review topics in your syllabus.
              </p>
            </div>
            <Link
              href={ctx.sitePath("student/homework")}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
            >
              Check Homework <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : activeFocus ? (
        <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-[#0B1528] to-slate-900 p-6 text-white shadow-xl sm:p-7">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl"
          />
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur-md">
                  <Sparkles className="h-3 w-3 text-blue-400" />
                  <span className="uppercase tracking-wider text-slate-200">
                    {current ? "Current Period" : "Next Class Today"}
                  </span>
                </div>
                {current && Boolean(current.isLiveActive && current.liveUrl) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    LIVE
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                {activeFocus.subjectName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <Clock className="h-3.5 w-3.5 text-blue-400" />
                  {activeFocus.startTime} – {activeFocus.endTime}
                </span>
                {activeFocus.teacherName && (
                  <span className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    {activeFocus.teacherName}
                  </span>
                )}
                {activeFocus.room && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {activeFocus.room}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {current && Boolean(current.isLiveActive && current.liveUrl) && (
                <a
                  href={current.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-rose-700 hover:scale-[1.02]"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                  </span>
                  Join Live Classroom
                </a>
              )}
              {activeFocus && Boolean(activeFocus.recordingUrl) && (!current || !current.isLiveActive) && (
                <a
                  href={activeFocus.recordingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-purple-700 hover:scale-[1.02]"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-white" />
                  Watch Recording
                </a>
              )}
              <Link
                href={ctx.sitePath(`student/learn?subject=${encodeURIComponent(activeFocus.subjectName)}`)}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900 shadow-md transition hover:bg-slate-100 hover:scale-[1.02]"
              >
                Study Subject
                <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── Two-Column Responsive Layout ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Column: Day Selector & Periods Timeline */}
        <div className="space-y-4 lg:col-span-2">
          {/* Day Selector Tabs with Dates */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {DAYS.map((d) => {
              const count = periodsForDay(periods, d).filter((p) => !p.isBreak).length;
              const isSelected = activeDay === d;
              const isToday = d === todayIso;

              return (
                <button
                  key={d}
                  onClick={() => setActiveDay(d)}
                  className={`flex flex-col items-center rounded-2xl border p-2.5 transition text-center ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wider">
                    {SHORT[d]}
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      isSelected ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    {weekDates[d]}
                  </span>
                  <div className="mt-1 flex items-center gap-1">
                    <span
                      className={`text-[10px] font-semibold ${
                        isSelected ? "text-blue-300" : "text-slate-500"
                      }`}
                    >
                      {count} {count === 1 ? "class" : "classes"}
                    </span>
                    {isToday && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Day Header */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-400" />
              <h2 className="text-base font-bold text-slate-900">
                {weekdayLabel(activeDay)} Schedule
              </h2>
              {activeDay === todayIso && (
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                  Today
                </span>
              )}
            </div>
            <span className="text-xs font-medium text-slate-400">
              {dayPeriods.filter((p) => !p.isBreak).length} total periods
            </span>
          </div>

          {/* Periods Timeline List */}
          {dayPeriods.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-400 shadow-sm">
              No classes scheduled for {weekdayLabel(activeDay)}.
            </div>
          ) : (
            <div className="space-y-3">
              {dayPeriods.map((p) => {
                const state = calculatePeriodState(p, isSelectedDayToday, currentMinutes);
                return (
                  <PeriodCard
                    key={p.id}
                    period={p}
                    state={state}
                    ctx={ctx}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Sidebar Column: Weekly Quick Summary & Resources */}
        <div className="space-y-5">
          {/* Schedule Breakdown Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Today&apos;s Highlights</h3>
            <p className="mt-1 text-xs text-slate-500">
              Overview for {weekdayLabel(todayIso)}
            </p>

            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Total Periods</span>
                <span className="font-bold text-slate-800">
                  {todayLessons.length} Classes
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Breaks / Recess</span>
                <span className="font-bold text-slate-800">
                  {todayPeriods.filter((p) => p.isBreak).length} Scheduled
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Day Status</span>
                <span className="font-bold text-slate-800">
                  {allCompletedToday
                    ? "Completed"
                    : current
                      ? "In Progress"
                      : "Scheduled"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Class Section</span>
                <span className="font-bold text-slate-800">{className || "General"}</span>
              </div>
            </div>
          </div>

          {/* Fast Navigation Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Academic Quick Links</h3>
            <div className="space-y-2 pt-1 text-xs">
              <Link
                href={ctx.sitePath("student/homework")}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <span>Check Classwork & Homework</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link
                href={ctx.sitePath("student/ai-doubts")}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <span>Ask an AI Tutor Doubt</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link
                href={ctx.sitePath("student/progress")}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <span>View Academic Progress</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
