"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { SeniorsAppShell } from "@/presentation/components/templates/seniors/shared/SeniorsAppShell";
import { prefetchSeniorsJson } from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import { prefetchTeacherViews } from "@/presentation/components/templates/seniors/shared/useTeacherPortalData";
import {
  SENIORS_PARENT_NAV,
  SENIORS_SCHOOL_ADMIN_NAV,
  SENIORS_STUDENT_NAV,
  SENIORS_TEACHER_NAV,
} from "@/presentation/components/templates/seniors/shared/seniors-nav";
import { SeniorsGamificationProvider } from "@/presentation/components/templates/seniors/gamification/SeniorsGamificationProvider";
import { prefetchLeaderboard } from "@/presentation/components/templates/seniors/gamification/seniors-leaderboard-cache";
import { prefetchNotifications } from "@/presentation/components/templates/seniors/shared/seniors-notifications-cache";
import { prefetchProfile } from "@/presentation/components/templates/seniors/shared/seniors-profile-cache";
import { SeniorsWelcomeTour } from "@/presentation/components/templates/seniors/shared/SeniorsWelcomeTour";

type PortalRole = "student" | "teacher" | "parent" | "school-admin";

function resolveActiveNav(role: PortalRole, pathname: string): string {
  const nav =
    role === "student"
      ? SENIORS_STUDENT_NAV
      : role === "teacher"
        ? SENIORS_TEACHER_NAV
        : role === "parent"
          ? SENIORS_PARENT_NAV
          : SENIORS_SCHOOL_ADMIN_NAV;

  if (role !== "school-admin" && pathname.endsWith("/messages")) return "messages";
  const cleanPath = pathname.replace(/\/+$/, "");
  const match = [...nav]
    .sort((a, b) => b.href.length - a.href.length)
    .find(
      (item) =>
        cleanPath.endsWith(`/${item.href}`) ||
        cleanPath.includes(`/${item.href}/`),
    );

  if (match) return match.id;

  if (role === "student") {
    if (cleanPath.includes("/student/papers")) return "exam-prep";
    if (cleanPath.includes("/student/timetable")) return "classes";
    if (cleanPath.includes("/student/labs") || cleanPath.includes("/student/grading")) return "homework";
    if (cleanPath.includes("/student/polls")) return "classes";
    if (cleanPath.includes("/student/search")) return "learn";
  } else if (role === "teacher") {
    if (cleanPath.includes("/teacher/topics")) return "content";
  }

  return nav[0]?.id ?? "home";
}

/** Pages that render their own top greeting/actions (no sticky chrome title). */
function shouldHideTopBar(role: PortalRole, pathname: string) {
  if(role !== "school-admin" && pathname.endsWith("/messages"))return true;
  if (role === "student") {
    return (
      pathname.includes("/student/home") ||
      pathname.includes("/student/learn") ||
      pathname.includes("/student/exam-prep") ||
      pathname.includes("/student/school") ||
      pathname.includes("/student/progress") ||
      pathname.includes("/student/leaderboard") ||
      pathname.includes("/student/ai-doubts") ||
      pathname.includes("/student/topic/") ||
      pathname.includes("/student/timetable") ||
      pathname.includes("/student/brief") ||
      (pathname.includes("/student/homework") &&
        !pathname.match(/\/student\/homework\/[^/]+/))
    );
  }
  if (role === "teacher") {
    return pathname.includes("/teacher/dashboard");
  }
  if (role === "parent") {
    return (
      pathname.includes("/parent/dashboard") ||
      pathname.includes("/parent/homework") ||
      pathname.includes("/parent/test-results") ||
      pathname.includes("/parent/attendance") ||
      pathname.includes("/parent/profile") ||
      pathname.includes("/parent/timetable") ||
      pathname.includes("/parent/calendar") ||
      pathname.includes("/parent/lesson-plan") ||
      pathname.includes("/parent/ai-doubts") ||
      pathname.includes("/parent/leave") ||
      pathname.includes("/parent/fees") ||
      pathname.includes("/parent/transport") ||
      pathname.includes("/parent/hobby-club") ||
      pathname.includes("/parent/books") ||
      pathname.includes("/parent/elective") ||
      pathname.includes("/parent/uniform")
    );
  }
  if (role === "school-admin") {
    return pathname.includes("/school-admin/dashboard");
  }
  return false;
}

function resolveChrome(
  role: PortalRole,
  pathname: string,
): { title?: string; subtitle?: string } {
  if (role === "student") {
    if (pathname.includes("/student/homework/") && !pathname.endsWith("/homework")) {
      return { title: "Assignment" };
    }
    if (pathname.includes("/student/homework")) return { title: "Classwork" };
    if (pathname.includes("/student/search")) return { title: "Search" };
    if (pathname.includes("/student/studio")) {
      return {
        title: "Studio",
        subtitle: "Interactive whiteboard, distraction-free video lessons & live markup.",
      };
    }
    if (pathname.includes("/student/wellbeing")) {
      return {
        title: "Wellness Space",
        subtitle: "A calm, private space to talk through stress, sleep, or exam pressure.",
      };
    }
    if (pathname.includes("/student/labs")) {
      return {
        title: "Practical Labs & Rubrics",
        subtitle: "Step-by-step experiment checklists and skill evaluations.",
      };
    }
    if (pathname.includes("/student/grading")) {
      return {
        title: "Subjective Answer Evaluator",
        subtitle: "Practice long-form answers against board marking schemes.",
      };
    }
    if (pathname.includes("/student/polls")) {
      return {
        title: "Live Classroom Polls",
        subtitle: "Answer quick in-class checks and exit tickets.",
      };
    }
  }
  if (role === "teacher") {
    if (pathname.includes("/teacher/topic/")) {
      return {
        title: "Topic Preview",
        subtitle: "Student-facing preview of your current draft.",
      };
    }
    if (pathname.includes("/teacher/content")) {
      return {
        title: "Topic Studio",
        subtitle: "Draft, preview and publish full topic experiences with rich content.",
      };
    }
    if (pathname.includes("/teacher/studio")) {
      return {
        title: "Classroom Studio",
        subtitle: "Interactive whiteboard, diagram crop, ad-free video, 3D models & offline library.",
      };
    }
    if (pathname.includes("/teacher/assignments")) {
      return {
        title: "Classwork",
        subtitle: "Assign work and review student submissions.",
      };
    }
    if (pathname.includes("/teacher/quizzes")) {
      return {
        title: "Quizzes",
        subtitle: "Create quizzes and track class results.",
      };
    }
    if (pathname.includes("/teacher/announcements")) {
      return {
        title: "Announcements",
        subtitle: "Share updates with your students.",
      };
    }
    if (pathname.includes("/teacher/students")) {
      return { title: "Student Records" };
    }
    if (pathname.includes("/teacher/observations")) {
      return {
        title: "Student Observations",
        subtitle: "Short notes on strengths and gaps. Only the student's own parents can read them.",
      };
    }
    if (pathname.includes("/teacher/master-library")) {
      return {
        title: "Master Library",
        subtitle: "School-wide topic content, approved by the school admin and usable by any class.",
      };
    }
    if (pathname.includes("/teacher/doubt-preview")) {
      return {
        title: "Doubt Solver Preview",
        subtitle: "Ask a test question and see exactly what your students would get. Nothing is saved.",
      };
    }
    if (pathname.includes("/teacher/doubt-summary")) {
      return {
        title: "Weekly Doubt Summary",
        subtitle: "What students in your classes asked the AI doubt solver in the last 7 days.",
      };
    }
    if (pathname.includes("/teacher/brief")) {
      return {
        title: "Seniors Brief",
        subtitle: "Write short reads for students: Science, Tech, History and Global Affairs.",
      };
    }
    if (pathname.includes("/teacher/labs")) {
      return {
        title: "Practical Labs & Rubrics",
        subtitle: "Create experiment checklists and grade student practicals.",
      };
    }
    if (pathname.includes("/teacher/grading")) {
      return {
        title: "Subjective Answer Evaluator",
        subtitle: "Grade long-form answers against marking schemes.",
      };
    }
    if (pathname.includes("/teacher/polls")) {
      return {
        title: "Live Classroom Polls",
        subtitle: "Launch instant comprehension checks and exit tickets.",
      };
    }
    if (pathname.includes("/teacher/wellbeing")) {
      return {
        title: "Wellbeing Triage",
        subtitle: "Privacy-safe student stress alerts and follow-up tracking.",
      };
    }
  }
  if (role === "parent") {
    if (pathname.includes("/parent/children")) {
      return {
        title: "My Children",
        subtitle: "Progress, alerts, and subject-wise status.",
      };
    }
    const parentItem = SENIORS_PARENT_NAV.find((n) =>
      pathname.includes(`/${n.href}`),
    );
    if (parentItem && parentItem.id !== "dashboard") {
      return { title: parentItem.label };
    }
  }
  if (role === "school-admin") {
    const item = SENIORS_SCHOOL_ADMIN_NAV.find((n) =>
      pathname.includes(`/${n.href}`),
    );
    if (item && item.id !== "dashboard") {
      return {
        title: item.label,
        subtitle:
          item.id === "announcements"
            ? "Publish school-wide updates for students and parents."
            : item.id === "master-library"
              ? "Approve school-wide master topic content that any class can use."
              : item.id === "doubt-preview"
                ? "Ask a test question as a student of any class and see the exact answer. Nothing is saved."
                : item.id === "roster-import"
                  ? "Import students, teachers and parents from one CSV, with activation links."
                  : item.id === "enquiries"
                    ? "Review student and teacher signup requests before they join the school."
                    : item.id === "exams"
                      ? "Schedule exam dates for the whole school or a specific class."
                      : item.id === "curriculum"
                        ? "Your school's academic twin: classes, subjects, chapters, topics, teachers and exams."
                        : item.id === "brief"
                          ? "Short editorial reads for students: create, edit and publish."
                          : item.id === "health"
                            ? "Syllabus completion, exam readiness and doubt resolution across the school."
                            : undefined,
      };
    }
  }
  return {};
}

function prefetchPortalSections(tenant: string, role: PortalRole, activeNav?: string) {
  prefetchProfile(tenant, role);
  const t = encodeURIComponent(tenant);
  // Only warm the active section on mount -hover prefetch covers the rest.
  // Prefetching every section at once saturates the network and slows first paint.
  if (role === "teacher") {
    prefetchNotifications(tenant, "teacher");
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
    const view =
      activeNav && views.has(activeNav)
        ? (activeNav as
            | "dashboard"
            | "content"
            | "assignments"
            | "quizzes"
            | "classwork"
            | "attendance"
            | "announcements"
            | "students")
        : "dashboard";
    prefetchTeacherViews(tenant, [view]);
    return;
  }
  if (role === "student") {
    prefetchNotifications(tenant, "student");
    const views = ["exam-prep", "school"] as const;
    if (activeNav && (views as readonly string[]).includes(activeNav)) {
      prefetchSeniorsJson([`/api/tenants/${t}/seniors/student/page?view=${activeNav}`]);
    } else if (activeNav === "home") {
      prefetchSeniorsJson([`/api/tenants/${t}/seniors/student/page?view=home-details`]);
    }
    // Leaderboard is heavy -only warm when that page is open.
    if (activeNav === "leaderboard") prefetchLeaderboard(tenant);
    return;
  }
  if (role === "parent") {
    const views = [
      "dashboard",
      "profile",
      "homework",
      "test-results",
      "attendance",
      "timetable",
      "calendar",
      "lesson-plan",
      "ai-doubts",
      "leave",
      "fees",
      "transport",
      "hobby-club",
      "books",
      "elective",
      "uniform",
      "children",
      "announcements",
    ] as const;
    const view =
      activeNav && (views as readonly string[]).includes(activeNav)
        ? activeNav
        : "dashboard";
    prefetchSeniorsJson([`/api/tenants/${t}/seniors/parent/page?view=${view}`]);
    return;
  }
  prefetchNotifications(tenant, "school-admin");
  const views = [
    "dashboard",
    "classes",
    "curriculum",
    "teachers",
    "students",
    "attendance",
    "parent-services",
    "enquiries",
    "parents",
    "exams",
    "timetable",
    "announcements",
    "content",
  ] as const;
  const view =
    activeNav && (views as readonly string[]).includes(activeNav)
      ? activeNav
      : "dashboard";
  prefetchSeniorsJson([`/api/tenants/${t}/seniors/school-admin/page?view=${view}`]);
}

export function SeniorsPortalLayout({
  role,
  children,
  messagesEnabled=false,
}: {
  role: PortalRole;
  children: React.ReactNode;
  messagesEnabled?: boolean;
}) {
  const ctx = useSeniorsSite();
  const pathname = usePathname() || "";
  const activeNav = resolveActiveNav(role, pathname);
  const hideTopBar = shouldHideTopBar(role, pathname);
  const chrome = hideTopBar ? {} : resolveChrome(role, pathname);

  useEffect(() => {
    if (!ctx.tenant) return;
    prefetchPortalSections(ctx.tenant, role, activeNav);
  }, [ctx.tenant, role, activeNav]);

  const shell = (
    <SeniorsAppShell
      ctx={ctx}
      role={role}
      activeNav={activeNav}
      title={chrome.title}
      subtitle={chrome.subtitle}
      hideTopBar={hideTopBar}
      messagesEnabled={messagesEnabled}
    >
      {activeNav === "dashboard" || activeNav === "home" ? (
        <SeniorsWelcomeTour tenant={ctx.tenant} role={role} sitePath={ctx.sitePath} />
      ) : null}
      {children}
    </SeniorsAppShell>
  );

  if (role !== "student") return shell;
  return (
    <SeniorsGamificationProvider tenant={ctx.tenant}>
      {shell}
    </SeniorsGamificationProvider>
  );
}
