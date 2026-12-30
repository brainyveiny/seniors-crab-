import Link from "next/link";
import { CONSENT_FEATURES, CONSENT_FEATURE_NOTICES, CURRENT_NOTICE_VERSION } from "@/domain/seniors/guardian-consent";

export default function ParentPrivacyNoticePage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2 border-b border-neutral-200 pb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Seniors Privacy Notice (Parents & Guardians) · Version {CURRENT_NOTICE_VERSION}
        </p>
        <h1 className="text-2xl font-bold text-neutral-900">How we protect your child&apos;s data</h1>
        <p className="text-sm text-neutral-600">
          Written in plain language for parents and guardians of students under 18.
          Seniors does <strong>not</strong> run targeted advertising, behavioral tracking,
          or sell student data.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-900">Optional features & consent</h2>
        <p className="text-sm text-neutral-600">
          School-admin approval alone is not parental consent. You can grant or withdraw consent
          per feature at any time inside your school&apos;s <strong>Parent Consent Centre</strong>.
        </p>
        <div className="space-y-3">
          {CONSENT_FEATURES.map((key) => {
            const f = CONSENT_FEATURE_NOTICES[key];
            return (
              <div key={key} className="rounded-xl border border-neutral-200 bg-white p-4 text-sm">
                <h3 className="font-semibold text-neutral-900">
                  {f.title} <span className="text-xs font-normal text-neutral-500">({f.labelKn})</span>
                </h3>
                <p className="mt-1 text-neutral-600"><strong>Data:</strong> {f.whatData}</p>
                <p className="mt-0.5 text-neutral-600"><strong>Why:</strong> {f.whyNeeded}</p>
                <p className="mt-0.5 text-neutral-600"><strong>Retention:</strong> {f.retention}</p>
                <p className="mt-0.5 text-neutral-600"><strong>If withdrawn:</strong> {f.withdrawalEffect}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
        <h2 className="font-semibold text-neutral-900">Your rights</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Download a JSON copy of your linked child&apos;s records at any time.</li>
          <li>Withdraw consent for any optional feature with immediate server-side effect.</li>
          <li>Request deletion of your child&apos;s non-essential records (reviewed by the school, blocked only by an active legal hold).</li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/seniors/privacy/students" className="font-medium text-neutral-900 underline">
          Read the student-friendly notice →
        </Link>
        <Link href="/seniors/signup" className="text-neutral-600 underline">
          Back to signup
        </Link>
      </div>
    </main>
  );
}
