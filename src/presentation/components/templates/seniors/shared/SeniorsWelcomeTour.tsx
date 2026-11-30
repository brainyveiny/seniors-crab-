"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

type Role = "student" | "teacher" | "parent" | "school-admin";

const STEPS: Record<Role, { title: string; body: string; href: string; cta: string }[]> = {
  student: [
    { title: "Continue Learning", body: "Your next step is always at the top of Home: overdue homework first, then upcoming exams, then the topic you were on.", href: "student/home", cta: "Home" },
    { title: "Learn topic by topic", body: "Each topic follows Overview, Notes, Practice, Revision, Quiz and Ask a Doubt. Ticks show what you have finished.", href: "student/learn", cta: "Open Learn" },
    { title: "Ask a Doubt", body: "Answers come from your teachers' notes for that topic, with the source shown.", href: "student/ai-doubts", cta: "Ask a Doubt" },
  ],
  teacher: [
    { title: "Prepare your next lesson", body: "Pick a class and subject on the dashboard, then open the topic in Topic Studio.", href: "teacher/dashboard", cta: "Dashboard" },
    { title: "Author all six tabs", body: "Topic Studio mirrors what students see. Use Preview as student before you publish.", href: "teacher/content", cta: "Topic Studio" },
    { title: "Share school-wide content", body: "Save strong topics to the Master Library for approval so other classes can reuse them.", href: "teacher/master-library", cta: "Master Library" },
    { title: "See what students ask", body: "The Doubt Summary groups last week's questions by topic and common confusion.", href: "teacher/doubt-summary", cta: "Doubt Summary" },
  ],
  parent: [
    { title: "Your child's week", body: "Overview shows progress, what is due soon and teacher observations.", href: "parent/dashboard", cta: "Overview" },
    { title: "Homework and results", body: "Classwork and Test Results show every assignment and score.", href: "parent/test-results", cta: "Test Results" },
    { title: "AI Doubts", body: "A read-only log of the questions your child asked the school's AI doubt solver.", href: "parent/ai-doubts", cta: "AI Doubts" },
  ],
  "school-admin": [
    { title: "Set up your academic twin", body: "Create classes and subjects, then the curriculum: chapters and topics.", href: "school-admin/curriculum", cta: "Curriculum" },
    { title: "Import your roster", body: "Upload one CSV (or your SIS export) for students, teachers and parents. Everyone gets an activation link.", href: "school-admin/roster-import", cta: "Roster Import" },
    { title: "Approve master content", body: "Review school-wide topics teachers submit to the Master Library.", href: "school-admin/master-library", cta: "Master Library" },
    { title: "Track academic health", body: "Syllabus completion, exam readiness and doubt resolution across the school.", href: "school-admin/health", cta: "Academic Health" },
  ],
};

function storageKey(tenant: string, role: Role) {
  return `seniors-welcome-tour:${tenant}:${role}`;
}

/** First-login onboarding tour (Deliverable C step 6); shown once per device and role. */
export function SeniorsWelcomeTour({
  tenant,
  role,
  sitePath,
}: {
  tenant: string;
  role: Role;
  sitePath: (path: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const steps = STEPS[role];

  useEffect(() => {
    if (!tenant) return;
    const timer = setTimeout(() => {
      try {
        setOpen(localStorage.getItem(storageKey(tenant, role)) !== "done");
      } catch {
        setOpen(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [tenant, role]);

  function finish() {
    try {
      localStorage.setItem(storageKey(tenant, role), "done");
    } catch {
      // ignore storage errors
    }
    setOpen(false);
  }

  if (!open || !steps?.length) return null;
  const current = steps[Math.min(step, steps.length - 1)];
  const last = step >= steps.length - 1;

  return (
    <section
      aria-label="Welcome tour"
      className="mb-4 rounded-2xl border border-[#E5E5E5] bg-white p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#C1121F]">
            Welcome to Seniors · {step + 1} of {steps.length}
          </p>
          <h2 className="mt-1 text-base font-bold text-[#111111]">{current.title}</h2>
          <p className="mt-1 text-sm text-[#4B5563]">{current.body}</p>
        </div>
        <button type="button" onClick={finish} aria-label="Close tour" className="text-[#6B7280] hover:text-[#111111]">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          href={sitePath(current.href)}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E5E5] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB]"
        >
          {current.cta} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {step > 0 ? (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="text-xs font-semibold text-[#6B7280] hover:text-[#111111]">
              Back
            </button>
          ) : (
            <button type="button" onClick={finish} className="text-xs font-semibold text-[#6B7280] hover:text-[#111111]">
              Skip tour
            </button>
          )}
          <button
            type="button"
            onClick={() => (last ? finish() : setStep((s) => s + 1))}
            className="inline-flex min-h-[34px] items-center rounded-lg bg-[var(--sp-brand,#C1121F)] px-3 text-xs font-semibold text-white hover:opacity-90"
          >
            {last ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </section>
  );
}
