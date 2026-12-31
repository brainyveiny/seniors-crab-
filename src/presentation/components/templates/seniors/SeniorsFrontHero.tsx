"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { enterSeniorsApp } from "@/application/services/seniors-session";
import type { SeniorsRole } from "@/infrastructure/auth/auth-constants";
import { seniorsTenantPortalPath } from "@/shared/lib/seniors-platform-urls";
import { SeniorsBrandMark } from "@/presentation/components/templates/seniors/SeniorsBrandMark";
import "./seniors-auth-theme.css";

/**
 * First viewport of /seniors — finalised 17B V3: Sky White in light mode,
 * Mono Dark (black/white) in dark mode, following the device setting.
 * Email + password only; backend resolves role/school from the account.
 * No role options, no school code. Discover Seniors content follows below.
 */
export function SeniorsFrontHero() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/seniors/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        redirectTo?: string;
        tenant?: string;
        user?: { role?: SeniorsRole };
      };
      if (!res.ok) throw new Error(data.error ?? "Invalid credentials");
      const role = data.user?.role ?? "student";
      enterSeniorsApp(
        data.redirectTo ??
          (data.tenant ? seniorsTenantPortalPath(data.tenant, role) : "/seniors"),
        { studentLoginBurst: role === "student" },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="sp-auth sp-auth-page sp-front-hero flex min-h-dvh flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pt-6">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <SeniorsBrandMark />
        <nav aria-label="Seniors" className="flex items-center gap-2 sm:gap-3">
          <Link href="/seniors/request-pilot" className="sp-auth-body hidden min-h-[44px] items-center rounded-full px-4 text-sm font-semibold hover:opacity-75 sm:inline-flex">
            For schools
          </Link>
          <Link href="/seniors/login" className="sp-auth-btn inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold">
            Sign in
          </Link>
        </nav>
      </header>

      <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
        <div className="sp-auth-card w-full max-w-[460px] px-6 py-8 text-center sm:px-9 sm:py-10">
          <div className="flex justify-center"><SeniorsBrandMark size="lg" /></div>
          <h1 className="sp-auth-ink mx-auto mt-5 max-w-[16ch] text-[1.75rem] font-bold leading-[1.12] tracking-tight sm:text-[1.9rem]">
            Learn the way your school teaches.
          </h1>
          <p className="sp-auth-muted mx-auto mt-3 text-[15px] leading-relaxed">
            Seniors connects everyday classroom learning with the digital world. From lessons and handwritten assignments to feedback and academic progress, it brings students, teachers, parents and schools together in one familiar academic space.
          </p>

          <form onSubmit={signIn} className="mt-6 space-y-3 text-left">
            <div>
              <label htmlFor="seniors-email" className="sp-auth-ink mb-1.5 block text-sm font-semibold">Email</label>
              <input id="seniors-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" className="sp-auth-input" />
            </div>
            <div>
              <label htmlFor="seniors-password" className="sp-auth-ink mb-1.5 block text-sm font-semibold">Password</label>
              <div className="relative">
                <input id="seniors-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" className="sp-auth-input pr-12" />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="sp-auth-icon-btn absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center">
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="sp-auth-error rounded-xl px-4 py-3 text-sm">{error}</p>}
            <button type="submit" disabled={loading} className="sp-auth-btn flex min-h-[52px] w-full items-center justify-center px-6 py-3.5 text-[15px] font-semibold">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-4 text-sm">
            <Link href="/seniors/login" className="sp-auth-link inline-flex min-h-[44px] items-center font-semibold hover:underline">Forgot password?</Link>
          </p>
          <p className="sp-auth-faint text-[13px] leading-relaxed">
            New school?{" "}
            <Link href="/seniors/request-pilot" className="sp-auth-link font-semibold hover:underline">Request a school pilot</Link>
          </p>
        </div>
      </div>

      <p className="text-center">
        <a href="#seniors-more" className="sp-auth-muted inline-flex min-h-[44px] items-center px-4 text-sm font-medium hover:opacity-75">
          Discover Seniors ↓
        </a>
      </p>
    </section>
  );
}
