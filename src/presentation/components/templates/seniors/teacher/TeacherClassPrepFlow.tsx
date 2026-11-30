"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardList,
  FileText,
  Users,
} from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import { SeniorsCard } from "@/presentation/components/templates/seniors/shared/SeniorsUi";

export type TeacherPrepSubject = {
  id: string;
  name: string;
  classId: string;
  classLabel: string;
  topicsTotal: number;
  topicsReady: number;
  topics: {
    id: string;
    title: string;
    number: string;
    chapterName: string;
    contentStatus: "complete" | "in_progress" | "missing";
  }[];
};

const STEPS = ["My Classes", "Subject", "Topic Studio", "Insights & Homework"] as const;

const STATUS_DOT: Record<TeacherPrepSubject["topics"][number]["contentStatus"], string> = {
  complete: "bg-[#16A34A]",
  in_progress: "bg-[#D97706]",
  missing: "bg-[#D1D5DB]",
};
const STATUS_LABEL: Record<TeacherPrepSubject["topics"][number]["contentStatus"], string> = {
  complete: "Ready",
  in_progress: "In progress",
  missing: "Not started",
};

function StepHeader({ index, active, done }: { index: number; active: boolean; done: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
          done
            ? "bg-[#111111] text-white"
            : active
              ? "border-2 border-[#111111] text-[#111111]"
              : "border border-[#D1D5DB] text-[#9CA3AF]"
        }`}
      >
        {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
      </span>
      <span
        className={`text-[11px] font-medium uppercase tracking-[0.04em] ${
          active || done ? "text-[#111111]" : "text-[#9CA3AF]"
        }`}
      >
        {STEPS[index]}
      </span>
    </div>
  );
}

/**
 * Guided class-preparation flow on the teacher dashboard:
 * My Classes -> Subject -> Topic Studio -> Insights & Homework.
 */
export function TeacherClassPrepFlow({
  ctx,
  classes,
  classId,
  onClassChange,
  subjects,
  pendingReviews,
  disabled,
}: {
  ctx: SiteContext;
  classes: { id: string; label: string }[];
  classId: string;
  onClassChange: (id: string) => void;
  subjects: TeacherPrepSubject[];
  pendingReviews: number;
  disabled?: boolean;
}) {
  const [subjectId, setSubjectId] = useState("");
  const classSubjects = useMemo(
    () => (classId ? subjects.filter((s) => s.classId === classId) : []),
    [subjects, classId],
  );
  const subject = classSubjects.find((s) => s.id === subjectId) ?? null;
  const step = !classId ? 0 : !subject ? 1 : 2;
  const nextTopic =
    subject?.topics.find((t) => t.contentStatus !== "complete") ?? subject?.topics[0] ?? null;

  const studioHref = (topicId?: string) => {
    const qs = new URLSearchParams();
    if (subject) qs.set("subject", subject.id);
    if (topicId) qs.set("topic", topicId);
    const q = qs.toString();
    return ctx.sitePath(`teacher/content${q ? `?${q}` : ""}`);
  };

  const pill = (selected: boolean) =>
    `inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition disabled:opacity-60 ${
      selected
        ? "border-[#111111] bg-[#111111] text-white"
        : "border-[#E5E5E5] bg-white text-[#374151] hover:border-[#111111]"
    }`;

  return (
    <SeniorsCard className="p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
            Class preparation
          </p>
          <h3 className="mt-1 text-lg font-medium text-[#111111]">Prepare your next lesson</h3>
        </div>
        <ol className="hidden items-center gap-3 md:flex" aria-label="Preparation steps">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-3">
              <StepHeader index={i} active={i === step} done={i < step} />
              {i < STEPS.length - 1 ? <ChevronRight className="h-3.5 w-3.5 text-[#D1D5DB]" /> : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-4">
        {/* 1. My Classes */}
        <section className="space-y-3">
          <StepHeader index={0} active={step === 0} done={step > 0} />
          {classes.length === 0 ? (
            <p className="text-sm leading-relaxed text-[#6B7280]">
              No classes assigned yet. Ask your school admin to assign you a class.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={c.id === classId}
                  onClick={() => {
                    setSubjectId("");
                    onClassChange(c.id === classId ? "" : c.id);
                  }}
                  className={pill(c.id === classId)}
                >
                  <Users className="h-3.5 w-3.5" />
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 2. Subject */}
        <section className="space-y-3">
          <StepHeader index={1} active={step === 1} done={step > 1} />
          {!classId ? (
            <p className="text-sm leading-relaxed text-[#6B7280]">Pick a class to see its subjects.</p>
          ) : classSubjects.length === 0 ? (
            <p className="text-sm leading-relaxed text-[#6B7280]">
              No subjects assigned to you in this class.
            </p>
          ) : (
            <ul className="space-y-2">
              {classSubjects.map((s) => {
                const pct = s.topicsTotal ? Math.round((s.topicsReady / s.topicsTotal) * 100) : 0;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-pressed={s.id === subjectId}
                      onClick={() => setSubjectId(s.id === subjectId ? "" : s.id)}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                        s.id === subjectId
                          ? "border-[#111111] bg-[#F7F7F5]"
                          : "border-[#E5E5E5] bg-white hover:border-[#111111]"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111]">
                          <BookOpen className="h-3.5 w-3.5 text-[#6B7280]" />
                          {s.name}
                        </span>
                        <span className="text-xs tabular-nums text-[#6B7280]">
                          {s.topicsReady}/{s.topicsTotal} ready
                        </span>
                      </span>
                      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-[#EDEDED]">
                        <span className="block h-full rounded-full bg-[#111111]" style={{ width: `${pct}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* 3. Topic Studio */}
        <section className="space-y-3">
          <StepHeader index={2} active={step === 2} done={false} />
          {!subject ? (
            <p className="text-sm leading-relaxed text-[#6B7280]">
              Pick a subject to open its topics in Topic Studio.
            </p>
          ) : (
            <>
              {subject.topics.length === 0 ? (
                <p className="text-sm leading-relaxed text-[#6B7280]">No topics yet. Create the first one in Topic Studio.</p>
              ) : (
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                  {subject.topics.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={studioHref(t.id)}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-[#374151] hover:bg-[#F7F7F5]"
                        title={`${t.chapterName} · ${STATUS_LABEL[t.contentStatus]}`}
                      >
                        <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[t.contentStatus]}`} />
                        <span className="min-w-0 flex-1 truncate">
                          {t.number} {t.title}
                        </span>
                        <span className="text-[11px] text-[#9CA3AF]">{STATUS_LABEL[t.contentStatus]}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link
                href={studioHref(nextTopic?.id)}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-semibold text-white hover:bg-[#2A2A2A]"
              >
                <FileText className="h-4 w-4" />
                {nextTopic ? `Open ${nextTopic.number} in Topic Studio` : "Open Topic Studio"}
              </Link>
            </>
          )}
        </section>

        {/* 4. Insights & Homework */}
        <section className="space-y-3">
          <StepHeader index={3} active={false} done={false} />
          <div className="space-y-2">
            <Link
              href={ctx.sitePath("teacher/students")}
              className="flex items-center gap-2 rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5 text-sm font-medium text-[#111111] hover:border-[#111111]"
            >
              <BarChart3 className="h-4 w-4 text-[#6B7280]" />
              Class insights
            </Link>
            <Link
              href={ctx.sitePath("teacher/assignments")}
              className="flex items-center gap-2 rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5 text-sm font-medium text-[#111111] hover:border-[#111111]"
            >
              <ClipboardList className="h-4 w-4 text-[#6B7280]" />
              Set homework
            </Link>
            <Link
              href={ctx.sitePath("teacher/classwork?review=1")}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5 text-sm font-medium text-[#111111] hover:border-[#111111]"
            >
              <span className="inline-flex items-center gap-2">
                <Check className="h-4 w-4 text-[#6B7280]" />
                Review submissions
              </span>
              {pendingReviews > 0 ? (
                <span className="rounded-full bg-[#FDF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#C1121F]">
                  {pendingReviews}
                </span>
              ) : null}
            </Link>
          </div>
        </section>
      </div>
    </SeniorsCard>
  );
}
