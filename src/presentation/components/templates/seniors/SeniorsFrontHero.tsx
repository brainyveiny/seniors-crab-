"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { enterSeniorsApp } from "@/application/services/seniors-session";
import type { SeniorsRole } from "@/infrastructure/auth/auth-constants";
import { seniorsTenantPortalPath } from "@/shared/lib/seniors-platform-urls";
import Image from "next/image";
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
    <section className="sp-auth sp-front-hero">
      <div className="sp-front-brand">
        <Image src="/assets/seniors/seniors-logo.png" alt="" width={38} height={38} className="sp-auth-logo" aria-hidden />
        <span>Seniors.</span>
      </div>
      <h1 className="sp-front-tagline">Learn the way your school teaches.</h1>
      <p className="sp-front-sub">
        Seniors connects everyday classroom learning with the digital world. From lessons and handwritten assignments to feedback and academic progress, it brings students, teachers, parents and schools together in one familiar academic space.
      </p>
      <div className="sp-front-card">
        <h2>Sign in</h2>
        <p className="sp-front-greet">Welcome back.</p>
        <form onSubmit={signIn} className="sp-front-fields">
          <div className="sp-front-field">
            <label htmlFor="seniors-email">Email</label>
            <input id="seniors-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="sp-auth-input" />
          </div>
          <div className="sp-front-field">
            <label htmlFor="seniors-password">Password</label>
            <div className="relative">
              <input id="seniors-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="sp-auth-input pr-12" />
              <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="sp-auth-icon-btn absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center">
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="sp-auth-error rounded-xl px-4 py-3 text-sm">{error}</p>}
        <p className="sp-front-forgot"><Link href="/seniors/login">Forgot password?</Link></p>
        <button type="submit" disabled={loading} className="sp-front-signin">
          {loading ? "Signing in…" : "Sign in"}
        </button>
        <p className="sp-front-pilot">New to Seniors? <Link href="/seniors/request-pilot">Request a school pilot</Link></p>
        </form>
      </div>
      <a href="#seniors-more" className="sp-front-scroll">Discover Seniors<span className="arr" aria-hidden="true">↓</span></a>
    </section>
  );
}
