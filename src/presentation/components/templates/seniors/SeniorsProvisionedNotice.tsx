import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import {
  SENIORS_PROVISIONED_HELP,
  SENIORS_PROVISIONED_NOTICE,
} from "@/shared/lib/seniors-provisioning";

/** Public "Request a School Pilot" form (own route; not linked from the homepage). */
export const SENIORS_REQUEST_PILOT_HREF = "/seniors/request-pilot";

/** Footer line for auth cards (replaces the old "Sign up" link - SEC-02). */
export function SeniorsProvisionedFooter() {
  return (
    <>
      New to Seniors? Accounts are provisioned by your school.{" "}
      <Link
        href={SENIORS_REQUEST_PILOT_HREF}
        className="font-semibold text-[var(--sp-auth-link,#111111)] hover:underline"
      >
        Request a school pilot
      </Link>
    </>
  );
}

/** Calm informational card shown when someone reaches the retired signup flow. */
export function SeniorsProvisionedNotice({ className = "" }: { className?: string }) {
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border border-[#E5E5E5] bg-[#F8F8F6] px-4 py-3 text-sm text-[#374151] ${className}`}
    >
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden />
      <div>
        <p className="font-semibold text-[#111111]">{SENIORS_PROVISIONED_NOTICE}</p>
        <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">{SENIORS_PROVISIONED_HELP}</p>
        <p className="mt-1.5 text-xs text-[#6B7280]">
          School not on Seniors yet?{" "}
          <Link href={SENIORS_REQUEST_PILOT_HREF} className="font-semibold text-[#111111] hover:underline">
            Request a school pilot
          </Link>
        </p>
      </div>
    </div>
  );
}
