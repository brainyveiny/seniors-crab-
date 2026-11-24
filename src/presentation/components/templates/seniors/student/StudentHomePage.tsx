"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Crosshair,
  GraduationCap,
  Megaphone,
  Play,
  RotateCcw,
  Sparkles,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import type {
  SeniorsHomeworkItem,
  SeniorsStudentDashboardData,
  SeniorsTimetablePeriod,
} from "@/domain/seniors/types";
import type { SiteContext } from "@/application/hooks/use-site-context";
import {
  SeniorsCard,
  SeniorsLinkButton,
  SeniorsProgressRing,
} from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { SENIORS_GREEN } from "@/presentation/components/templates/seniors/shared/seniors-nav";
import { StudentHeaderActions } from "@/presentation/components/templates/seniors/student/StudentHeaderActions";
import { formatDate } from "@/shared/lib/format-date";
import { cn } from "@/shared/lib/utils";
import {
  isoWeekday,
  periodsForDay,
  timeToMinutes,
  weekdayLabel,
} from "@/domain/seniors/timetable-utils";
import {
  dismissSeniorsNotification,
  getDismissedNotificationIds,
  SENIORS_NOTIFICATIONS_CHANGED_EVENT,
} from "@/presentation/components/templates/seniors/shared/seniors-notifications-cache";

function greetingForHour(h: number) {
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function daysUntilDue(dueAt: Date) {
  const due = new Date(dueAt);
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function homeworkStatusLabel(hw: SeniorsHomeworkItem) {
  const days = daysUntilDue(hw.dueAt);
  if (hw.status === "overdue" || days < 0) {
    return { text: "Overdue", tone: "danger" as const };
  }
  if (days === 0) {
    return { text: "Due today", tone: "danger" as const };
  }
  if (days === 1) {
    return { text: "Due tomorrow", tone: "warn" as const };
  }
  return { text: `Due in ${days} days`, tone: "muted" as const };
}

function returnedNotifId(homeworkId: string) {
  return `hw-returned-${homeworkId}`;
}

function schoolAnnouncementsNotifId(ids: string[]) {
  return `home-school-announcements:${[...ids].sort().join(",")}`;
}

function teacherAnnouncementsNotifId(ids: string[]) {
  return `home-teacher-announcements:${[...ids].sort().join(",")}`;
}

function DismissButton({
  label,
  onClick,
  className,
}: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cn(
        "absolute right-2.5 top-2.5 rounded-lg p-1.5 text-[var(--sp-muted,#9CA3AF)] transition hover:bg-[var(--sp-surface-3,#F3F4F6)] hover:text-[var(--sp-text-strong,#374151)]",
        className,
      )}
      aria-label={label}
      title="Dismiss"
      onClick={onClick}
    >
      <X className="h-4 w-4" strokeWidth={2.25} />
    </button>
  );
}

function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sp-accent,#2563EB)] transition hover:gap-2"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
    </Link>
  );
}

function StatusPill({
  text,
  tone,
}: {
  text: string;
  tone: "danger" | "warn" | "muted" | "success";
}) {
  const styles =
    tone === "danger"
      ? "bg-[#FEF2F2] text-[#B91C1C]"
      : tone === "warn"
        ? "bg-[#FFF7ED] text-[#C2410C]"
        : tone === "success"
          ? "bg-[#F0FDF4] text-[#15803D]"
          : "bg-[var(--sp-surface-3,#F3F4F6)] text-[var(--sp-muted,#6B7280)]";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-wide",
        styles,
      )}
    >
      {text}
    </span>
  );
}

export function StudentHomePage({
  ctx,
  data,
}: {
  ctx: SiteContext;
  data: SeniorsStudentDashboardData;
}) {
  const cl = data.continueLearning;
  const isUrgent = cl.type === "overdue-homework" || cl.type === "exam-revision";
  const firstName = data.studentName.split(" ")[0];
  const returned = data.homeworkReturned ?? [];
  const [dismissedTick, setDismissedTick] = useState(0);
  const [greeting, setGreeting] = useState("Hello");

  useEffect(() => {
    setGreeting(greetingForHour(new Date().getHours()));
  }, []);

  useEffect(() => {
    const onChanged = () => setDismissedTick((n) => n + 1);
    window.addEventListener(SENIORS_NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(SENIORS_NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }, []);

  const latestReturned = useMemo(() => {
    void dismissedTick;
    const dismissed = getDismissedNotificationIds(ctx.tenant, "student");
    return returned.find((hw) => !dismissed.has(returnedNotifId(hw.id))) ?? null;
  }, [ctx.tenant, returned, dismissedTick]);

  const visibleReturned = useMemo(() => {
    void dismissedTick;
    const dismissed = getDismissedNotificationIds(ctx.tenant, "student");
    return returned.filter((hw) => !dismissed.has(returnedNotifId(hw.id)));
  }, [ctx.tenant, returned, dismissedTick]);

  const schoolAnnouncementIds = useMemo(
    () => data.announcements.map((a) => a.id),
    [data.announcements],
  );
  const teacherAnnouncementIds = useMemo(
    () => data.teacherUpdates.map((a) => a.id),
    [data.teacherUpdates],
  );

  const showSchoolAnnouncements = useMemo(() => {
    void dismissedTick;
    if (schoolAnnouncementIds.length === 0) return false;
    const dismissed = getDismissedNotificationIds(ctx.tenant, "student");
    return !dismissed.has(schoolAnnouncementsNotifId(schoolAnnouncementIds));
  }, [ctx.tenant, schoolAnnouncementIds, dismissedTick]);

  const showTeacherAnnouncements = useMemo(() => {
    void dismissedTick;
    if (teacherAnnouncementIds.length === 0) return false;
    const dismissed = getDismissedNotificationIds(ctx.tenant, "student");
    return !dismissed.has(teacherAnnouncementsNotifId(teacherAnnouncementIds));
  }, [ctx.tenant, teacherAnnouncementIds, dismissedTick]);

  function dismissReturned(homeworkId: string) {
    dismissSeniorsNotification(ctx.tenant, "student", returnedNotifId(homeworkId));
  }

  const dueCount = data.homeworkDue.length;
  const returnedCount = returned.length;

  // ── TIMETABLE COMPUTATION ──
  const timetable = data.timetable ?? {
    className: data.className,
    schoolPeriods: [],
    personalPeriods: [],
    periods: [],
    subjectOptions: [],
    todayDayOfWeek: 1,
  };
  const schoolPeriods = timetable.schoolPeriods ?? timetable.periods ?? [];
  const hasTimetable = schoolPeriods.length > 0;

  const { currentLesson, nextLesson, todayLessons, remainingLessonsCount } = useMemo(() => {
    const todayNum = isoWeekday();
    const todayAll = periodsForDay(schoolPeriods, todayNum);
    const lessons = todayAll.filter((p) => !p.isBreak);

    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    let cur: SeniorsTimetablePeriod | null = null;
    let nxt: SeniorsTimetablePeriod | null = null;
    let remaining = 0;

    for (const p of lessons) {
      const start = timeToMinutes(p.startTime);
      const end = timeToMinutes(p.endTime);
      if (currentMins >= start && currentMins < end) {
        cur = p;
      } else if (currentMins < start && !nxt) {
        nxt = p;
      }
      if (end > currentMins) {
        remaining++;
      }
    }

    return {
      currentLesson: cur,
      nextLesson: nxt,
      todayLessons: lessons,
      remainingLessonsCount: remaining,
    };
  }, [schoolPeriods]);

  return (
    <div className="relative space-y-7 pb-12">
      {/* ══════════════════════════════════════════════════════════════
          A. STUDENT HEADER
         ══════════════════════════════════════════════════════════════ */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--sp-muted,#6B7280)]">
            Student Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--sp-muted,#6B7280)]">
            <span className="font-semibold text-[#1E293B]">{data.className}</span>
            <span className="mx-2 text-slate-300">·</span>
            {data.schoolName}
          </p>
        </div>
        <StudentHeaderActions
          ctx={ctx}
          displayName={data.studentName}
          subtitle={`${data.className} • ${data.schoolName}`}
        />
      </header>

      {/* ══════════════════════════════════════════════════════════════
          B. TODAY'S SCHEDULE & ACADEMIC PROGRESS (Balanced 2-Column Grid)
         ══════════════════════════════════════════════════════════════ */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* Left: Today's Schedule */}
        <div className="relative flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition hover:border-[#CBD5E1]">
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[var(--sp-accent,#2563EB)]">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">Today's Schedule</h3>
                  <p className="text-[11px] text-slate-500">{weekdayLabel(isoWeekday())}</p>
                </div>
              </div>

              {hasTimetable && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                    currentLesson
                      ? "bg-emerald-100 text-emerald-800 animate-pulse"
                      : nextLesson
                        ? "bg-blue-100 text-blue-800"
                        : "bg-slate-100 text-slate-600",
                  )}
                >
                  {currentLesson ? "● Live Class" : nextLesson ? "Up Next" : "Done For Today"}
                </span>
              )}
            </div>

            {/* Schedule Body */}
            <div className="mt-3.5">
              {!hasTimetable ? (
                <div className="py-2.5">
                  <p className="text-sm font-semibold text-[#0F172A]">Timetable Not Available</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Your school administration has not published the class schedule yet.
                  </p>
                </div>
              ) : currentLesson || nextLesson ? (
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-[#0F172A]">
                        {(currentLesson ?? nextLesson)!.subjectName}
                      </p>
                      <p className="flex items-center gap-2 text-xs text-slate-500">
                        <span>
                          {(currentLesson ?? nextLesson)!.startTime} – {(currentLesson ?? nextLesson)!.endTime}
                        </span>
                        {(currentLesson ?? nextLesson)!.room && (
                          <>
                            <span>·</span>
                            <span>Room {(currentLesson ?? nextLesson)!.room}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-semibold text-slate-700">
                        {remainingLessonsCount} {remainingLessonsCount === 1 ? "period" : "periods"} remaining
                      </span>
                    </div>
                  </div>

                  {(currentLesson ?? nextLesson)!.teacherName && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-600 pt-1">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span>Teacher: {(currentLesson ?? nextLesson)!.teacherName}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="py-2.5">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {todayLessons.length > 0 ? "All Classes Completed" : "No Classes Scheduled Today"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {todayLessons.length > 0
                      ? "You have completed all scheduled periods for today."
                      : "No class timetable is scheduled for today."}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              {todayLessons.length > 0 ? `${todayLessons.length} total periods today` : "Weekly timetable"}
            </span>
            <Link
              href={ctx.sitePath("student/timetable")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sp-accent,#2563EB)] hover:gap-1.5 transition-all"
            >
              View Full Timetable
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Right: Academic Progress Snapshot */}
        <div className="relative flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition hover:border-[#CBD5E1]">
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">Academic Progress</h3>
                  <p className="text-[11px] text-slate-500">Syllabus & Test Health</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                {data.progressSummary.percent}% Completed
              </span>
            </div>

            <div className="mt-4 flex items-center gap-5">
              <SeniorsProgressRing
                percent={data.progressSummary.percent}
                size={76}
                stroke={6.5}
                color={SENIORS_GREEN}
              />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-baseline justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-xs font-medium text-slate-500">Topics Completed</span>
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {data.progressSummary.topicsCompleted}
                    <span className="text-xs font-normal text-slate-400"> / {data.progressSummary.topicsTotal}</span>
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-500">Assessment Average</span>
                  <span className="text-sm font-bold tabular-nums text-emerald-600">
                    {data.progressSummary.testAverage}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">Across enrolled subjects</span>
            <Link
              href={ctx.sitePath("student/progress")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sp-accent,#2563EB)] hover:gap-1.5 transition-all"
            >
              View Full Progress
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          C. CONTINUE LEARNING HERO BANNER (Visually Prominent, No Dismiss)
         ══════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-[#0B1528] to-slate-900 p-6 text-white shadow-xl sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl"
        />

        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            <span className="uppercase tracking-wider text-slate-200">Continue Learning</span>
            {isUrgent ? (
              <span className="rounded-full bg-red-500/80 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                Priority
              </span>
            ) : null}
          </div>

          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {cl.title}
          </h2>

          <p className="text-base text-slate-300 leading-relaxed">{cl.subtitle}</p>

          <p className="text-xs font-medium text-blue-400">{cl.meta}</p>

          <div className="pt-3 flex flex-wrap items-center gap-3">
            <Link
              href={ctx.sitePath(cl.href.replace(`/${ctx.tenant}/`, "").replace(/^\//, ""))}
              className="inline-flex items-center gap-2.5 rounded-xl bg-white px-6 py-3 text-sm font-bold text-slate-900 shadow-md transition hover:bg-slate-100 hover:scale-[1.02] active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current text-blue-600" />
              {cl.ctaLabel}
            </Link>
            <Link
              href={ctx.sitePath("student/learn")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/10"
            >
              Browse Syllabus
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          D. HOMEWORK AND ASSIGNMENTS
         ══════════════════════════════════════════════════════════════ */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--sp-accent,#2563EB)]" />
            <h2 className="text-base font-bold text-[#0F172A]">Pending Homework & Assignments</h2>
          </div>
          <Link
            href={ctx.sitePath("student/homework")}
            className="text-xs font-semibold text-[var(--sp-accent,#2563EB)] hover:underline"
          >
            See all ({dueCount}) →
          </Link>
        </div>

        {dueCount > 0 ? (
          <div className="flex gap-4 overflow-x-auto pb-2 pt-1 scrollbar-thin">
            {data.homeworkDue.map((hw) => {
              const st = homeworkStatusLabel(hw);
              return (
                <Link
                  key={hw.id}
                  href={ctx.sitePath(`student/homework/${hw.id}`)}
                  className="group relative flex w-[280px] shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition hover:scale-[1.02] hover:border-[var(--sp-accent,#2563EB)] hover:shadow-md"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        {hw.subjectName}
                      </span>
                      <StatusPill text={st.text} tone={st.tone} />
                    </div>
                    <h3 className="line-clamp-2 text-sm font-bold text-[#0F172A] group-hover:text-[var(--sp-accent,#2563EB)]">
                      {hw.title}
                    </h3>
                    <p className="line-clamp-1 text-xs text-slate-500">
                      {hw.chapterName || "Class Assignment"}
                    </p>
                  </div>

                  <div className="mt-4 pt-2">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          st.tone === "danger" ? "bg-red-500" : "bg-blue-600",
                        )}
                        style={{ width: st.tone === "danger" ? "85%" : "35%" }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{hw.questionCount} Questions</span>
                      <span className="font-semibold text-[var(--sp-accent,#2563EB)] group-hover:translate-x-0.5 transition">
                        Submit →
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-6 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
            <p className="mt-2 text-sm font-semibold text-[#0F172A]">All Caught Up!</p>
            <p className="text-xs text-slate-500">You have no pending homework awaiting submission.</p>
          </div>
        )}
      </section>

      {/* ══════════════════════════════════════════════════════════════
          E. UPCOMING EXAMINATIONS
         ══════════════════════════════════════════════════════════════ */}
      {data.upcomingExams.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-600" />
              <h2 className="text-base font-bold text-[#0F172A]">Upcoming Examinations</h2>
            </div>
            <Link
              href={ctx.sitePath("student/exam-prep")}
              className="text-xs font-semibold text-[var(--sp-accent,#2563EB)] hover:underline"
            >
              Open Exam Prep →
            </Link>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2 pt-1 scrollbar-thin">
            {data.upcomingExams.map((ex) => (
              <Link
                key={ex.id}
                href={ctx.sitePath("student/exam-prep")}
                className="group relative flex w-[280px] shrink-0 flex-col justify-between rounded-xl border border-amber-200/60 bg-gradient-to-br from-amber-50/40 to-white p-4 shadow-xs transition hover:scale-[1.02] hover:border-amber-400 hover:shadow-md"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      {ex.subjectName}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        ex.daysLeft <= 3 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800",
                      )}
                    >
                      {ex.daysLeft} days left
                    </span>
                  </div>
                  <h3 className="line-clamp-2 text-sm font-bold text-[#0F172A] group-hover:text-amber-700">
                    {ex.title}
                  </h3>
                  <p className="text-xs text-slate-500">{formatDate(ex.examAt)}</p>
                </div>

                <div className="mt-4 pt-2 border-t border-amber-100 flex items-center justify-between text-[11px] font-semibold text-amber-800">
                  <span>Start Revision</span>
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════
          F. CLASSWORK STATUS & FEEDBACK
         ══════════════════════════════════════════════════════════════ */}
      <section className="space-y-4">
        {/* Latest Graded Work Alert */}
        {latestReturned && (
          <div className="relative flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-4 pr-11 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <DismissButton
              label="Dismiss notification"
              onClick={() => dismissReturned(latestReturned.id)}
              className="text-emerald-800 hover:bg-white/80"
            />
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600 shadow-xs">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-900">Latest Graded Work</p>
                <p className="mt-0.5 text-sm text-emerald-800 font-medium">
                  {latestReturned.subjectName}: {latestReturned.title}
                  {latestReturned.score != null ? ` · Score ${latestReturned.score}` : ""}
                </p>
                {latestReturned.feedback?.trim() ? (
                  <p className="mt-1 text-xs text-emerald-700">Teacher: {latestReturned.feedback.trim()}</p>
                ) : null}
              </div>
            </div>
            <SeniorsLinkButton
              href={ctx.sitePath(`student/homework/${latestReturned.id}`)}
              variant="primary"
            >
              View Feedback
            </SeniorsLinkButton>
          </div>
        )}

        {/* Counters & Graded List Card */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Summary counters */}
          <SeniorsCard pastel="blue" className="p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[var(--sp-accent,#2563EB)]">
                <ClipboardList className="h-4 w-4" strokeWidth={2.25} />
              </div>
              <h3 className="text-[15px] font-semibold text-[#111827]">Classwork Overview</h3>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">Due</p>
                <p
                  className={cn(
                    "mt-1 text-2xl font-semibold tabular-nums tracking-tight",
                    dueCount > 0 ? "text-[#B91C1C]" : "text-[#111827]",
                  )}
                >
                  {dueCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">Returned</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-[#111827]">
                  {returnedCount}
                </p>
              </div>
            </div>
            <p className="mt-3.5 text-sm leading-relaxed text-[#6B7280]">
              {dueCount > 0
                ? `${dueCount} assignment${dueCount === 1 ? "" : "s"} awaiting submission.`
                : "You are clear on homework. Review returned submissions to learn from teacher feedback."}
            </p>
            <CardLink href={ctx.sitePath("student/homework")}>Open Classwork Portal</CardLink>
          </SeniorsCard>

          {/* Graded & Returned Assignments List */}
          <SeniorsCard pastel="green" className="p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#059669]">
                <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
              </div>
              <h3 className="text-[15px] font-semibold text-[#111827]">
                Graded Submissions ({visibleReturned.length})
              </h3>
            </div>

            {visibleReturned.length > 0 ? (
              <ul className="mt-4 divide-y divide-[#F3F4F6]">
                {visibleReturned.slice(0, 3).map((hw) => (
                  <li key={`returned-${hw.id}`} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      href={ctx.sitePath(`student/homework/${hw.id}`)}
                      className="flex items-center justify-between gap-3 text-xs transition hover:text-[var(--sp-accent,#2563EB)]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-[#111827]">{hw.title}</p>
                        <p className="text-[11px] text-[#6B7280]">{hw.subjectName}</p>
                      </div>
                      <StatusPill
                        text={hw.score != null ? `Score ${hw.score}` : "Graded"}
                        tone="success"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-xs text-slate-500">No evaluated assignments to display.</p>
            )}
            <CardLink href={ctx.sitePath("student/homework")}>View all returned work</CardLink>
          </SeniorsCard>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          G. ANNOUNCEMENTS (School & Teacher Notices)
         ══════════════════════════════════════════════════════════════ */}
      {(showSchoolAnnouncements || showTeacherAnnouncements) && (
        <section className="grid gap-4 lg:grid-cols-2">
          {showSchoolAnnouncements && (
            <SeniorsCard pastel="pink" className="relative p-5 pr-11">
              <DismissButton
                label="Dismiss school announcements"
                onClick={() => {
                  dismissSeniorsNotification(
                    ctx.tenant,
                    "student",
                    schoolAnnouncementsNotifId(schoolAnnouncementIds),
                  );
                }}
              />
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDF2F8] text-[#DB2777]">
                  <Megaphone className="h-4 w-4" strokeWidth={2.25} />
                </div>
                <h3 className="text-[15px] font-semibold text-[#111827]">School Announcements</h3>
              </div>
              <ul className="mt-4 space-y-3.5">
                {data.announcements.slice(0, 3).map((a) => (
                  <li
                    key={a.id}
                    className="border-l-2 border-[#DB2777]/40 pl-3 text-sm leading-relaxed text-[#4B5563]"
                  >
                    <span className="font-semibold text-[#111827]">{a.title}</span>
                    {a.body?.trim() ? ` — ${a.body.trim()}` : null}
                  </li>
                ))}
              </ul>
              <CardLink href={ctx.sitePath("student/school")}>All School Notices</CardLink>
            </SeniorsCard>
          )}

          {showTeacherAnnouncements && (
            <SeniorsCard pastel="cyan" className="relative p-5 pr-11">
              <DismissButton
                label="Dismiss teacher announcements"
                onClick={() => {
                  dismissSeniorsNotification(
                    ctx.tenant,
                    "student",
                    teacherAnnouncementsNotifId(teacherAnnouncementIds),
                  );
                }}
              />
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <Megaphone className="h-4 w-4" strokeWidth={2.25} />
                </div>
                <h3 className="text-[15px] font-semibold text-[#111827]">Teacher Updates</h3>
              </div>
              <ul className="mt-4 space-y-3.5">
                {data.teacherUpdates.slice(0, 3).map((a) => (
                  <li
                    key={a.id}
                    className="border-l-2 border-[#2563EB]/40 pl-3 text-sm leading-relaxed text-[#4B5563]"
                  >
                    <span className="font-semibold text-[#111827]">{a.title}</span>
                    {a.body?.trim() ? ` — ${a.body.trim()}` : null}
                    {a.teacherName ? (
                      <span className="mt-1 block text-xs font-medium text-[#9CA3AF]">
                        By {a.teacherName}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <CardLink href={ctx.sitePath("student/school")}>All Teacher Updates</CardLink>
            </SeniorsCard>
          )}
        </section>
      )}
    </div>
  );
}