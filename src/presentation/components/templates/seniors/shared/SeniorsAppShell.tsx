"use client";

import Link, { useLinkStatus } from "next/link";
import styles from "./student-portal-surface.module.css";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  FileText,
  GraduationCap,
  Home,
  Inbox,
  LogOut,
  Menu,
  Megaphone,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  User,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import { TenantSiteLogo } from "@/presentation/components/website/shared/TenantSiteLogo";
import { cn } from "@/shared/lib/utils";
import {
  DEFAULT_COLLAPSED_SECTIONS,
  SENIORS_BLUE,
  SENIORS_PARENT_NAV,
  SENIORS_SCHOOL_ADMIN_NAV,
  SENIORS_STUDENT_NAV,
  SENIORS_TEACHER_NAV,
  getNavItemAccent,
  groupNavBySection,
  type SeniorsParentNavId,
  type SeniorsSchoolAdminNavId,
  type SeniorsStudentNavId,
  type SeniorsTeacherNavId,
} from "./seniors-nav";
import {
  logoutSeniorsRoleAndGoHome,
} from "@/application/services/seniors-session";
import { clearSeniorsPortalCache } from "./useSeniorsCachedJson";
import type { SeniorsRole } from "@/infrastructure/auth/auth-constants";
import {
  SeniorsConfirmProvider,
  useSeniorsConfirm,
} from "@/presentation/components/templates/seniors/shared/SeniorsConfirmProvider";
import { SeniorsHeaderActions } from "@/presentation/components/templates/seniors/shared/SeniorsHeaderActions";
import { useSchoolAdminEnquiryCount } from "@/presentation/components/templates/seniors/shared/useSchoolAdminEnquiryCount";
import { useStudentAnnouncementUnreadCount } from "@/presentation/components/templates/seniors/shared/useStudentAnnouncementUnreadCount";
import {
  portalNavPrefetchUrl,
  prefetchSeniorsJsonUrl,
} from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import { prefetchTeacherViews } from "@/presentation/components/templates/seniors/shared/useTeacherPortalData";
import {
  SeniorsThemeProvider,
  useSeniorsTheme,
} from "@/presentation/components/templates/seniors/shared/SeniorsTheme";
import {
  getCachedProfile,
  loadProfile,
} from "@/presentation/components/templates/seniors/shared/seniors-profile-cache";
import { StudentFloatingStudyDock } from "@/presentation/components/templates/seniors/student/StudentFloatingStudyDock";

type PortalRole = "student" | "teacher" | "parent" | "school-admin";

const SIDEBAR_COLLAPSED_KEY = "seniors-sidebar-collapsed";

const ICONS = {
  home: Home,
  book: BookOpen,
  calendar: Calendar,
  building: Building2,
  chart: BarChart3,
  file: FileText,
  clipboard: ClipboardList,
  quiz: ClipboardList,
  megaphone: Megaphone,
  inbox: Inbox,
  users: Users,
  user: User,
  graduation: GraduationCap,
  settings: Settings,
  sparkles: Sparkles,
  trophy: Trophy,
} as const;

const ROLE_LABELS: Record<PortalRole, string> = {
  student: "Student",
  teacher: "Teacher",
  parent: "Parent",
  "school-admin": "School Admin",
};

function getNav(role: PortalRole) {
  switch (role) {
    case "student":
      return SENIORS_STUDENT_NAV;
    case "teacher":
      return SENIORS_TEACHER_NAV;
    case "parent":
      return SENIORS_PARENT_NAV;
    case "school-admin":
      return SENIORS_SCHOOL_ADMIN_NAV;
  }
}

function navHref(ctx: SiteContext, segment: string) {
  return ctx.sitePath(segment);
}

function StudentNavPending({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span role="status" className="sr-only">
      Opening {label}
    </span>
  );
}

function SeniorsAppShellInner({
  ctx,
  role,
  activeNav,
  title,
  subtitle,
  headerExtra,
  children,
  onLogout,
  hideTopBar = false,
  messagesEnabled = false,
}: {
  ctx: SiteContext;
  role: PortalRole;
  activeNav: string;
  title?: string;
  subtitle?: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  onLogout?: () => void | Promise<void>;
  hideTopBar?: boolean;
  messagesEnabled?: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const navCollapsed = sidebarCollapsed && !mobileOpen;
  const mobileTrigger = useRef<HTMLButtonElement | null>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    drawerClose.current?.focus();
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (desktop.matches) setMobileOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    desktop.addEventListener("change", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      desktop.removeEventListener("change", onResize);
      window.removeEventListener("keydown", onKey);
      if (!desktop.matches) mobileTrigger.current?.focus();
    };
  }, [mobileOpen]);
  const { isDark, toggleTheme } = useSeniorsTheme();
  const { confirm } = useSeniorsConfirm();

  useEffect(() => {
    try {
      setSidebarCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }
  const nav = messagesEnabled && role !== "school-admin" ? [...getNav(role),{id:"messages",label:"Messages",href:role+"/messages",icon:"inbox",section:"main" as const}] : getNav(role);
  const [navSearch, setNavSearch] = useState("");
  const filteredNav = navSearch.trim()
    ? nav.filter((item) => item.label.toLowerCase().includes(navSearch.trim().toLowerCase()))
    : nav;
  const navSections = groupNavBySection(filteredNav);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  function isSectionExpanded(sectionKey: string, items: (typeof nav)) {
    if (sectionKey in openSections) return openSections[sectionKey];
    const hasActive = items.some((item) => {
      const href = navHref(ctx, item.href);
      return activeNav === item.id || pathname === href || pathname.startsWith(`${href}/`);
    });
    if (hasActive) return true;
    return !DEFAULT_COLLAPSED_SECTIONS.has(sectionKey as never);
  }

  function toggleSection(sectionKey: string, currentlyExpanded: boolean) {
    setOpenSections((prev) => ({ ...prev, [sectionKey]: !currentlyExpanded }));
  }
  const accent = ctx.brandHex || SENIORS_BLUE;
  const enquiryCount = useSchoolAdminEnquiryCount(ctx.tenant, role === "school-admin");
  const announcementCount = useStudentAnnouncementUnreadCount(
    ctx.tenant,
    role === "student",
  );

  const cachedProfile = getCachedProfile(ctx.tenant, role);
  const [profileName, setProfileName] = useState(cachedProfile?.fullName?.trim() || "");
  const [profileRole, setProfileRole] = useState(cachedProfile?.roleLabel || ROLE_LABELS[role]);

  useEffect(() => {
    const warm = getCachedProfile(ctx.tenant, role);
    if (warm?.fullName?.trim()) setProfileName(warm.fullName.trim());
    if (warm?.roleLabel) setProfileRole(warm.roleLabel);
    let cancelled = false;
    void loadProfile(ctx.tenant, role)
      .then((profile) => {
        if (cancelled) return;
        if (profile.fullName?.trim()) setProfileName(profile.fullName.trim());
        if (profile.roleLabel) setProfileRole(profile.roleLabel);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, role]);

  function warmNav(navId: string) {
    if (!ctx.tenant) return;
    if (role === "teacher") {
      const views = new Set([
        "dashboard",
        "content",
        "assignments",
        "quizzes",
        "classwork",
        "attendance",
        "announcements",
        "students",
      ]);
      if (views.has(navId)) {
        prefetchTeacherViews(ctx.tenant, [
          navId as
          | "dashboard"
          | "content"
          | "assignments"
          | "quizzes"
          | "classwork"
          | "attendance"
          | "announcements"
          | "students",
        ]);
      }
      return;
    }
    const url = portalNavPrefetchUrl(ctx.tenant, role, navId);
    if (url) prefetchSeniorsJsonUrl(url);
  }

  function renderNavItem(item: (typeof nav)[number]) {
    const Icon = ICONS[item.icon as keyof typeof ICONS] ?? Home;
    const href = navHref(ctx, item.href);
    const active = activeNav === item.id || pathname === href || pathname.startsWith(`${href}/`);
    const itemAccent = getNavItemAccent(item.id, accent);
    const unreadEnquiry = item.id === "enquiries" && enquiryCount > 0;
    const unreadAnnouncements = item.id === "school" && announcementCount > 0;
    const unread = unreadEnquiry || unreadAnnouncements;
    const unreadBadgeCount = unreadEnquiry ? enquiryCount : announcementCount;
    const unreadAria = unreadEnquiry
      ? `${enquiryCount} pending enquiries`
      : `${announcementCount} unread announcements`;

    const activeRowStyle: React.CSSProperties | undefined = active && !navCollapsed
      ? {
        backgroundColor: `color-mix(in srgb, ${itemAccent} 7%, transparent)`,
      }
      : undefined;

    const iconBadgeStyle: React.CSSProperties | undefined = active
      ? {
        backgroundColor: `color-mix(in srgb, ${itemAccent} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${itemAccent} 48%, transparent)`,
        color: itemAccent,
      }
      : undefined;

    return (
      <Link
        key={item.id}
        href={href}
        prefetch={item.id === "messages" ? false : role === "student" ? null : true}
        onNavigate={(event) => {
          // CSP belongs to the original document. A client-side transition
          // would keep the non-WASM policy and block encrypted messaging.
          if (item.id === "messages" && !active) {
            event.preventDefault();
            window.location.assign(href);
            return;
          }
          setMobileOpen(false);
          if (role === "student" && !active) warmNav(item.id);
        }}
        aria-current={active ? "page" : undefined}
        onMouseEnter={() => warmNav(item.id)}
        onTouchStart={() => warmNav(item.id)}
        onFocus={() => warmNav(item.id)}
        title={navCollapsed ? item.label : undefined}
        style={activeRowStyle}
        className={cn(
          "group relative flex items-center gap-2.5 rounded-xl text-[13.5px] font-medium no-underline hover:no-underline focus:no-underline transition-colors duration-150",
          navCollapsed ? "justify-center px-1.5 py-1" : "px-2 py-1",
          role === "student" && "min-h-11 lg:min-h-0",
          active
            ? "font-semibold text-[var(--sp-text-strong)]"
            : unread
              ? "sp-text-strong font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              : "sp-muted hover:bg-black/[0.04] hover:text-[var(--sp-text-strong)] dark:hover:bg-white/[0.06]",
        )}
      >
        <span
          style={iconBadgeStyle}
          className={cn(
            "relative flex shrink-0 items-center justify-center rounded-[10px] border transition-colors duration-150",
            navCollapsed ? "h-9 w-9" : "h-8 w-8",
            active
              ? ""
              : "border-transparent",
          )}
        >
          <Icon
            className="h-[17px] w-[17px] shrink-0"
            strokeWidth={active || unread ? 2.15 : 1.7}
          />
          {navCollapsed && unread ? (
            <span
              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-[var(--sp-shell)]"
              style={{ backgroundColor: itemAccent }}
              aria-label={unreadAria}
            />
          ) : null}
        </span>
        {role === "student" ? <StudentNavPending label={item.label} /> : null}
        {!navCollapsed ? (
          <>
            <span className={cn("min-w-0 flex-1 truncate", (active || unread) && "font-semibold")}>
              {item.label}
            </span>
            {unread ? (
              <span
                className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none text-white"
                style={{ backgroundColor: itemAccent }}
                aria-label={unreadAria}
              >
                {unreadBadgeCount > 99 ? "99+" : unreadBadgeCount}
              </span>
            ) : null}
          </>
        ) : null}
      </Link>
    );
  }

  const sidebar = (
    <aside
      className={cn(
        "relative z-20 flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-[var(--sp-border)]/70 transition-[width] duration-200 ease-out",
        mobileOpen ? "w-full" : navCollapsed ? "w-[4.25rem]" : "w-[16rem]",
      )}
      style={{ backgroundColor: "var(--sp-shell)" }}
    >
      {/* Logo header + Collapse toggle + Quick search */}
      <div
        className={cn(
          "shrink-0 border-b border-[var(--sp-border)]/60 px-3 pb-3 pt-3.5",
          navCollapsed ? "flex flex-col items-center gap-2.5" : "space-y-3",
        )}
      >
        <div
          className={cn(
            "flex w-full items-center gap-2",
            navCollapsed ? "justify-center" : "justify-between",
          )}
        >
          <Link
            href={ctx.sitePath()}
            className={cn(
              "flex min-w-0 items-center gap-2.5 no-underline hover:no-underline",
              navCollapsed && "justify-center",
            )}
            title={navCollapsed ? ctx.academyName || "Seniors" : undefined}
          >
            {ctx.logoUrl ? (
              <TenantSiteLogo
                logoUrl={ctx.logoUrl}
                academyName={ctx.academyName}
                imageClassName="h-8 w-8 shrink-0 rounded-lg object-contain"
              />
            ) : (
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
                style={{
                  backgroundColor: accent,
                  color: "var(--sp-on-brand, #ffffff)",
                }}
                aria-hidden
              >
                {(ctx.academyName.trim()[0] || "S").toUpperCase()}
              </span>
            )}
            {!navCollapsed ? (
              <span className="sp-text-strong line-clamp-2 text-[14px] font-semibold leading-snug tracking-tight">
                {ctx.academyName || "Seniors"}
              </span>
            ) : null}
          </Link>
          {!navCollapsed ? (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden shrink-0 rounded-lg p-1 text-[var(--sp-muted)] transition hover:bg-black/[0.04] hover:text-[var(--sp-text-strong)] dark:hover:bg-white/[0.06] lg:inline-flex"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        {navCollapsed ? (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[var(--sp-border)]/70 text-[var(--sp-muted)] transition hover:bg-black/[0.04] hover:text-[var(--sp-text-strong)] dark:hover:bg-white/[0.06] lg:inline-flex"
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sp-muted)]" />
            <input
              type="search"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search"
              aria-label="Search sidebar menu"
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] py-1.5 pl-8 pr-2.5 text-[13px] text-[var(--sp-text-strong)] placeholder:text-[var(--sp-muted)] focus:border-[var(--sp-border)] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Nav sections */}
      <nav className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3">
        {navSections.map((section, sectionIndex) => {
          const isMain = section.section === "main";
          const expanded = isMain || isSectionExpanded(section.section, section.items);
          return (
            <div key={section.section}>
              {navCollapsed && sectionIndex > 0 ? (
                <div className="mx-auto my-2 h-px w-8 bg-[var(--sp-border)]" aria-hidden />
              ) : null}
              {!navCollapsed ? (
                isMain ? (
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--sp-muted-2)]">
                    {section.label}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleSection(section.section, expanded)}
                    className="mb-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sp-muted-2)] transition hover:bg-[var(--sp-surface-3)] hover:text-[var(--sp-text-strong)]"
                  >
                    <span>{section.label}</span>
                    {expanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </button>
                )
              ) : null}
              {expanded || navCollapsed ? (
                <div className="space-y-0.5">{section.items.map(renderNavItem)}</div>
              ) : null}
            </div>
          );
        })}
      </nav>

      {/* Account footer */}
      <div className="shrink-0 space-y-1 border-t border-[var(--sp-border)]/60 p-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          className={cn(
            "group flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm text-[var(--sp-muted)] transition-all duration-200 hover:bg-[var(--sp-surface-3)] hover:text-[var(--sp-text-strong)] active:scale-[0.98]",
            navCollapsed && "justify-center",
          )}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          {!navCollapsed ? (isDark ? "Light mode" : "Dark mode") : null}
        </button>
        <button
          type="button"
          onClick={async () => {
            const shouldLogout = await confirm({
              title: "Log out?",
              message: "Do you want to log out?",
              confirmLabel: "Log out",
              cancelLabel: "Cancel",
            });
            if (!shouldLogout) return;
            clearSeniorsPortalCache();
            if (onLogout) {
              await onLogout();
              return;
            }
            await logoutSeniorsRoleAndGoHome(ctx.tenant, role as SeniorsRole);
          }}
          className={cn(
            "group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition-all duration-200 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 active:scale-[0.98]",
            navCollapsed && "justify-center px-1.5",
          )}
        >
          <LogOut className="h-[18px] w-[18px]" />
          {!navCollapsed ? "Log out" : null}
        </button>
        <div
          className={cn(
            "mt-1 flex items-center gap-2.5 rounded-2xl px-3 py-2.5",
            navCollapsed && "justify-center px-2",
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--sp-surface-3)] text-sm font-bold text-[var(--sp-text-strong)]">
            {profileName ? profileName[0].toUpperCase() : <User className="h-4 w-4" />}
          </span>
          {!navCollapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--sp-text-strong)]">
                {profileName || "Account"}
              </p>
              <p className="truncate text-[11px] text-[var(--sp-muted)]">{profileRole}</p>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );

  return (
    <div
      className={cn("h-dvh w-full overflow-hidden", styles.portalViewport)}
      style={{
        backgroundColor: "var(--sp-surface)",
        color: "var(--sp-text)",
      }}
    >
      <div
        className="flex h-full w-full overflow-hidden"
        style={{ backgroundColor: "var(--sp-shell)" }}
      >
        <div className="hidden h-full min-h-0 shrink-0 lg:block">{sidebar}</div>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Portal menu">
            <button
              type="button"
              className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
            />
            <div
              id="seniors-mobile-menu" className={cn("absolute overflow-hidden rounded-[var(--sp-radius-shell)] shadow-xl", styles.mobileDrawer)}
              style={{ backgroundColor: "var(--sp-shell)" }}
            >
              <button ref={drawerClose} type="button" aria-label="Close portal menu" onClick={() => setMobileOpen(false)} className="absolute right-2 top-2 z-30 min-h-11 min-w-11 rounded-full bg-[var(--sp-shell)] text-[var(--sp-text-strong)]"><span aria-hidden="true" className="text-xl">X</span></button>
              {sidebar}
            </div>
          </div>
        ) : null}

        <div
          className="relative z-10 flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--sp-surface)]" inert={mobileOpen}
        >
          {hideTopBar ? (
            <div className="flex shrink-0 items-center gap-2 px-3 pt-2 sm:px-4 sm:pt-4 lg:hidden">
              <button
                type="button"
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full p-2 text-[var(--sp-text)] transition hover:bg-[var(--sp-surface-3)]"
                onClick={(event) => { mobileTrigger.current = event.currentTarget; setMobileOpen(true); }}
                aria-expanded={mobileOpen} aria-controls={mobileOpen ? "seniors-mobile-menu" : undefined}
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <header className="z-30 shrink-0 border-b border-[var(--sp-border)]/60 bg-[var(--sp-surface)] px-4 py-3 lg:px-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between sm:gap-4">
                <div className="flex items-center justify-between gap-2 sm:min-w-0 sm:flex-1 sm:justify-start sm:gap-3">
                  <button
                    type="button"
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full p-2 text-[var(--sp-text)] transition hover:bg-[var(--sp-surface-3)] lg:hidden"
                    onClick={(event) => { mobileTrigger.current = event.currentTarget; setMobileOpen(true); }}
                    aria-expanded={mobileOpen} aria-controls={mobileOpen ? "seniors-mobile-menu" : undefined}
                    aria-label="Open menu"
                  >
                    <Menu className="h-5 w-5" />
                  </button>
                  <div className="hidden min-w-0 break-words sm:block">
                    {title ? (
                      <h1 className="sp-text-strong text-lg font-bold tracking-tight">{title}</h1>
                    ) : null}
                    {subtitle ? <p className="sp-muted text-xs">{subtitle}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 sm:hidden">
                    <SeniorsHeaderActions ctx={ctx} role={role} />
                    {headerExtra}
                  </div>
                </div>
                {(title || subtitle) ? (
                  <div className="min-w-0 break-words sm:hidden">
                    {title ? (
                      <h1 className="sp-text-strong text-lg font-bold leading-snug tracking-tight">{title}</h1>
                    ) : null}
                    {subtitle ? <p className="sp-muted text-xs leading-relaxed">{subtitle}</p> : null}
                  </div>
                ) : null}
                <div className="ml-auto hidden shrink-0 items-center gap-2 sm:flex">
                  <SeniorsHeaderActions ctx={ctx} role={role} />
                  {headerExtra}
                </div>
              </div>
            </header>
          )}
          <main className={cn("min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain", role === "student" && styles.grid)}>
            <div className="mx-auto w-full max-w-[1520px] px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 lg:px-8 lg:pt-6">
              {children}
            </div>
          </main>
        </div>
      </div>
      {role === "student" &&
      activeNav !== "home" &&
      activeNav !== "ai-doubts" &&
      activeNav !== "studio" &&
      activeNav !== "wellbeing" ? (
        <StudentFloatingStudyDock ctx={ctx} />
      ) : null}
    </div>
  );
}

export function SeniorsAppShell(props: {
  ctx: SiteContext;
  role: PortalRole;
  activeNav: string;
  title?: string;
  subtitle?: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  onLogout?: () => void | Promise<void>;
  hideTopBar?: boolean;
  messagesEnabled?: boolean;
}) {
  return (
    <SeniorsThemeProvider brandHex={props.ctx.brandHex}>
      <SeniorsConfirmProvider>
        <SeniorsAppShellInner {...props} />
      </SeniorsConfirmProvider>
    </SeniorsThemeProvider>
  );
}

export type {
  SeniorsStudentNavId,
  SeniorsTeacherNavId,
  SeniorsParentNavId,
  SeniorsSchoolAdminNavId,
};
