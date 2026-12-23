/** Seniors portal design tokens (Techerly-style soft panels) */
export const SENIORS_BLUE = "#18181B";
export const SENIORS_BLUE_LIGHT = "#F4F4F5";
export const SENIORS_RED = "#DC2626";
export const SENIORS_RED_LIGHT = "#FEF2F2";
export const SENIORS_GREEN = "#16A34A";
export const SENIORS_ORANGE = "#EA580C";
export const SENIORS_TEXT = "#18181B";
export const SENIORS_TEXT_MUTED = "#71717A";
export const SENIORS_BORDER = "#E4E4E7";
export const SENIORS_BG = "#ECECEE";

/**
 * Soft card fills. Values are CSS variables with the light hex as fallback, so light mode
 * is unchanged and dark mode (globals.css `--sp-card-pastel-*`) gets tinted dark surfaces.
 */
export const SENIORS_PASTEL = {
  blue: "var(--sp-card-pastel-blue, #DBEAFE)",
  purple: "var(--sp-card-pastel-purple, #EDE9FE)",
  orange: "var(--sp-card-pastel-orange, #FEF3C7)",
  pink: "var(--sp-card-pastel-pink, #FFE4E6)",
  green: "var(--sp-card-pastel-green, #DCFCE7)",
  peach: "var(--sp-card-pastel-peach, #FFEDD5)",
  cyan: "var(--sp-card-pastel-cyan, #CFFAFE)",
} as const;

export type SeniorsNavSection =
  | "main"
  | "explore"
  | "assessments"
  | "ai"
  | "care"
  | "academics"
  | "people"
  | "operations"
  | "services"
  | "settings"
  | "account";

export type SeniorsNavItem = {
  id: string;
  label: string;
  href: string;
  icon: string;
  section?: SeniorsNavSection;
};

export const SENIORS_STUDENT_NAV: SeniorsNavItem[] = [
  { id: "home", label: "Home", href: "student/home", icon: "home", section: "main" },
  { id: "learn", label: "Learn", href: "student/learn", icon: "book", section: "main" },
  { id: "classes", label: "Classes", href: "student/classes", icon: "calendar", section: "main" },
  { id: "homework", label: "Classwork", href: "student/homework", icon: "clipboard", section: "main" },
  { id: "exam-prep", label: "Exam Prep", href: "student/exam-prep", icon: "calendar", section: "main" },
  { id: "progress", label: "Progress", href: "student/progress", icon: "chart", section: "main" },
  { id: "ai-doubts", label: "Ask a Doubt", href: "student/ai-doubts", icon: "sparkles", section: "explore" },
  { id: "studio", label: "Studio", href: "student/studio", icon: "sparkles", section: "explore" },
  { id: "wellbeing", label: "Wellness Space", href: "student/wellbeing", icon: "sparkles", section: "explore" },
  { id: "brief", label: "Seniors Brief", href: "student/brief", icon: "file", section: "explore" },
  { id: "leaderboard", label: "Leaderboard", href: "student/leaderboard", icon: "trophy", section: "explore" },
  { id: "school", label: "Announcements", href: "student/school", icon: "megaphone", section: "settings" },
];

export const SENIORS_TEACHER_NAV: SeniorsNavItem[] = [
  { id: "dashboard", label: "Overview", href: "teacher/dashboard", icon: "chart", section: "main" },
  { id: "content", label: "Class Preparation", href: "teacher/content", icon: "file", section: "main" },
  { id: "studio", label: "Classroom Studio", href: "teacher/studio", icon: "sparkles", section: "main" },
  { id: "assignments", label: "Assignments", href: "teacher/assignments", icon: "clipboard", section: "assessments" },
  { id: "quizzes", label: "Exams", href: "teacher/quizzes", icon: "quiz", section: "assessments" },
  { id: "classwork", label: "Submissions & Results", href: "teacher/classwork", icon: "inbox", section: "assessments" },
  { id: "labs", label: "Practical Labs", href: "teacher/labs", icon: "book", section: "assessments" },
  { id: "grading", label: "Answer Evaluator", href: "teacher/grading", icon: "file", section: "assessments" },
  { id: "polls", label: "Live Polls", href: "teacher/polls", icon: "chart", section: "ai" },
  { id: "doubt-summary", label: "Doubt Summary", href: "teacher/doubt-summary", icon: "sparkles", section: "ai" },
  { id: "doubt-preview", label: "Doubt Solver Preview", href: "teacher/doubt-preview", icon: "sparkles", section: "ai" },
  { id: "master-library", label: "Master Library", href: "teacher/master-library", icon: "book", section: "ai" },
  { id: "attendance", label: "Attendance", href: "teacher/attendance", icon: "graduation", section: "care" },
  { id: "students", label: "Students", href: "teacher/students", icon: "users", section: "care" },
  { id: "observations", label: "Observations", href: "teacher/observations", icon: "user", section: "care" },
  { id: "wellbeing", label: "Wellbeing Triage", href: "teacher/wellbeing", icon: "user", section: "care" },
  { id: "announcements", label: "Messenger", href: "teacher/announcements", icon: "megaphone", section: "settings" },
  { id: "brief", label: "Seniors Brief", href: "teacher/brief", icon: "file", section: "settings" },
];

export const SENIORS_PARENT_NAV: SeniorsNavItem[] = [
  { id: "dashboard", label: "Overview", href: "parent/dashboard", icon: "chart", section: "main" },
  { id: "profile", label: "Child Profile", href: "parent/profile", icon: "user", section: "main" },
  { id: "children", label: "My Children", href: "parent/children", icon: "users", section: "main" },
  { id: "ai-doubts", label: "AI Doubts", href: "parent/ai-doubts", icon: "sparkles", section: "main" },
  { id: "homework", label: "Classwork", href: "parent/homework", icon: "clipboard", section: "academics" },
  { id: "test-results", label: "Test Results", href: "parent/test-results", icon: "quiz", section: "academics" },
  { id: "lesson-plan", label: "Lesson Plan", href: "parent/lesson-plan", icon: "book", section: "academics" },
  { id: "attendance", label: "Attendance", href: "parent/attendance", icon: "graduation", section: "academics" },
  { id: "timetable", label: "Timetable", href: "parent/timetable", icon: "calendar", section: "academics" },
  { id: "calendar", label: "Events", href: "parent/calendar", icon: "calendar", section: "academics" },
  { id: "leave", label: "Apply Leave", href: "parent/leave", icon: "calendar", section: "services" },
  { id: "fees", label: "Fees & Receipts", href: "parent/fees", icon: "clipboard", section: "services" },
  { id: "transport", label: "Transport", href: "parent/transport", icon: "inbox", section: "services" },
  { id: "hobby-club", label: "Hobby Club", href: "parent/hobby-club", icon: "sparkles", section: "services" },
  { id: "books", label: "Books & Stationery", href: "parent/books", icon: "book", section: "services" },
  { id: "elective", label: "Language Elective", href: "parent/elective", icon: "file", section: "services" },
  { id: "uniform", label: "Uniform Order", href: "parent/uniform", icon: "graduation", section: "services" },
  { id: "announcements", label: "Announcements", href: "parent/announcements", icon: "megaphone", section: "settings" },
];

export const SENIORS_SCHOOL_ADMIN_NAV: SeniorsNavItem[] = [
  { id: "dashboard", label: "Overview", href: "school-admin/dashboard", icon: "chart", section: "main" },
  { id: "health", label: "Academic Health", href: "school-admin/health", icon: "chart", section: "main" },
  { id: "wellbeing", label: "Wellbeing Triage", href: "school-admin/wellbeing", icon: "user", section: "main" },
  { id: "classes", label: "Classes", href: "school-admin/classes", icon: "building", section: "academics" },
  { id: "curriculum", label: "Curriculum", href: "school-admin/curriculum", icon: "book", section: "academics" },
  { id: "master-library", label: "Master Library", href: "school-admin/master-library", icon: "book", section: "academics" },
  { id: "exams", label: "Exams", href: "school-admin/exams", icon: "calendar", section: "academics" },
  { id: "timetable", label: "Schedule", href: "school-admin/timetable", icon: "calendar", section: "academics" },
  { id: "teachers", label: "Teachers", href: "school-admin/teachers", icon: "users", section: "people" },
  { id: "students", label: "Students", href: "school-admin/students", icon: "graduation", section: "people" },
  { id: "parents", label: "Parents", href: "school-admin/parents", icon: "users", section: "people" },
  { id: "enquiries", label: "Enquiries", href: "school-admin/enquiries", icon: "inbox", section: "people" },
  { id: "roster-import", label: "Roster Import", href: "school-admin/roster-import", icon: "users", section: "people" },
  { id: "attendance", label: "Attendance", href: "school-admin/attendance", icon: "users", section: "operations" },
  { id: "parent-services", label: "Parent Services", href: "school-admin/parent-services", icon: "inbox", section: "operations" },
  { id: "doubt-preview", label: "Doubt Solver Preview", href: "school-admin/doubt-preview", icon: "sparkles", section: "settings" },
  { id: "announcements", label: "School News", href: "school-admin/announcements", icon: "megaphone", section: "settings" },
  { id: "brief", label: "Seniors Brief", href: "school-admin/brief", icon: "file", section: "settings" },
  { id: "content", label: "Content Oversight", href: "school-admin/content", icon: "file", section: "settings" },
];

export type SeniorsStudentNavId = (typeof SENIORS_STUDENT_NAV)[number]["id"];
export type SeniorsTeacherNavId = (typeof SENIORS_TEACHER_NAV)[number]["id"];
export type SeniorsParentNavId = (typeof SENIORS_PARENT_NAV)[number]["id"];
export type SeniorsSchoolAdminNavId = (typeof SENIORS_SCHOOL_ADMIN_NAV)[number]["id"];

export const NAV_SECTION_LABELS: Record<SeniorsNavSection, string> = {
  main: "Main menu",
  explore: "Explore & Tools",
  assessments: "Assessments & Labs",
  ai: "Live Class & AI",
  care: "Students & Care",
  academics: "Academics & Content",
  people: "People & Roster",
  operations: "Operations",
  services: "School Services",
  settings: "Settings and news",
  account: "Account",
};

const SECTION_ORDER: SeniorsNavSection[] = [
  "main",
  "explore",
  "assessments",
  "ai",
  "care",
  "academics",
  "people",
  "operations",
  "services",
  "settings",
];

export const DEFAULT_COLLAPSED_SECTIONS = new Set<SeniorsNavSection>([
  "explore",
  "services",
]);

export function groupNavBySection(items: SeniorsNavItem[]) {
  const sections: { section: SeniorsNavSection; label: string; items: SeniorsNavItem[] }[] = [];
  for (const section of SECTION_ORDER) {
    const group = items.filter((item) => (item.section ?? "main") === section);
    if (group.length > 0) {
      sections.push({ section, label: NAV_SECTION_LABELS[section], items: group });
    }
  }
  return sections;
}

export const TOPIC_TABS = [
  { id: "overview", label: "Overview", icon: "layout" },
  { id: "notes", label: "Notes", icon: "file" },
  { id: "practice", label: "Practice", icon: "pencil" },
  { id: "revision", label: "Revision", icon: "refresh" },
  { id: "quiz", label: "Quiz", icon: "help" },
  { id: "need-help", label: "Ask a Doubt", icon: "life-buoy" },
] as const;

export type TopicTabId = (typeof TOPIC_TABS)[number]["id"];
export type TopicTabIcon = (typeof TOPIC_TABS)[number]["icon"];

/**
 * Per-page accent palette synced across the shared sidebar (expanded & collapsed)
 * in Student, Teacher, Parent, and School Admin portals.
 */
export const NAV_ITEM_ACCENTS: Record<string, string> = {
  // Core
  home: "#2563EB",
  dashboard: "#2563EB",
  // Learning & Curriculum (Emerald)
  learn: "#059669",
  curriculum: "#059669",
  "master-library": "#059669",
  "lesson-plan": "#059669",
  books: "#059669",
  labs: "#059669",
  // Schedule & Live (Rose)
  classes: "#E11D48",
  timetable: "#E11D48",
  polls: "#E11D48",
  calendar: "#E11D48",
  // Classwork, Exams & Grading (Amber)
  homework: "#D97706",
  assignments: "#D97706",
  classwork: "#D97706",
  "exam-prep": "#D97706",
  exams: "#D97706",
  quizzes: "#D97706",
  "test-results": "#D97706",
  grading: "#D97706",
  // Progress & Health (Cyan)
  progress: "#0891B2",
  health: "#0891B2",
  attendance: "#0891B2",
  // AI & Studio (Violet)
  "ai-doubts": "#7C3AED",
  "doubt-preview": "#7C3AED",
  "doubt-summary": "#7C3AED",
  studio: "#7C3AED",
  // Brief, Content & Announcements (Indigo)
  brief: "#4F46E5",
  school: "#4F46E5",
  announcements: "#4F46E5",
  content: "#4F46E5",
  elective: "#4F46E5",
  // Care & Wellbeing (Teal)
  wellbeing: "#0D9488",
  observations: "#0D9488",
  "hobby-club": "#0D9488",
  // Gamification (Orange)
  leaderboard: "#EA580C",
  // People & Operations (Sky)
  students: "#0284C7",
  teachers: "#0284C7",
  parents: "#0284C7",
  children: "#0284C7",
  profile: "#0284C7",
  enquiries: "#0284C7",
  "roster-import": "#0284C7",
  "parent-services": "#0284C7",
  leave: "#0284C7",
  fees: "#059669",
  transport: "#0891B2",
  uniform: "#4F46E5",
};

export function getNavItemAccent(navId: string, fallback = "#2563EB"): string {
  return NAV_ITEM_ACCENTS[navId] ?? fallback;
}
