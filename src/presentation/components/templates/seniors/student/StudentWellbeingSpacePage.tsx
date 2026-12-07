import { WELLBEING_RESOURCES } from "@/shared/lib/wellbeing-safety";

export function StudentWellbeingSpacePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-slate-900">Wellness Space</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          This page helps you find a person to talk to. It is not a chatbot, a counseling service, or an emergency service.
          Nobody is monitoring this page, and opening it does not alert your school.
        </p>
        <p className="rounded-xl bg-rose-50 p-4 text-sm leading-relaxed text-rose-950">
          If you or someone else is in immediate danger in India, call{" "}
          <a className="font-semibold underline" href={WELLBEING_RESOURCES.emergency.href}>{WELLBEING_RESOURCES.emergency.number}</a>
          {" "}and tell a trusted adult nearby.
        </p>
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Talk to someone</h2>
        <p className="text-sm leading-relaxed text-slate-600">
          If it feels hard to start, you can say: “I’m having a hard time and I’d like to talk.”
          Try a parent, guardian, teacher, or school counselor you trust.
        </p>
        <ul className="space-y-2 text-sm text-slate-700">
          <li>Tele-MANAS, India: <a className="font-semibold underline" href={WELLBEING_RESOURCES.teleManas.href}>{WELLBEING_RESOURCES.teleManas.number}</a></li>
          <li>Child Helpline, India: <a className="font-semibold underline" href={WELLBEING_RESOURCES.child.href}>{WELLBEING_RESOURCES.child.number}</a></li>
        </ul>
      </section>
      <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">For everyday study stress</h2>
        <p className="text-sm leading-relaxed text-slate-600">
          Try a short break, pick one small task to start with, or ask your teacher for help making a study plan.
          If stress, sleep problems, or discomfort keep coming back, tell a trusted adult and ask for help from a qualified professional.
        </p>
      </section>
    </div>
  );
}
