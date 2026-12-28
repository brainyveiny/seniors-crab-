"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { enterSeniorsApp } from "@/application/services/seniors-session";
import {
  SENIORS_AUTH_INPUT,
  SeniorsAuthShell,
} from "@/presentation/components/templates/seniors/SeniorsAuthShell";

type Invite = { fullName: string; email: string; role: string; schoolName: string };

const ROLE_LABEL: Record<string, string> = {
  student: "Student",
  teacher: "Teacher",
  parent: "Parent",
};

/** First-time activation from a school invitation link (Deliverable C). */
export function SeniorsActivateClient({ token }: { token: string }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [loadError, setLoadError] = useState<string | null>(token ? null : "This activation link is incomplete.");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void fetch(`/api/auth/seniors/activate-invite?token=${encodeURIComponent(token)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as Invite & { error?: string };
        if (cancelled) return;
        if (!res.ok) setLoadError(json.error ?? "This activation link is not valid.");
        else setInvite(json);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not check this link. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const passwordError =
    password.length === 0
      ? "Choose a password."
      : password.trim().length < 8
        ? "Use at least 8 characters."
        : new TextEncoder().encode(password.trim()).length > 72
          ? "Use a password of at most 72 UTF-8 bytes."
          : null;
  const confirmError = confirm !== password ? "Passwords do not match." : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (passwordError || confirmError) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/seniors/activate-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const json = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok || !json.redirectTo) throw new Error(json.error ?? "Activation failed");
      enterSeniorsApp(json.redirectTo, { studentLoginBurst: invite?.role === "student" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Activation failed");
      setSaving(false);
    }
  }

  return (
    <SeniorsAuthShell
      onClose={() => {
        window.location.href = "/seniors";
      }}
      footer={
        <>
          Already activated?{" "}
          <Link href="/seniors/login" className="font-semibold text-[var(--sp-auth-link)] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="mb-6">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-[#111827]">
          Activate your account
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          {invite
            ? `${invite.schoolName} created a ${ROLE_LABEL[invite.role] ?? ""} account for you. Set a password to finish.`
            : "Your school created a Seniors account for you."}
        </p>
      </div>

      {loadError ? (
        <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
          {loadError}
        </div>
      ) : !invite ? (
        <p className="text-sm text-[#6B7280]">Checking your invitation…</p>
      ) : (
        <form noValidate onSubmit={submit} className="space-y-4">
          <div className="rounded-xl border border-[#E5E5E5] bg-[#F8F8F6] px-4 py-3 text-sm">
            <p className="font-semibold text-[#111111]">{invite.fullName}</p>
            <p className="text-xs text-[#6B7280]">{invite.email}</p>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-[#374151]">New password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => setTouched(true)}
              className={SENIORS_AUTH_INPUT}
              autoComplete="new-password"
              aria-invalid={Boolean(touched && passwordError)}
            />
            {touched && passwordError ? (
              <span role="alert" className="mt-1.5 block text-xs font-medium text-[#B91C1C]">
                {passwordError}
              </span>
            ) : (
              <span className="mt-1.5 block text-xs text-[#6B7280]">At least 8 characters.</span>
            )}
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#374151]">Confirm password</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={SENIORS_AUTH_INPUT}
              autoComplete="new-password"
              aria-invalid={Boolean(touched && confirmError)}
            />
            {touched && confirmError ? (
              <span role="alert" className="mt-1.5 block text-xs font-medium text-[#B91C1C]">
                {confirmError}
              </span>
            ) : null}
          </label>
          {error ? (
            <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] w-full rounded-lg py-3 text-sm font-semibold text-[var(--sp-auth-on-primary)] hover:brightness-95 disabled:opacity-60"
            style={{ background: "var(--sp-auth-button)" }}
          >
            {saving ? "Activating…" : "Activate and sign in"}
          </button>
        </form>
      )}
    </SeniorsAuthShell>
  );
}
