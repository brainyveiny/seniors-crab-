import { Phone, ShieldAlert, HeartHandshake, Sparkles } from "lucide-react";
import { WELLBEING_RESOURCES } from "@/shared/lib/wellbeing-safety";

export function StudentWellbeingSpacePage() {
  const helplines = [
    {
      label: "Tele-MANAS, India",
      desc: "24×7 mental health support",
      number: WELLBEING_RESOURCES.teleManas.number,
      href: WELLBEING_RESOURCES.teleManas.href,
    },
    {
      label: "Child Helpline, India",
      desc: "Free confidential support for youth",
      number: WELLBEING_RESOURCES.child.number,
      href: WELLBEING_RESOURCES.child.href,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:space-y-5">
      <section className="space-y-3 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70">
            <HeartHandshake className="h-5 w-5" />
          </span>
          <h2 className="text-xl font-bold tracking-tight text-[var(--sp-text-strong,#18181B)]">
            Wellness Space
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--sp-muted,#52525B)]">
          This page helps you find a person to talk to. It is not a chatbot, a counseling service, or an emergency service.
          Nobody is monitoring this page, and opening it does not alert your school.
        </p>
        <a
          href={WELLBEING_RESOURCES.emergency.href}
          className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950 transition active:scale-[0.99]"
        >
          <span className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span className="leading-snug">
              Immediate danger in India? Call{" "}
              <strong className="font-bold">{WELLBEING_RESOURCES.emergency.number}</strong> and tell a trusted adult nearby.
            </span>
          </span>
          <Phone className="h-4 w-4 shrink-0 text-rose-600" />
        </a>
      </section>

      <section className="space-y-3 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 sm:p-6">
        <h2 className="text-base font-semibold text-[var(--sp-text-strong,#18181B)]">
          Talk to someone
        </h2>
        <p className="text-sm leading-relaxed text-[var(--sp-muted,#52525B)]">
          If it feels hard to start, you can say: “I’m having a hard time and I’d like to talk.”
          Try a parent, guardian, teacher, or school counselor you trust.
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {helplines.map((line) => (
            <a
              key={line.number}
              href={line.href}
              className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface-2,#F8FAFC)] px-4 py-3 transition hover:border-teal-300 active:scale-[0.99]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--sp-text-strong,#18181B)]">
                  {line.label}
                </p>
                <p className="text-xs text-[var(--sp-muted,#71717A)]">{line.desc}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white">
                <Phone className="h-3.5 w-3.5" />
                {line.number}
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="space-y-2 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-teal-600" />
          <h2 className="text-base font-semibold text-[var(--sp-text-strong,#18181B)]">
            For everyday study stress
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--sp-muted,#52525B)]">
          Try a short break, pick one small task to start with, or ask your teacher for help making a study plan.
          If stress, sleep problems, or discomfort keep coming back, tell a trusted adult and ask for help from a qualified professional.
        </p>
      </section>
    </div>
  );
}
