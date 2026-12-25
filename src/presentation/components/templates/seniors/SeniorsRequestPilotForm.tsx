"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, School } from "lucide-react";
import {
  PILOT_BOARDS,
  PILOT_CONTACT_ROLES,
  PILOT_LIMITS,
  PILOT_STUDENT_COUNTS,
  type PilotRequestInput,
  validatePilotRequest,
} from "@/shared/lib/pilot-request";

type FieldErrors = Partial<Record<keyof PilotRequestInput, string>>;

const EMPTY: PilotRequestInput = {
  schoolName: "",
  contactName: "",
  contactRole: "",
  email: "",
  phone: "",
  city: "",
  board: "",
  studentCount: "",
  message: "",
};

const INPUT =
  "mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-[15px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#111111]/10";
const LABEL = "block text-[13px] font-medium text-[#374151]";

/** Public "Request a School Pilot" page (/seniors/request-pilot). */
export function SeniorsRequestPilotForm() {
  const [form, setForm] = useState<PilotRequestInput>(EMPTY);
  const [website, setWebsite] = useState(""); // honeypot
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  function set<K extends keyof PilotRequestInput>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const check = validatePilotRequest(form);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/seniors/pilot-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...check.value, website }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        fieldErrors?: FieldErrors;
      };
      if (!res.ok) {
        if (json.fieldErrors) setErrors(json.fieldErrors);
        throw new Error(json.error || "Could not send your request.");
      }
      setDone(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not send your request.");
    } finally {
      setSubmitting(false);
    }
  }

  const field = (
    key: keyof PilotRequestInput,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <div>
      <label htmlFor={`pilot-${key}`} className={LABEL}>
        {label}
      </label>
      <input
        id={`pilot-${key}`}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        maxLength={PILOT_LIMITS[key]}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `pilot-${key}-error` : undefined}
        className={`${INPUT} ${errors[key] ? "border-[#FCA5A5]" : "border-[#E5E5E5] focus:border-[#111111]"}`}
        {...props}
      />
      {errors[key] ? (
        <p id={`pilot-${key}-error`} className="mt-1 text-xs text-[#B91C1C]">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  const select = (key: keyof PilotRequestInput, label: string, options: readonly string[]) => (
    <div>
      <label htmlFor={`pilot-${key}`} className={LABEL}>
        {label}
      </label>
      <select
        id={`pilot-${key}`}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        className={`${INPUT} border-[#E5E5E5] focus:border-[#111111]`}
      >
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div
      className="min-h-dvh bg-[#F7F7F5] px-4 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:py-16"
      style={{ fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'SF Pro Text', sans-serif" }}
    >
      <div className="mx-auto w-full max-w-2xl">
        <Link
          href="/seniors/login"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6B7280] hover:text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>

        <div className="mt-5 rounded-2xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-10">
          {done ? (
            <div className="py-6 text-center" role="status">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#16A34A]" />
              <h1 className="mt-4 text-[28px] font-medium tracking-[-0.01em] text-[#111111]">
                Thanks, we&apos;ve got your request
              </h1>
              <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-[#6B7280]">
                Our team will contact {form.email} within two working days to plan a pilot for{" "}
                {form.schoolName}.
              </p>
              <Link
                href="/seniors/login"
                className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#111111] px-5 text-sm font-semibold text-white hover:bg-[#2A2A2A]"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3F3F0] text-[#111111]">
                  <School className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                    For schools
                  </p>
                  <h1 className="mt-1 text-[28px] font-medium leading-tight tracking-[-0.01em] text-[#111111] sm:text-[32px]">
                    Request a School Pilot
                  </h1>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#6B7280]">
                    Seniors accounts are set up by schools. Tell us about yours and we&apos;ll plan a
                    guided pilot for your teachers, students and parents.
                  </p>
                </div>
              </div>

              <form onSubmit={submit} noValidate className="mt-8 space-y-5">
                {formError ? (
                  <p role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
                    {formError}
                  </p>
                ) : null}
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">{field("schoolName", "School name *", { autoComplete: "organization" })}</div>
                  {field("contactName", "Your name *", { autoComplete: "name" })}
                  {select("contactRole", "Your role", PILOT_CONTACT_ROLES)}
                  {field("email", "Work email *", { type: "email", autoComplete: "email", inputMode: "email" })}
                  {field("phone", "Phone", { type: "tel", autoComplete: "tel", inputMode: "tel" })}
                  {field("city", "City *", { autoComplete: "address-level2" })}
                  {select("board", "Board", PILOT_BOARDS)}
                  {select("studentCount", "Number of students", PILOT_STUDENT_COUNTS)}
                </div>
                <div>
                  <label htmlFor="pilot-message" className={LABEL}>
                    What would you like Seniors to help with?
                  </label>
                  <textarea
                    id="pilot-message"
                    rows={4}
                    value={form.message}
                    maxLength={PILOT_LIMITS.message}
                    onChange={(e) => set("message", e.target.value)}
                    placeholder="e.g. Board exam preparation for Classes 9–12, homework tracking, parent updates…"
                    className={`${INPUT} border-[#E5E5E5] focus:border-[#111111]`}
                  />
                </div>
                {/* Honeypot: hidden from people, filled by bots. */}
                <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>
                    Website
                    <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 text-[15px] font-semibold text-white hover:bg-[#2A2A2A] disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {submitting ? "Sending…" : "Request a pilot"}
                </button>
                <p className="text-center text-xs text-[#9CA3AF]">
                  We only use these details to contact you about a pilot.
                </p>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
