import Link from "next/link";
import { CURRENT_NOTICE_VERSION } from "@/domain/seniors/guardian-consent";

export default function StudentPrivacyNoticePage() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <header className="space-y-2 border-b border-neutral-200 pb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Student Privacy Notice · Version {CURRENT_NOTICE_VERSION}
        </p>
        <h1 className="text-2xl font-bold text-neutral-900">Your privacy on Seniors</h1>
        <p className="text-sm text-neutral-600">
          Seniors is for learning with your school — never for ads or tracking you across the internet.
        </p>
      </header>

      <ul className="space-y-3 text-sm text-neutral-700">
        <li className="rounded-xl border border-neutral-200 bg-white p-4">
          <strong className="text-neutral-900">Your school work stays at school:</strong>{" "}
          Only your teachers, school admin, and your linked parent or guardian can see your marks, attendance, and homework.
        </li>
        <li className="rounded-xl border border-neutral-200 bg-white p-4">
          <strong className="text-neutral-900">No secret sharing:</strong>{" "}
          Mood check-ins are private unless you choose to share them <em>and</em> your parent or guardian has allowed sharing.
        </li>
        <li className="rounded-xl border border-neutral-200 bg-white p-4">
          <strong className="text-neutral-900">Ask a parent or guardian:</strong>{" "}
          Optional tools like live AI help, messaging, and live captions are turned off by default and need parent or guardian consent.
        </li>
      </ul>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/seniors/privacy" className="font-medium text-neutral-900 underline">
          Full notice for parents & guardians →
        </Link>
        <Link href="/seniors/signup" className="text-neutral-600 underline">
          Back to signup
        </Link>
      </div>
    </main>
  );
}
