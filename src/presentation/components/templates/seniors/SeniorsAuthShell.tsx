"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { SeniorsBrandMark } from "@/presentation/components/templates/seniors/SeniorsBrandMark";
import { onBrandColor, seniorsBrandCssVars } from "@/shared/lib/seniors-brand";
import { cn } from "@/shared/lib/utils";
import mobileStyles from "./shared/student-portal-surface.module.css";
import "./seniors-auth-theme.css";

/** Platform accent (Sky White light / Mono Dark dark share the brand blue). */
export const SENIORS_AUTH_PRIMARY = "#2563EB";

/** Kept for existing imports; the chosen design uses a flat button, no gradient. */
export const SENIORS_AUTH_GRADIENT = SENIORS_AUTH_PRIMARY;

export const SENIORS_AUTH_INPUT = "sp-auth-input";

/** School branding shown on tenant login pages (set by the super admin). */
export type SeniorsAuthSchoolBrand = {
  name: string;
  logoUrl: string;
  tagline: string;
  brandHex: string;
};

/**
 * School brand vars for both themes. The CSS theme file picks the readable
 * variants per device setting; platform pages need no inline vars at all.
 */
function schoolThemeStyle(school: SeniorsAuthSchoolBrand): CSSProperties {
  const light = seniorsBrandCssVars(school.brandHex, false) as Record<string, string>;
  const dark = seniorsBrandCssVars(school.brandHex, true) as Record<string, string>;
  return {
    ...light,
    "--sp-brand-text-dark": dark["--sp-brand-text"],
    "--sp-brand-soft-dark": dark["--sp-brand-soft"],
    "--sp-brand-soft-2-dark": dark["--sp-brand-soft-2"],
    "--sp-brand-border-dark": dark["--sp-brand-border"],
    "--sp-brand-hover-dark": dark["--sp-brand-hover"],
  } as CSSProperties;
}

function SchoolMark({ school }: { school: SeniorsAuthSchoolBrand }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {school.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={school.logoUrl}
          alt=""
          className="sp-auth-border h-10 w-10 shrink-0 rounded-xl border bg-white object-contain p-1"
        />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--sp-brand)] text-base font-bold text-[var(--sp-on-brand)]">
          {school.name.trim().charAt(0).toUpperCase() || "S"}
        </span>
      )}
      <div className="min-w-0">
        <p className="sp-auth-ink truncate text-sm font-bold">{school.name}</p>
        <p className="sp-auth-faint text-[11px] font-medium">Powered by Seniors</p>
      </div>
    </div>
  );
}

/**
 * Chosen front/login shell (Sky White in light, Mono Dark Card in dark,
 * following the device setting). One centred floating card, identical
 * geometry in both themes; only CSS tokens flip. See seniors-auth-theme.css.
 */
export function SeniorsAuthShell({
  children,
  footer,
  headerAction,
  onClose,
  wide = false,
  variant = "page",
  className,
  school,
  intro = false,
  accentHex,
}: {
  children: ReactNode;
  footer?: ReactNode;
  headerAction?: ReactNode;
  onClose?: () => void;
  wide?: boolean;
  variant?: "page" | "embedded";
  className?: string;
  school?: SeniorsAuthSchoolBrand | null;
  /** Show the platform headline + basic-info line inside the card. */
  intro?: boolean;
  /** Tenant accent when no full school brand object is available (drawer). */
  accentHex?: string;
}) {
  const rootStyle: CSSProperties | undefined = school
    ? schoolThemeStyle(school)
    : accentHex
      ? ({
          "--sp-auth-accent": accentHex,
          "--sp-auth-link": accentHex,
          "--sp-auth-primary": accentHex,
          "--sp-auth-on-primary": onBrandColor(accentHex),
          "--sp-auth-button": accentHex,
          "--sp-auth-button-hover": accentHex,
          "--sp-auth-on-button": onBrandColor(accentHex),
        } as CSSProperties)
      : undefined;
  const card = (
    <div
      className={cn(
        "sp-auth-card flex w-full flex-col overflow-hidden",
        mobileStyles.authRoot,
        wide ? "max-w-[560px]" : "max-w-[460px]",
        variant === "embedded" && "max-h-[min(92dvh,760px)]",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-6 pt-6 sm:px-9 sm:pt-8">
        {school ? <SchoolMark school={school} /> : <SeniorsBrandMark size="sm" />}
        <div className="flex shrink-0 items-center gap-2">
          {headerAction}
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="sp-auth-icon-btn flex h-11 w-11 items-center justify-center rounded-full transition sm:h-9 sm:w-9"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>

      {intro && !school ? (
        <div className="shrink-0 px-6 pt-5 text-center sm:px-9">
          <h1 className="sp-auth-ink mx-auto max-w-[16ch] text-[1.65rem] font-bold leading-[1.12] tracking-tight">
            Learn the way your school teaches.
          </h1>
          <p className="sp-auth-muted mx-auto mt-2.5 max-w-[34ch] text-sm leading-relaxed">
            Curriculum, classes, homework and progress — aligned to how your
            school teaches.
          </p>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5 sm:px-9 sm:pb-8">
        {children}
      </div>

      {footer ? (
        <div className="sp-auth-divider sp-auth-muted shrink-0 border-t px-6 py-4 text-center text-sm sm:px-9">
          {footer}
        </div>
      ) : null}

      {!school ? (
        <p className="sp-auth-faint shrink-0 px-6 pb-6 pt-1 text-center text-[13px] leading-relaxed sm:px-9">
          New school?{" "}
          <Link href="/seniors/request-pilot" className="sp-auth-link font-semibold hover:underline">
            Request a school pilot
          </Link>
        </p>
      ) : null}
    </div>
  );

  if (variant === "embedded") {
    return (
      <div
        className={cn("sp-auth relative z-10 flex w-full justify-center", className)}
        data-school={school ? "true" : undefined}
        style={rootStyle}
      >
        {card}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "sp-auth sp-auth-page flex min-h-dvh items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-8",
        className,
      )}
      data-school={school ? "true" : undefined}
      style={rootStyle}
    >
      {card}
    </div>
  );
}
