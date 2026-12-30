import Link from "next/link";
import { SeniorsBrandMark } from "@/presentation/components/templates/seniors/SeniorsBrandMark";
import "./seniors-auth-theme.css";

const ROLE_LINKS = [
  { label: "Student", href: "/seniors/login/student" },
  { label: "Teacher", href: "/seniors/login/teacher" },
  { label: "Parent", href: "/seniors/login/parent" },
  { label: "School", href: "/seniors/login/school" },
] as const;

/**
 * First viewport of /seniors — chosen design: Sky White in light mode,
 * Mono Dark Card in dark mode, following the device setting.
 * Basic information, then directly login. Marketing content follows below.
 */
export function SeniorsFrontHero() {
  return (
    <section className="sp-auth sp-auth-page flex min-h-dvh flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 sm:px-8">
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

      <div className="flex flex-1 items-center justify-center py-10">
        <div className="sp-auth-card w-full max-w-[460px] px-6 py-9 text-center sm:px-9 sm:py-11">
          <div className="flex justify-center">
            <SeniorsBrandMark size="lg" />
          </div>
          <h1 className="sp-auth-ink mt-6 text-[1.9rem] font-bold leading-[1.1] tracking-tight">
            Your school, exactly as it teaches.
          </h1>
          <p className="sp-auth-muted mx-auto mt-3 max-w-[36ch] text-[15px] leading-relaxed">
            Curriculum, classes, homework and progress — aligned to how your
            school teaches.
          </p>

          <div
            className="mt-7 flex flex-wrap justify-center gap-1.5"
            role="group"
            aria-label="Sign in as"
          >
            {ROLE_LINKS.map((role) => (
              <Link
                key={role.href}
                href={role.href}
                className="sp-auth-chip inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-semibold transition hover:opacity-80 sm:min-h-[38px]"
              >
                {role.label}
              </Link>
            ))}
          </div>

          <Link
            href="/seniors/login"
            className="sp-auth-btn mt-5 flex min-h-[48px] w-full items-center justify-center py-3.5 text-[15px] font-semibold"
          >
            Sign in
          </Link>

          <p className="sp-auth-faint mt-6 text-[13px]">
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
