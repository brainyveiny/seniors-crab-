"use client";

import Link from "next/link";
import styles from "./student-city-hero.module.css";
import cardStyles from "../shared/outlined-card.module.css";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Megaphone,
  Play,
  Sparkles,
  TrendingUp,
  User,
  VolumeX,
  X,
} from "lucide-react";
import type {
  SeniorsHomeHomeworkItem,
  SeniorsStudentDashboardData,
  SeniorsStudentHomeDetailsData,
  SeniorsStudentHomeEssentialsData,
  SeniorsTimetablePeriod,
} from "@/domain/seniors/types";
import type { SiteContext } from "@/application/hooks/use-site-context";
import { WellbeingPulseWidget } from "@/presentation/components/templates/seniors/student/WellbeingPulseWidget";
import {
  SeniorsCard,
  SeniorsLinkButton,
  SeniorsProgressRing,
} from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { SENIORS_GREEN } from "@/presentation/components/templates/seniors/shared/seniors-nav";
import { useStudentDemoPreview } from "@/presentation/components/templates/seniors/student/StudentDemoPreviewContext";
import { StudentHeaderActions } from "@/presentation/components/templates/seniors/student/StudentHeaderActions";
import { homeCalendar, homeDaysUntil, homeExamDate } from "@/domain/seniors/student-home-calendar";
import { cn } from "@/shared/lib/utils";
import {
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

function homeworkStatusLabel(hw: SeniorsHomeHomeworkItem, now: number) {
  const days = homeDaysUntil(hw.dueAt, now);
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

/** Static layout preview only. No media requests, playback or progress writes. */
function ResumeLearningPreview() {
  return (
    <figure className={styles.lessonPreview} aria-label="Resume Learning design preview; sample only, playback unavailable">
      <div className={styles.lessonFrame}>
        <div className={styles.lessonCopy}>
          <span>SCIENCE · SAMPLE LESSON</span>
          <strong>How plants<br />make food.</strong>
          <span>Photosynthesis</span>
        </div>
        <img src="/seniors/diagrams/photosynthesis.svg" alt="" width={520} height={360} />
        <span className={styles.previewBadge}>Design preview</span>
      </div>
      <figcaption className={styles.lessonCaption}>
        <span>Playback not connected · Sample position</span>
        <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
      </figcaption>
      <div className={styles.lessonProgress} aria-hidden="true"><span /></div>
    </figure>
  );
}

export function StudentHomePage({
  ctx,
  data,
  renderedAt,
  details,
  detailsLoading = false,
  detailsUnavailable = false,
}: {
  ctx: SiteContext;
  data: SeniorsStudentHomeEssentialsData | SeniorsStudentDashboardData;
  renderedAt: number;
  details?: SeniorsStudentHomeDetailsData | null;
  detailsLoading?: boolean;
  detailsUnavailable?: boolean;
}) {
  const demoPreview = useStudentDemoPreview();
  const cl = data.continueLearning;
  const isUrgent = cl.type === "overdue-homework" || cl.type === "exam-revision";
  const firstName = data.studentName.split(" ")[0];
  const returned = data.homeworkReturned ?? [];
  const [now, setNow] = useState(renderedAt);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const calendar = homeCalendar(now);
  const greeting = greetingForHour(calendar.hour);

  const resolvedDetails: SeniorsStudentHomeDetailsData | null =
    details ??
    ("timetable" in data && "announcements" in data && "teacherUpdates" in data
      ? data
      : null);
  const announcements = useMemo(
    () => resolvedDetails?.announcements ?? [],
    [resolvedDetails],
  );
  const teacherUpdates = useMemo(
    () => resolvedDetails?.teacherUpdates ?? [],
    [resolvedDetails],
  );

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const interval = window.setInterval(update, 60_000);
    return () => window.clearInterval(interval);
  }, [renderedAt]);

  useEffect(() => {
    const onChanged = () => setDismissedIds(getDismissedNotificationIds(ctx.tenant, "student"));
    onChanged();
    window.addEventListener(SENIORS_NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(SENIORS_NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }, [ctx.tenant]);

  const visibleReturned = useMemo(
    () => returned.filter((hw) => !dismissedIds.has(returnedNotifId(hw.id))),
    [returned, dismissedIds],
  );
  const latestReturned = visibleReturned[0] ?? null;

  const schoolAnnouncementIds = useMemo(() => announcements.map((a) => a.id), [announcements]);
  const teacherAnnouncementIds = useMemo(() => teacherUpdates.map((a) => a.id), [teacherUpdates]);

  const showSchoolAnnouncements =
    schoolAnnouncementIds.length > 0 && !dismissedIds.has(schoolAnnouncementsNotifId(schoolAnnouncementIds));
  const showTeacherAnnouncements =
    teacherAnnouncementIds.length > 0 && !dismissedIds.has(teacherAnnouncementsNotifId(teacherAnnouncementIds));

  function dismissReturned(homeworkId: string) {
    dismissSeniorsNotification(ctx.tenant, "student", returnedNotifId(homeworkId));
  }

  const dueCount = data.homeworkDue.length;
  const returnedCount = returned.length;

  // ── TIMETABLE COMPUTATION ──
  const timetable = resolvedDetails?.timetable ?? {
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
    const todayNum = calendar.weekday;
    const todayAll = periodsForDay(schoolPeriods, todayNum);
    const lessons = todayAll.filter((p) => !p.isBreak);

    const currentMins = calendar.hour * 60 + calendar.minute;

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
  }, [schoolPeriods, calendar.weekday, calendar.hour, calendar.minute]);

  const activeLesson = currentLesson ?? nextLesson;
  const announcementCards = [
    showSchoolAnnouncements
      ? {
          key: "school",
          title: "School Announcements",
          dismissLabel: "Dismiss school announcements",
          onDismiss: () =>
            dismissSeniorsNotification(
              ctx.tenant,
              "student",
              schoolAnnouncementsNotifId(schoolAnnouncementIds),
            ),
          items: announcements.slice(0, 3).map((a) => ({
            id: a.id,
            title: a.title,
            body: a.body,
            meta: null as string | null,
          })),
          footerLabel: "All School Notices",
        }
      : null,
    showTeacherAnnouncements
      ? {
          key: "teacher",
          title: "Teacher Updates",
          dismissLabel: "Dismiss teacher announcements",
          onDismiss: () =>
            dismissSeniorsNotification(
              ctx.tenant,
              "student",
              teacherAnnouncementsNotifId(teacherAnnouncementIds),
            ),
          items: teacherUpdates.slice(0, 3).map((a) => ({
            id: a.id,
            title: a.title,
            body: a.body,
            meta: a.teacherName ? `By ${a.teacherName}` : null,
          })),
          footerLabel: "All Teacher Updates",
        }
      : null,
  ].filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="relative space-y-4 pb-8 sm:space-y-6 sm:pb-12">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--sp-muted,#6B7280)]">
            Student
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--sp-muted,#6B7280)]">
            <span className="font-medium text-[#1E293B]">{data.className}</span>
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

      {/* Primary Focus: Continue Learning */}
      <section className={cn(styles.hero, demoPreview && styles.previewHero, "rounded-2xl border border-slate-800/80 p-4 text-white shadow-sm sm:p-6 lg:p-7")}>
        {!demoPreview && <span aria-hidden="true" className={styles.stamp}>City Study Club</span>}
        <div className="relative min-w-0 max-w-xl space-y-2.5 break-words">
          <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-slate-200" />
            <span className="uppercase tracking-wider text-slate-200">Continue Learning</span>
            {isUrgent ? (
              <span className="rounded-full bg-red-500/90 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                Priority
              </span>
            ) : null}
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl" style={{ fontFamily: "Georgia, serif" }}>
            {cl.title}
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">{cl.subtitle}</p>
          <p className="text-xs font-medium text-slate-400">{cl.meta}</p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Link
              href={ctx.sitePath(cl.href.replace(`/${ctx.tenant}/`, "").replace(/^\//, ""))}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
            >
              <Play className="h-3.5 w-3.5 fill-current text-slate-900" />
              {cl.ctaLabel}
            </Link>
            <Link
              href={ctx.sitePath("student/learn")}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Browse Syllabus
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        {demoPreview && <ResumeLearningPreview />}
      </section>

      {/* Today's Schedule & Academic Progress */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className={cn("flex flex-col justify-between rounded-2xl border p-5 shadow-xs", cardStyles.surface, cardStyles.cyan)}>
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-100 text-cyan-800">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">Today's Schedule</h3>
                  <p className="text-[11px] text-slate-500">{weekdayLabel(calendar.weekday)}</p>
                </div>
              </div>

              {hasTimetable ? (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    currentLesson
                      ? "bg-emerald-50 text-emerald-700"
                      : nextLesson
                        ? "bg-slate-100 text-slate-700"
                        : "bg-slate-100 text-slate-500",
                  )}
                >
                  {currentLesson ? "Live Class" : nextLesson ? "Up Next" : "Done Today"}
                </span>
              ) : null}
            </div>

            <div className="mt-3.5">
              {detailsLoading && !resolvedDetails ? (
                <div className="space-y-2 py-2" aria-busy="true">
                  <div className="h-4 w-36 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-48 animate-pulse rounded bg-slate-100" />
                </div>
              ) : detailsUnavailable ? (
                <div className="py-2">
                  <p role="status" className="text-sm">Couldn’t load the timetable or updates.</p>

                </div>
              ) : !hasTimetable ? (
                <div className="py-2">
                  <p className="text-sm font-medium text-[#0F172A]">Timetable Not Published</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Your school has not published the class schedule yet.
                  </p>
                </div>
              ) : activeLesson ? (
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-[#0F172A]">
                        {activeLesson.subjectName}
                      </p>
                      <p className="flex items-center gap-2 text-xs text-slate-500">
                        <span>
                          {activeLesson.startTime} – {activeLesson.endTime}
                        </span>
                        {activeLesson.room ? (
                          <>
                            <span>·</span>
                            <span>{/^room\b/i.test(activeLesson.room.trim()) ? activeLesson.room : `Room ${activeLesson.room}`}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      {remainingLessonsCount} {remainingLessonsCount === 1 ? "period" : "periods"} left
                    </span>
                  </div>
                  {activeLesson.teacherName ? (
                    <p className="flex items-center gap-1.5 pt-1 text-xs text-slate-500">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span>{activeLesson.teacherName}</span>
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="py-2">
                  <p className="text-sm font-medium text-[#0F172A]">
                    {todayLessons.length > 0 ? "All Classes Completed" : "No Classes Today"}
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

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-[11px] text-slate-400">
              {todayLessons.length > 0 ? `${todayLessons.length} periods today` : "Weekly timetable"}
            </span>
            <Link
              href={ctx.sitePath("student/timetable")}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
            >
              Full Timetable
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className={cn("flex flex-col justify-between rounded-2xl border p-5 shadow-xs", cardStyles.surface, cardStyles.purple)}>
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">Academic Progress</h3>
                  <p className="text-[11px] text-slate-500">Syllabus & Test Health</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                {data.progressSummary.percent}%
              </span>
            </div>

            <div className="mt-4 flex items-center gap-5">
              <SeniorsProgressRing
                percent={data.progressSummary.percent}
                size={72}
                stroke={6}
                color={SENIORS_GREEN}
              />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-baseline justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-xs text-slate-500">Topics Completed</span>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">
                    {data.progressSummary.topicsCompleted}
                    <span className="text-xs font-normal text-slate-400">
                      {" "}
                      / {data.progressSummary.topicsTotal}
                    </span>
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-500">Assessment Average</span>
                  <span className="text-sm font-semibold tabular-nums text-emerald-600">
                    {data.progressSummary.testAverage}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-[11px] text-slate-400">Enrolled subjects</span>
            <Link
              href={ctx.sitePath("student/progress")}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
            >
              Full Progress
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Pending Homework & Assignments */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--sp-accent,#2563EB)]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">Pending Homework & Assignments</h2>
          </div>
          <Link
            href={ctx.sitePath("student/homework")}
            className="text-xs font-semibold text-[var(--sp-accent,#2563EB)] hover:underline"
          >
            See all ({dueCount}) →
          </Link>
        </div>

        {dueCount > 0 ? (
          <div className="flex gap-3.5 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin">
            {data.homeworkDue.map((hw) => {
              const st = homeworkStatusLabel(hw, now);
              return (
                <Link
                  key={hw.id}
                  href={ctx.sitePath(`student/homework/${hw.id}`)}
                  className={cn("group flex w-[272px] shrink-0 flex-col justify-between rounded-2xl border p-4 transition hover:shadow-xs", cardStyles.surface)}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                        {hw.subjectName}
                      </span>
                      <StatusPill text={st.text} tone={st.tone} />
                    </div>
                    <h3 className="line-clamp-2 text-sm font-semibold text-[#0F172A] group-hover:text-[var(--sp-accent,#2563EB)]">
                      {hw.title}
                    </h3>
                    <p className="line-clamp-1 text-xs text-slate-500">
                      {hw.chapterName || "Class Assignment"}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
                    <span>{hw.questionCount} Questions</span>
                    <span className="font-semibold text-[var(--sp-accent,#2563EB)]">Submit →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className={cn("rounded-2xl border border-dashed p-5 text-center", cardStyles.surface, cardStyles.green)}>
            <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
            <p className="mt-1.5 text-sm font-medium text-[#0F172A]">All Caught Up</p>
            <p className="text-xs text-slate-500">No pending homework awaiting submission.</p>
          </div>
        )}
      </section>

      {/* Upcoming Examinations */}
      {data.upcomingExams.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-600" />
              <h2 className="text-sm font-semibold text-[#0F172A]">Upcoming Examinations</h2>
            </div>
            <Link
              href={ctx.sitePath("student/exam-prep")}
              className="text-xs font-semibold text-[var(--sp-accent,#2563EB)] hover:underline"
            >
              Open Exam Prep →
            </Link>
          </div>

          <div className="flex gap-3.5 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin">
            {data.upcomingExams.map((ex) => (
              <Link
                key={ex.id}
                href={ctx.sitePath("student/exam-prep")}
                className={cn("group flex w-[272px] shrink-0 flex-col justify-between rounded-2xl border p-4 transition hover:shadow-xs", cardStyles.surface, cardStyles.amber)}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                      {ex.subjectName}
                    </span>
                    <StatusPill
                      text={`${ex.daysLeft} days left`}
                      tone={ex.daysLeft <= 3 ? "danger" : "warn"}
                    />
                  </div>
                  <h3 className="line-clamp-2 text-sm font-semibold text-[#0F172A] group-hover:text-[var(--sp-accent,#2563EB)]">
                    {ex.title}
                  </h3>
                  <p className="text-xs text-slate-500">{homeExamDate(ex.examAt)}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] font-semibold text-[var(--sp-accent,#2563EB)]">
                  <span>Start Revision</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Classwork Status & Feedback */}
      <section className="space-y-4">
        {latestReturned ? (
          <div className="relative flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 pr-11 sm:flex-row sm:items-center sm:justify-between">
            <DismissButton
              label="Dismiss notification"
              onClick={() => dismissReturned(latestReturned.id)}
              className="text-emerald-800 hover:bg-white/80"
            />
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600 shadow-2xs">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-950">Latest Graded Work</p>
                <p className="mt-0.5 text-sm font-medium text-emerald-900">
                  {latestReturned.subjectName}: {latestReturned.title}
                  {latestReturned.score != null ? ` · Score ${latestReturned.score}` : ""}
                </p>
                {latestReturned.feedback?.trim() ? (
                  <p className="mt-1 text-xs text-emerald-800">Teacher: {latestReturned.feedback.trim()}</p>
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
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col rounded-2xl border border-blue-200/90 bg-gradient-to-b from-white to-blue-50/20 p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <ClipboardList className="h-4 w-4" strokeWidth={2} />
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
            <div className="mt-auto pt-4">
              <div className="border-t border-slate-100 pt-3">
                <Link
                  href={ctx.sitePath("student/homework")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Open Classwork Portal <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col rounded-2xl border border-emerald-200/90 bg-gradient-to-b from-white to-emerald-50/20 p-5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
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
                        <p className="truncate font-semibold text-[#111827]">{hw.title}</p>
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
            <div className="mt-auto pt-4">
              <div className="border-t border-slate-100 pt-3">
                <Link
                  href={ctx.sitePath("student/homework")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  View all returned work <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary: Quick Check-In & Announcements */}
      <WellbeingPulseWidget tenant={ctx.tenant} />

      {announcementCards.length > 0 ? (
        <section className="grid gap-4 lg:grid-cols-2">
          {announcementCards.map((card) => (
            <SeniorsCard key={card.key} className="relative p-5 pr-11">
              <DismissButton label={card.dismissLabel} onClick={card.onDismiss} />
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Megaphone className="h-4 w-4" strokeWidth={2} />
                </div>
                <h3 className="text-[15px] font-semibold text-[#111827]">{card.title}</h3>
              </div>
              <ul className="mt-4 space-y-3">
                {card.items.map((item) => (
                  <li
                    key={item.id}
                    className="border-l-2 border-slate-200 pl-3 text-sm leading-relaxed text-[#4B5563]"
                  >
                    <span className="font-semibold text-[#111827]">{item.title}</span>
                    {item.body?.trim() ? ` — ${item.body.trim()}` : null}
                    {item.meta ? (
                      <span className="mt-0.5 block text-xs font-medium text-[#9CA3AF]">
                        {item.meta}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <CardLink href={ctx.sitePath("student/school")}>{card.footerLabel}</CardLink>
            </SeniorsCard>
          ))}
        </section>
      ) : null}
    </div>
  );
}