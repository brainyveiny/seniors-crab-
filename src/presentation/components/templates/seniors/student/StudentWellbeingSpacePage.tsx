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
    <div className="mx-auto max-w-2xl space-y-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:space-y-4">
      <section className="space-y-3 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 bg-teal-50 text-teal-700">
            <HeartHandshake className="h-4 w-4" />
          </span>
          <h2 className="text-base font-bold tracking-tight text-[var(--sp-text-strong,#18181B)] sm:text-lg">
            Private, human support
          </h2>
        </div>
        <p className="text-[13px] leading-relaxed text-[var(--sp-muted,#52525B)] sm:text-sm">
          Not a chatbot or monitored feed — opening this page never alerts your school.
        </p>
        <a
          href={WELLBEING_RESOURCES.emergency.href}
          className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-950 transition active:scale-[0.99] sm:text-sm"
        >
          <span className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            <span className="leading-snug">
              Immediate danger? Call <strong className="font-bold">{WELLBEING_RESOURCES.emergency.number}</strong>
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white">
            <Phone className="h-3 w-3" />
            Call
          </span>
        </a>
      </section>

      <section className="space-y-3 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 sm:p-5">
        <h2 className="text-sm font-bold text-[var(--sp-text-strong,#18181B)] sm:text-base">
          Free 24×7 helplines (India)
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {helplines.map((line) => (
            <a
              key={line.number}
              href={line.href}
              className="flex min-h-[54px] items-center justify-between gap-3 rounded-xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface-2,#F8FAFC)] px-3.5 py-2.5 transition hover:border-teal-300 active:scale-[0.99]"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[var(--sp-text-strong,#18181B)] sm:text-sm">
                  {line.label}
                </p>
                <p className="text-[11px] text-[var(--sp-muted,#71717A)]">{line.desc}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-bold text-white">
                <Phone className="h-3 w-3" />
                {line.number}
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="space-y-1.5 rounded-2xl border border-[var(--sp-border,#E4E4E7)] bg-[var(--sp-surface,#fff)] p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-teal-600" />
          <h2 className="text-sm font-bold text-[var(--sp-text-strong,#18181B)] sm:text-base">
            When study stress builds up
          </h2>
        </div>
        <p className="text-[13px] leading-relaxed text-[var(--sp-muted,#52525B)] sm:text-sm">
          Take a short break, pick one small task, or tell a trusted parent, teacher, or counselor:
          <em> “I’m having a hard time and I’d like to talk.”</em>
        </p>
      </section>
    </div>
  );
}
