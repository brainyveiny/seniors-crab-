"use client";

import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { saRequest } from "./super-admin-api";
import {
  SA_BTN_DANGER,
  SA_BTN_PRIMARY,
  SA_BTN_SECONDARY,
  SA_INPUT,
  SA_LABEL,
  SaCard,
  SaNotice,
} from "./SuperAdminUi";

type MfaStatus = {
  mfaEnabled: boolean;
  mfaEnrolledAt: string | null;
  recoveryCodesRemaining: number;
  hasPendingEnrollment: boolean;
};

type EnrollPayload = {
  secret: string;
  otpauthUri: string;
  qrSvg: string;
};

export function SuperAdminMfaCard() {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [enrollData, setEnrollData] = useState<EnrollPayload | null>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [disableForm, setDisableForm] = useState({ currentPassword: "", code: "" });
  const [showDisable, setShowDisable] = useState(false);

  async function refreshStatus() {
    try {
      const data = await saRequest<MfaStatus>("/api/seniors/super-admin/account/mfa");
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load MFA status");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  async function startEnroll() {
    setBusy(true);
    setError("");
    setNotice("");
    setRecoveryCodes(null);
    try {
      const data = await saRequest<EnrollPayload>("/api/seniors/super-admin/account/mfa/enroll", {
        method: "POST",
      });
      setEnrollData(data);
      setConfirmCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start MFA enrollment");
    } finally {
      setBusy(false);
    }
  }

  async function confirmEnroll(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await saRequest<{ recoveryCodes: string[] }>(
        "/api/seniors/super-admin/account/mfa/confirm",
        { method: "POST", body: { code: confirmCode.trim() } },
      );
      setEnrollData(null);
      setConfirmCode("");
      setRecoveryCodes(data.recoveryCodes);
      setNotice("Two-factor authentication is now active. Save your recovery codes below.");
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function disableMfa(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saRequest("/api/seniors/super-admin/account/mfa/disable", {
        method: "POST",
        body: disableForm,
      });
      setDisableForm({ currentPassword: "", code: "" });
      setShowDisable(false);
      setRecoveryCodes(null);
      setNotice("MFA disabled and other active sessions revoked.");
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disable MFA");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SaCard
      title="Two-factor authentication (TOTP)"
      description="Individual super-admin accounts only — do not share this account or authenticator secret."
      className="md:col-span-2"
      action={
        status ? (
          status.mfaEnabled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" /> Enabled
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
              <ShieldOff className="h-3.5 w-3.5" /> Not enrolled
            </span>
          )
        ) : null
      }
    >
      <div className="space-y-4">
        {error ? <SaNotice tone="error">{error}</SaNotice> : null}
        {notice ? <SaNotice tone="success">{notice}</SaNotice> : null}

        {loading ? (
          <p className="text-sm text-neutral-500">Loading MFA status…</p>
        ) : null}

        {!loading && status && !status.mfaEnabled && !enrollData ? (
          <div className="space-y-3">
            <p className="text-sm text-neutral-600">
              Enroll an authenticator app (Google Authenticator, 1Password, Authy) to protect sign-in,
              school impersonation, and school suspension with a 6-digit TOTP code.
            </p>
            <button
              type="button"
              className={SA_BTN_PRIMARY}
              disabled={busy}
              onClick={() => void startEnroll()}
            >
              <KeyRound className="h-4 w-4" />
              {busy ? "Generating…" : "Set up authenticator app"}
            </button>
          </div>
        ) : null}

        {enrollData ? (
          <div className="grid gap-6 md:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center rounded-lg border border-neutral-200 bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(enrollData.qrSvg)}`}
                alt="QR code for authenticator setup"
                width={192}
                height={192}
              />
              <span className="mt-2 text-xs text-neutral-500">Scan with authenticator app</span>
            </div>
            <div className="space-y-4">
              <div>
                <p className={SA_LABEL}>Or enter this secret manually</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="break-all rounded bg-neutral-100 px-2.5 py-1.5 text-xs font-semibold text-neutral-900">
                    {enrollData.secret}
                  </code>
                  <button
                    type="button"
                    className={SA_BTN_SECONDARY}
                    onClick={() => {
                      void navigator.clipboard.writeText(enrollData.secret);
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 1500);
                    }}
                  >
                    {copiedSecret ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    {copiedSecret ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <form onSubmit={confirmEnroll} className="space-y-3">
                <label className="block">
                  <span className={SA_LABEL}>Enter 6-digit code to activate</span>
                  <input
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    pattern="\d{6}"
                    placeholder="123456"
                    className={SA_INPUT}
                    value={confirmCode}
                    onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className={SA_BTN_PRIMARY} disabled={busy || confirmCode.length !== 6}>
                    {busy ? "Verifying…" : "Verify and activate MFA"}
                  </button>
                  <button
                    type="button"
                    className={SA_BTN_SECONDARY}
                    disabled={busy}
                    onClick={() => setEnrollData(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : null}

        {recoveryCodes ? (
          <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-amber-900">
                Single-use recovery codes (shown once)
              </p>
              <button
                type="button"
                className={SA_BTN_SECONDARY}
                onClick={() => {
                  void navigator.clipboard.writeText(recoveryCodes.join("\n"));
                  setCopiedCodes(true);
                  setTimeout(() => setCopiedCodes(false), 1500);
                }}
              >
                {copiedCodes ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copiedCodes ? "Copied" : "Copy all"}
              </button>
            </div>
            <p className="text-xs text-amber-800">
              Store these in your password manager. Each code works once for login or MFA removal if you lose your device.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {recoveryCodes.map((code) => (
                <code
                  key={code}
                  className="rounded border border-amber-200 bg-white px-2 py-1 text-center text-xs font-semibold text-neutral-900"
                >
                  {code}
                </code>
              ))}
            </div>
          </div>
        ) : null}

        {!loading && status && status.mfaEnabled ? (
          <div className="space-y-3">
            <p className="text-sm text-neutral-600">
              Recovery codes remaining:{" "}
              <strong className="text-neutral-900">{status.recoveryCodesRemaining}</strong>.
              Impersonation and school suspension require a fresh authenticator code.
            </p>
            {!showDisable ? (
              <button
                type="button"
                className={SA_BTN_SECONDARY}
                onClick={() => setShowDisable(true)}
              >
                Disable MFA
              </button>
            ) : (
              <form onSubmit={disableMfa} className="max-w-md space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4">
                <label className="block">
                  <span className={SA_LABEL}>Current password</span>
                  <input
                    required
                    type="password"
                    autoComplete="current-password"
                    className={SA_INPUT}
                    value={disableForm.currentPassword}
                    onChange={(e) => setDisableForm({ ...disableForm, currentPassword: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className={SA_LABEL}>Authenticator or recovery code</span>
                  <input
                    required
                    autoComplete="one-time-code"
                    className={SA_INPUT}
                    value={disableForm.code}
                    onChange={(e) => setDisableForm({ ...disableForm, code: e.target.value })}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className={SA_BTN_DANGER} disabled={busy}>
                    {busy ? "Disabling…" : "Disable MFA & revoke other sessions"}
                  </button>
                  <button
                    type="button"
                    className={SA_BTN_SECONDARY}
                    disabled={busy}
                    onClick={() => setShowDisable(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </div>
    </SaCard>
  );
}
