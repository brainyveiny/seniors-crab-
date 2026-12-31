import Link from "next/link";
import { SeniorsBrandMark } from "@/presentation/components/templates/seniors/SeniorsBrandMark";
import "./seniors-auth-theme.css";

/**
 * First viewport of /seniors — chosen design: Sky White in light mode,
 * Mono Dark Card in dark mode, following the device setting.
 * Basic information, then directly login. Marketing content follows below.
 */
export function SeniorsFrontHero() {
  return (
    <section className="sp-auth sp-auth-page flex min-h-dvh flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pt-6">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <SeniorsBrandMark />
        <nav aria-label="Seniors" className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/seniors/request-pilot"
            className="sp-auth-body hidden min-h-[44px] items-center rounded-full px-4 text-sm font-semibold hover:opacity-75 sm:inline-flex"
          >
            For schools
          </Link>
          <Link
            href="/seniors/login"
            className="sp-auth-btn inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
        <div className="sp-auth-card w-full max-w-[460px] px-6 py-8 text-center sm:px-9 sm:py-10">
          <div className="flex justify-center">
            <SeniorsBrandMark size="lg" />
          </div>
          <h1 className="sp-auth-ink mx-auto mt-5 max-w-[16ch] text-[1.75rem] font-bold leading-[1.12] tracking-tight sm:text-[1.9rem]">
            Learn the way your school teaches.
          </h1>
          <p className="sp-auth-muted mx-auto mt-2.5 max-w-[36ch] text-[15px] leading-relaxed">
            Curriculum, classes, homework and progress — aligned to how your
            school teaches.
          </p>


          <Link
            href="/seniors/login"
            className="sp-auth-btn mt-6 flex min-h-[48px] w-full items-center justify-center px-6 py-3.5 text-[15px] font-semibold"
          >
            Sign in
          </Link>

          <p className="sp-auth-faint mt-5 text-[13px] leading-relaxed">
            New school?{" "}
            <Link
              href="/seniors/request-pilot"
              className="sp-auth-link font-semibold hover:underline"
            >
              Request a school pilot
            </Link>
          </p>
        </div>
      </div>

      <p className="text-center">
        <a
          href="#seniors-more"
          className="sp-auth-muted inline-flex min-h-[44px] items-center px-4 text-sm font-medium hover:opacity-75"
        >
          Discover Seniors ↓
        </a>
      </p>
    </section>
  );
}
