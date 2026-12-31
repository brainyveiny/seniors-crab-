"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { enterSeniorsApp } from "@/application/services/seniors-session";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import type { SeniorsRole } from "@/infrastructure/auth/auth-constants";
import {
  SENIORS_AUTH_INPUT,
  SeniorsAuthShell,
  type SeniorsAuthSchoolBrand,
} from "@/presentation/components/templates/seniors/SeniorsAuthShell";
import { useTenantServerSiteSnapshot } from "@/presentation/components/tenant/TenantServerSiteProvider";
import { seniorsTenantPortalPath } from "@/shared/lib/seniors-platform-urls";





function safeLoginNext(
  nextParam: string | null,
  role: SeniorsRole,
  tenantSlug: string,
): string | null {
  if (!nextParam || !tenantSlug) return null;
  const trimmed = nextParam.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("..")
  ) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, "https://local.invalid");
    if (parsed.origin !== "https://local.invalid") return null;
    const area = role === "school-admin" ? "school-admin" : role;
    const expectedPrefix = `/${tenantSlug}/${area}/`;
    if (
      parsed.pathname !== `/${tenantSlug}/${area}` &&
      !parsed.pathname.startsWith(expectedPrefix)
    ) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

const INPUT = SENIORS_AUTH_INPUT;

/** Branding of the school whose login page this is, or null on platform pages. */
function useSchoolBrand(ctx: SiteContext | null | undefined): SeniorsAuthSchoolBrand | null {
  const snapshot = useTenantServerSiteSnapshot();
  if (!ctx || !snapshot || snapshot.tenant !== ctx.tenant) return null;
  return {
    name: snapshot.academyName,
    logoUrl: snapshot.logoUrl,
    tagline: snapshot.tagline,
    brandHex: snapshot.brandHex,
  };
}

type Step =
  | "credentials"
  | "forgot-email"
  | "forgot-otp"
  | "forgot-reset";

export function SeniorsRoleLoginPage({
  ctx,
  role,
  platformMode = false,
}: {
  ctx?: SiteContext | null;
  role: SeniorsRole;
  /** Login on /seniors -school resolved from account when needed */
  platformMode?: boolean;
  mode?: "login" | "signup";
}) {
  const searchParams = useSearchParams();
  const homeHref = platformMode || !ctx ? "/seniors" : ctx.sitePath("");
  const school = useSchoolBrand(platformMode ? null : ctx);

  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signInWithPassword() {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      // Email + password only: backend resolves role/school from the
      // account. Tenant is sent only on a school's own site (ctx).
      const tenant = (ctx?.tenant ?? "").trim().toLowerCase();
      const res = await fetch("/api/auth/seniors/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(tenant ? { tenant } : {}),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        redirectTo?: string;
        tenant?: string;
        user?: { role?: SeniorsRole };
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Invalid credentials");
      }
      const resolvedRole = data.user?.role ?? role;
      const resolvedTenant = data.tenant ?? tenant;
      const nextParam = searchParams.get("next");
      const safeNext = safeLoginNext(nextParam, resolvedRole, resolvedTenant);
      enterSeniorsApp(
        safeNext ??
          data.redirectTo ??
          (resolvedTenant
            ? seniorsTenantPortalPath(resolvedTenant, resolvedRole)
            : "/seniors"),
        {
          studentLoginBurst: resolvedRole === "student",
        },
      );
      return;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function requestForgotOtp() {
    setError(null);
    setSuccess(null);
    setLoading(true);
    setDevOtp(null);
    try {
      const res = await fetch("/api/auth/seniors/forgot-password/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { error?: string; devOtp?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to send OTP");
      if (data.devOtp) setDevOtp(data.devOtp);
      setStep("forgot-otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  }

  async function verifyForgotOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/seniors/forgot-password/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Invalid OTP");
      setStep("forgot-reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid OTP");
    } finally {
      setLoading(false);
    }
  }

  async function submitForgotReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/seniors/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPassword,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to reset password");
      }
      setSuccess(data.message ?? "Password updated. You can sign in now.");
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOtp("");
      setStep("credentials");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password");
    } finally {
      setLoading(false);
    }
  }

  const stepTitle =
    step === "credentials"
      ? "Sign in"
      : step === "forgot-email"
        ? "Forgot password"
        : step === "forgot-otp"
          ? "Enter reset code"
          : "Set new password";

  const stepSubtitle =
    step === "credentials"
      ? "Enter your email and password to sign in."
      : step === "forgot-email"
        ? "Enter your account email -we will send a reset code."
        : step === "forgot-otp"
          ? `Code sent to ${email}`
          : "Choose a new password for your account.";

  const backButton =
    step !== "credentials" ? (
      <button
        type="button"
        onClick={() => {
          setError(null);
          if (step === "forgot-email") setStep("credentials");
          else if (step === "forgot-otp") setStep("forgot-email");
          else if (step === "forgot-reset") setStep("forgot-otp");
        }}
        className="text-sm font-semibold sp-auth-muted hover:sp-auth-ink"
      >
        ← Back
      </button>
    ) : null;

  return (
    <SeniorsAuthShell
      school={school}
      intro={platformMode}
      onClose={() => {
        window.location.href = homeHref;
      }}
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href="/seniors/signup" className="font-semibold text-[var(--sp-auth-link)] hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      {backButton}
      <div className="mb-6 mt-2">
        <h1 className="text-2xl font-bold tracking-tight sp-auth-ink">{stepTitle}</h1>
        <p className="mt-2 text-sm sp-auth-muted">{stepSubtitle}</p>
      </div>
      <div>

          {step === "credentials" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void signInWithPassword();
              }}
              className="mt-6 space-y-4"
            >
              {success ? (
                <p className="rounded-lg border sp-auth-success px-3 py-2 text-sm">
                  {success}
                </p>
              ) : null}
              <label className="block text-sm">
                <span className="font-medium sp-auth-body">Email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT}
                  autoComplete="username"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium sp-auth-body">Password</span>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${INPUT} pr-10`}
                    autoComplete="current-password"
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 sp-auth-faint hover:sp-auth-body"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>
              <div className="flex justify-end">
                <button
                  type="button"
                  className="text-sm font-semibold text-[var(--sp-auth-link)] hover:underline"
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    setOtp("");
                    setDevOtp(null);
                    setStep("forgot-email");
                  }}
                >
                  Forgot password?
                </button>
              </div>
              {error ? <ErrorText message={error} /> : null}
              <button
                type="submit"
                disabled={
                  loading ||
                  !email.trim() ||
                  password.length < 6
                }
                className="sp-auth-btn min-h-[48px] w-full py-3 text-[15px] font-semibold"
              >
                {loading ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : null}

          {step === "forgot-email" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void requestForgotOtp();
              }}
              className="mt-6 space-y-4"
            >
              <label className="block text-sm">
                <span className="font-medium sp-auth-body">Email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT}
                  autoComplete="username"
                />
              </label>
              {error ? <ErrorText message={error} /> : null}
              <button
                type="submit"
                disabled={loading || !email.trim()}
                className="sp-auth-btn min-h-[48px] w-full py-3 text-[15px] font-semibold"
              >
                {loading ? "Sending code…" : "Send reset code"}
              </button>
            </form>
          ) : null}

          {step === "forgot-otp" ? (
            <form onSubmit={verifyForgotOtp} className="mt-6 space-y-4">
              {devOtp ? (
                <p className="rounded-lg border sp-auth-success px-3 py-2 text-sm">
                  Dev OTP: <strong className="tracking-widest">{devOtp}</strong>
                </p>
              ) : null}
              <label className="block text-sm">
                <span className="font-medium sp-auth-body">OTP</span>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className={INPUT}
                  autoComplete="one-time-code"
                />
              </label>
              {error ? <ErrorText message={error} /> : null}
              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="sp-auth-btn min-h-[48px] w-full py-3 text-[15px] font-semibold"
              >
                {loading ? "Verifying…" : "Verify code"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void requestForgotOtp()}
                className="w-full text-center text-sm font-semibold text-[var(--sp-auth-link)]"
              >
                Resend code
              </button>
            </form>
          ) : null}

          {step === "forgot-reset" ? (
            <form onSubmit={submitForgotReset} className="mt-6 space-y-4">
              <label className="block text-sm">
                <span className="font-medium sp-auth-body">New password</span>
                <div className="relative">
                  <input
                    required
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={`${INPUT} pr-10`}
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 sp-auth-faint hover:sp-auth-body"
                    aria-label={showNewPassword ? "Hide password" : "Show password"}
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>
              <label className="block text-sm">
                <span className="font-medium sp-auth-body">Confirm password</span>
                <div className="relative">
                  <input
                    required
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`${INPUT} pr-10`}
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 sp-auth-faint hover:sp-auth-body"
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>
              <p className="text-xs">Use at least 8 characters, up to 72 UTF-8 bytes.</p>
              {error ? <ErrorText message={error} /> : null}
              <button
                type="submit"
                disabled={loading || newPassword.trim().length < 8 || confirmPassword.trim().length < 8}
                className="sp-auth-btn min-h-[48px] w-full py-3 text-[15px] font-semibold"
              >
                {loading ? "Updating…" : "Update password"}
              </button>
            </form>
          ) : null}

      </div>
    </SeniorsAuthShell>
  );
}

function ErrorText({ message }: { message: string }) {
  return (
    <p className="rounded-lg border sp-auth-error px-3 py-2 text-sm">
      {message}
    </p>
  );
}

export function SeniorsLoginHub({ ctx }: { ctx?: SiteContext | null }) {
  return <SeniorsRoleLoginPage ctx={ctx} role="student" />;
}
