# Complete Codebase & Seniors Compatibility Audit

**Project:** `seniors-platform`  
**Audit Date:** 11 November 2026  
**Auditor:** Antigravity (AI Code Audit)  
**Codebase Root:** `c:\Users\vamshi\OneDrive\Desktop\seniors\Seniors\`  
**Audit Scope:** Read-only inspection — no code was modified.

---

## Table of Contents

1. [Executive Technical Assessment](#1-executive-technical-assessment)
2. [Complete Project Structure & Module Inventory](#2-complete-project-structure--module-inventory)
3. [Architecture & Technology Stack](#3-architecture--technology-stack)
4. [Route & Feature Inventory](#4-route--feature-inventory)
5. [Role & Permission Matrix](#5-role--permission-matrix)
6. [Database & API Overview](#6-database--api-overview)
7. [Functional Verification Results](#7-functional-verification-results)
8. [Bugs, Security Concerns & Technical Debt Register](#8-bugs-security-concerns--technical-debt-register)
9. [Seniors Compatibility Matrix](#9-seniors-compatibility-matrix)
10. [Integration Feasibility & Architectural Gaps](#10-integration-feasibility--architectural-gaps)
11. [Recommended Phased Development Roadmap](#11-recommended-phased-development-roadmap)
12. [Unverified Areas & Remaining Questions](#12-unverified-areas--remaining-questions)

---

## 1. Executive Technical Assessment

### Overall Verdict: **Substantially Built — Extend, Do Not Rebuild**

The delivered codebase is a **production-grade, multi-tenant school management and learning platform** that covers the vast majority of the Seniors product vision. It is not a scaffold or demo — it is a real application with working authentication, database models, server APIs, role-specific portals, AI integration, gamification, and a landing site. The code quality is high: clean TypeScript, structured architecture, correct separation of concerns, and meaningful naming conventions throughout.

**What is genuinely built and functional:**
- Full multi-tenant isolation (school-per-tenant via `slug`)
- Four role portals: **Student**, **Teacher**, **School Admin**, **Parent** — each with dedicated authentication, navigation, and data loading
- **AI Doubt Solver** — Gemini/OpenAI/Ollama-backed, topic-grounded, threaded chat
- **Continue Learning** logic — Netflix-style priority card (overdue homework → upcoming exam → in-progress topic → next topic)
- **Gamification** — streaks, coins, leaderboard
- **Topic Studio** — rich TinyMCE editor for teachers to create/publish curriculum content
- **Assignments & Homework** — creation, submission, grading
- **Quizzes** — per-topic, with student attempts and scoring
- **Attendance** — teacher and school admin marking
- **Timetable** — class and personal
- **Fees** — record management
- **Transport** — routes, stops, parent requests
- **Parent Services** — elective, uniform, hobby club, book list catalogs
- **Announcements** — role/class-targeted
- **Platform Super-Admin** — multi-school management, impersonation, branding, team management, audit logs
- **Join Request Flow** — pending approval onboarding for all roles
- **Storage** — Cloudflare R2 (preferred) or Firebase Storage; DB blob fallback
- **Email OTP** via Resend, **SMS OTP** via MSG91

**What is missing or incomplete:**
- Classes 1–3 / ClassDojo-style early-years experience (completely absent)
- Student portfolio / classroom stories / photos section
- Social-emotional learning features
- Exam result entry and report-card generation
- Grade/marks entry for exams (exam model exists, but result-entry UI/API absent)
- Real-time push notifications (Firebase FCM not wired; only polling-based notification badge)
- Mobile application (web-only)
- Payment gateway integration (fee records exist; payment link is a plain string field)
- Formal automated test suite (only manual seed/e2e scripts exist)

**Architecture risk: LOW.** The codebase has a clean DDD-inspired layer structure, and the multi-tenant isolation model is correct and consistent. Building the missing Seniors features on top of this foundation is well-justified.

---

## 2. Complete Project Structure & Module Inventory

```
seniors-platform/
├── prisma/
│   └── schema.prisma              # Single PostgreSQL schema, 815 lines, 30+ models
├── public/
│   ├── assets/seniors/            # Static brand assets
│   └── seniors/
│       ├── diagrams/              # Topic diagram SVGs
│       ├── images/                # Public product images
│       └── framer-landing.html    # Pre-built Framer landing (SSR snapshot)
├── scripts/
│   ├── seed-seniors-demo.mjs      # Demo data seeder
│   ├── seed-seniors-full-panel.mjs# Full panel seed (all roles, classes, content)
│   ├── seed-seniors-test-school.mjs
│   ├── enrich-photosynthesis-topic.mjs  # AI content enrichment script
│   ├── test-seniors-logic.mjs     # Logic unit tests (plain Node)
│   ├── test-seniors-e2e-production.mjs  # E2E production test runner
│   ├── copy-tinymce.mjs           # Copies TinyMCE assets to public/
│   └── fetch-framer-ssr.mjs       # Fetches Framer landing for static embed
├── src/
│   ├── app/                       # Next.js App Router pages & API routes
│   │   ├── api/                   # REST API endpoints
│   │   ├── seniors/               # Public Seniors platform pages (landing, login, admin)
│   │   └── [tenant]/              # Per-school app routes
│   ├── application/               # Business logic, use-case orchestration
│   │   ├── hooks/                 # Shared React hooks (site context, student session)
│   │   ├── practice/              # Rich text, math, media utilities
│   │   ├── seniors/               # Core Seniors business logic
│   │   ├── services/              # Cross-cutting: analytics, media upload, session
│   │   └── tenant/                # Tenant resolution helpers
│   ├── domain/                    # Domain types, entities, pure business rules
│   │   ├── entities/              # TypeScript type definitions
│   │   └── seniors/               # Gamification types, timetable utils, topic progress
│   ├── infrastructure/            # I/O: database, auth, AI, storage, notifications
│   │   ├── ai/                    # LLM abstraction (Gemini/OpenAI/Ollama)
│   │   ├── auth/                  # JWT sessions, cookies, guards, password
│   │   ├── data/                  # Static data (brand colours, stock images)
│   │   ├── database/              # Prisma client, pg pool, tenant repository
│   │   ├── notifications/         # Email (Resend), SMS OTP (MSG91)
│   │   ├── seniors/               # School-specific data access and mutations
│   │   └── storage/               # R2, Firebase Storage, DB blob, upload router
│   ├── presentation/
│   │   └── components/
│   │       ├── practice/          # Rich HTML viewer + TinyMCE editor
│   │       ├── templates/seniors/ # All UI pages and components (by role)
│   │       ├── tenant/            # Tenant root layout / student session provider
│   │       └── website/           # Site shell and link resolver
│   ├── shared/
│   │   ├── config/                # Audiences config, template definitions
│   │   └── lib/                   # URLs, routes, branding, SEO, date formatting
│   └── middleware.ts              # Next.js edge middleware: auth, rewrites, redirects
├── .env.example                   # Environment variable documentation
├── next.config.ts                 # Next.js config (R2, image domains, cache headers)
├── package.json                   # Dependencies and scripts
├── prisma.config.ts               # Prisma adapter config (pg pool)
└── tsconfig.json                  # TypeScript config
```

### Module Responsibilities

| Module | Path | Responsibility |
|--------|------|----------------|
| **Middleware** | `src/middleware.ts` | Edge auth guard; rewrites `/seniors/*` → `/[tenant]/*`; legacy redirects |
| **App Router** | `src/app/` | Next.js pages + API route handlers |
| **Role Server** | `src/application/seniors/role-server.ts` | Server-side session guards + data loaders per role (75 KB) |
| **Admin API** | `src/app/api/tenants/[slug]/seniors/admin/route.ts` | Main school-admin mutation API (34 KB, 20+ operations) |
| **AI Doubt Solver** | `src/application/seniors/ai-doubt-solver.ts` | Topic-grounded AI chat logic (22 KB) |
| **Seniors Mutations** | `src/infrastructure/seniors/seniors-mutations.ts` | All DB write operations (58 KB) |
| **Seniors Repository** | `src/infrastructure/seniors/seniors-repository.ts` | All DB read queries (16 KB) |
| **LLM Abstraction** | `src/infrastructure/ai/seniors-llm.ts` | Multi-provider AI routing: Gemini → OpenAI → Ollama |
| **Gamification** | `src/application/seniors/gamification.ts` | Streaks, coins, events, leaderboard logic |
| **Continue Learning** | `src/application/seniors/continue-learning.ts` | Priority-card resolution algorithm |
| **Timetable** | `src/infrastructure/seniors/seniors-timetable.ts` | Slot management, conflict detection (15 KB) |
| **Attendance** | `src/infrastructure/seniors/seniors-attendance.ts` | Bulk mark, monthly summary (7 KB) |
| **Parent Services** | `src/infrastructure/seniors/seniors-parent-services.ts` | Elective/uniform/hobby/book catalogs (18 KB) |
| **Join Requests** | `src/infrastructure/seniors/seniors-join-requests.ts` | Approval flow, email OTP, SMS OTP |
| **Storage** | `src/infrastructure/storage/` | R2/Firebase/DB blob upload routing |
| **Teacher Workspace** | `src/presentation/components/templates/seniors/teacher/TeacherWorkspaceClients.tsx` | Teacher UI (95 KB — largest file) |
| **School Admin Sections** | `src/presentation/components/templates/seniors/school-admin/SchoolAdminSectionPages.tsx` | Admin panel UI (207 KB — largest overall) |
| **Topic Studio** | `src/presentation/components/templates/seniors/teacher/TeacherTopicStudio.tsx` | Content creation IDE (91 KB) |

---

## 3. Architecture & Technology Stack

### Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | Next.js 16.2.6 (App Router, React 19) |
| **Language** | TypeScript 5 |
| **Database** | PostgreSQL via Prisma 7 + `@prisma/adapter-pg` (connection pool) |
| **Auth** | Custom JWT (jose library), HTTP-only cookies, bcrypt passwords |
| **AI** | Gemini (default) / OpenAI / Ollama — configurable per deployment |
| **Storage** | Cloudflare R2 (preferred) / Firebase Storage / PostgreSQL BLOB |
| **Email** | Resend API |
| **SMS/OTP** | MSG91 |
| **Rich Text** | TinyMCE 8 (`@tinymce/tinymce-react`) |
| **Math Rendering** | KaTeX |
| **Styling** | Tailwind CSS v4 |
| **UI Icons** | Lucide React |
| **Utilities** | clsx, tailwind-merge |

### Architecture Pattern

The project follows a **DDD-inspired layered architecture** within a Next.js monolith:

```
Presentation (React components, App Router pages)
      ↓
Application (use-case orchestration, server loaders, React hooks)
      ↓
Domain (pure types, business rules, no I/O)
      ↓
Infrastructure (Prisma DB, auth, storage, AI, email/SMS)
```

**Multi-tenancy model:**
- Each school is a `Tenant` with a unique `slug` (e.g. `greenwood`)
- URL structure: `/{tenant}/{role}/{section}` (e.g. `/greenwood/student/home`)
- `/seniors/*` paths are vanity URLs — middleware rewrites them to `/{tenant}/*`
- All database queries are scoped by `tenantId` — data is fully isolated per school
- No row-level security at PostgreSQL level (application-layer isolation only)

**Authentication model:**
- Five separate JWT cookies: `th_admin_session`, `th_student_session`, `th_teacher_session`, `th_parent_session`, `th_super_admin_session`
- Each cookie stores: `{ userId, tenant, role }`
- Middleware verifies token and enforces role-area match before serving pages
- Server components additionally call `requireTeacher()`, `requireSchoolAdmin()`, etc. for double-check

**Caching:**
- Next.js `unstable_cache` used for dashboard data (teacher: 30s, school admin: 45s, parent: 20s)
- Client-side `useSeniorsCachedJson` hook for stale-while-revalidate JSON polling

---

## 4. Route & Feature Inventory

### Public / Marketing Routes (`/seniors/*`)

| Route | File | Feature |
|-------|------|---------|
| `/seniors` | `src/app/seniors/page.tsx` | Framer landing page (embedded HTML) |
| `/seniors/about` | `src/app/seniors/about/page.tsx` | About page |
| `/seniors/for/[role]` | `src/app/seniors/for/[role]/page.tsx` | Audience pages (student/teacher/parent) |
| `/seniors/signup` | `src/app/seniors/signup/page.tsx` | School onboarding signup |
| `/seniors/login` | `src/app/seniors/login/page.tsx` | Login hub (school selector) |
| `/seniors/login/school` | `src/app/seniors/login/school/page.tsx` | School search/selection |
| `/seniors/login/[role]` | `src/app/seniors/login/[role]/page.tsx` | Generic role login (redirects to school-specific) |
| `/seniors/request-status` | `src/app/seniors/request-status/page.tsx` | Join request status checker |
| `/seniors/screen-glimpse` | `src/app/seniors/screen-glimpse/page.tsx` | Product demo glimpse |

### Platform Super-Admin (`/seniors/th-admin/*`)

| Route | Feature |
|-------|---------|
| `/seniors/th-admin/login` | Super-admin login |
| `/seniors/th-admin/admin` | Dashboard: school list, stats |
| `/seniors/th-admin/admin/schools` | All schools table |
| `/seniors/th-admin/admin/schools/[id]` | School detail: profile, admins, branding, impersonation |
| `/seniors/th-admin/admin/team` | Platform team management |
| `/seniors/th-admin/admin/broadcasts` | Platform-wide announcements |
| `/seniors/th-admin/admin/activity` | Audit log |
| `/seniors/th-admin/admin/account` | Super-admin own account |

### Per-School Login (`/{tenant}/login/*`)

| Route | Feature |
|-------|---------|
| `/{tenant}/login` | Role selector |
| `/{tenant}/login/student` | Student login (email/OTP or password) |
| `/{tenant}/login/teacher` | Teacher login |
| `/{tenant}/login/parent` | Parent login |
| `/{tenant}/login/school` | School admin login |

### Student Portal (`/{tenant}/student/*`)

| Route | File | Feature |
|-------|------|---------|
| `/student/home` | `StudentHomePage.tsx` | Dashboard: continue-learning card, homework, exams, announcements, gamification streak |
| `/student/learn` | `StudentLearnPage.tsx` | Curriculum browser: subjects → chapters → topics with progress |
| `/student/learn/[topicSlug]` | `StudentTopicPage.tsx` | Full topic page: notes, diagrams, quiz, revision checklist, AI doubts |
| `/student/homework` | `StudentHomeworkClients.tsx` | Homework list |
| `/student/homework/[id]` | `StudentHomeworkClients.tsx` | Homework detail + submission |
| `/student/exam-prep` | `StudentExamPrepPage.tsx` | Exam prep: subject-wise quiz practice |
| `/student/ai-doubts` | `StudentAiDoubtsPage.tsx` | AI doubt chat threads |
| `/student/progress` | `StudentProgressPage.tsx` | Progress charts and topic completion |
| `/student/timetable` | `StudentTimetablePage.tsx` | Weekly timetable view |
| `/student/leaderboard` | `StudentLeaderboardPage.tsx` | School leaderboard |
| `/student/school` | `StudentSchoolPage.tsx` | School info, announcements |
| `/student/search` | (search page) | Topic/content search |

### Teacher Portal (`/{tenant}/teacher/*`)

| Route | File | Feature |
|-------|------|---------|
| `/teacher/dashboard` | `TeacherDashboardPage.tsx` | Overview: assigned classes/subjects, recent activity |
| `/teacher/content` | `TeacherWorkspaceClients.tsx` | Topic Studio entry: select class/subject/chapter/topic |
| `/teacher/classwork` | `TeacherWorkspaceClients.tsx` | Topic Studio: full rich-text editor, diagrams, publish/draft |
| `/teacher/assignments` | `TeacherWorkspaceClients.tsx` | Create and manage homework assignments |
| `/teacher/quizzes` | `TeacherWorkspaceClients.tsx` | Create and manage per-topic quizzes |
| `/teacher/attendance` | `TeacherAttendancePanel.tsx` | Daily attendance marking |
| `/teacher/announcements` | `TeacherWorkspaceClients.tsx` | Post class/school announcements |
| `/teacher/students` | `TeacherWorkspaceClients.tsx` | Student list with progress overview |
| `/teacher/topics/[topicSlug]/preview` | `TeacherTopicPreviewClient.tsx` | Preview topic as student |

### School Admin Portal (`/{tenant}/school-admin/*`)

| Route | File | Feature |
|-------|------|---------|
| `/school-admin/dashboard` | `SchoolAdminDashboardPage.tsx` | Overview: student count, homework, attendance summary |
| `/school-admin/[section]` | `SchoolAdminSectionPages.tsx` | All admin sections via dynamic routing |

**School Admin Sections** (all via `[section]` dynamic route — 207 KB file):
- `students` — Student roster, add/edit, approve/reject join requests
- `teachers` — Teacher roster, assign classes/subjects
- `classes` — Class and section management
- `subjects` — Subjects per class
- `academic-year` — Academic year management
- `timetable` — Class timetable builder
- `attendance` — School-wide attendance view (`SchoolAdminAttendancePanel.tsx`)
- `classwork` — Curriculum overview (`SchoolAdminClassworkPanel.tsx`)
- `announcements` — School announcements
- `fees` — Fee records per student
- `transport` — Transport routes and assignments
- `parent-services` — Service catalogs (elective/uniform/hobby/books) (`SchoolAdminParentServicesPanel.tsx`)
- `exams` — Exam schedule management
- `settings` — School profile, logo, branding, marking scheme
- `parents` — Parent roster and linked children

### Parent Portal (`/{tenant}/parent/*`)

| Route | Feature |
|-------|---------|
| `/parent/dashboard` | Overview: child info, homework, attendance, announcements |
| `/parent/children` | Switch between linked children |
| `/parent/homework` | Child's homework list |
| `/parent/attendance` | Child's attendance record |
| `/parent/timetable` | Child's timetable |
| `/parent/calendar` | Academic calendar |
| `/parent/announcements` | School announcements |
| `/parent/test-results` | Exam results view |
| `/parent/lesson-plan` | View lesson plan/notes |
| `/parent/fees` | Fee records and status |
| `/parent/transport` | Transport details and update requests |
| `/parent/leave` | Submit and track leave requests |
| `/parent/books` | Book list catalog |
| `/parent/uniform` | Uniform catalog and selection |
| `/parent/elective` | Elective subject selection |
| `/parent/hobby-club` | Hobby club enrollment |
| `/parent/profile` | Parent profile |

### API Routes (`/api/*`)

| Path | Method(s) | Purpose |
|------|-----------|---------|
| `/api/auth/seniors/login` | POST | Multi-role login (email+password, OTP, phone) |
| `/api/auth/seniors/logout` | POST | Clear role cookie |
| `/api/auth/seniors/complete` | POST | Complete join request / first login |
| `/api/auth/seniors/request-email-otp` | POST | Email OTP for passwordless login |
| `/api/auth/seniors/verify-email-otp` | POST | Verify email OTP |
| `/api/auth/seniors/forgot-password/*` | POST | Password reset via OTP |
| `/api/auth/seniors/join-request-status` | GET | Check join request status |
| `/api/auth/seniors/activate-approved` | POST | Activate after approval |
| `/api/auth/student/session` | GET | Student session for client |
| `/api/auth/super-admin/login` | POST | Platform admin login |
| `/api/auth/super-admin/logout` | POST | Platform admin logout |
| `/api/seniors/super-admin/*` | GET/POST/PATCH/DELETE | Platform admin CRUD |
| `/api/seniors/schools` | GET | Public school list (for login hub) |
| `/api/tenants/[slug]/seniors/admin` | GET/POST/PATCH/DELETE | Main school-admin API |
| `/api/tenants/[slug]/seniors/ai/doubts` | GET/POST | AI doubt thread management |
| `/api/tenants/[slug]/seniors/announcements` | GET/POST/DELETE | Announcements |
| `/api/tenants/[slug]/seniors/assignments` | GET/POST/PATCH/DELETE | Assignments |
| `/api/tenants/[slug]/seniors/content` | GET/POST/PATCH/DELETE | Topic content |
| `/api/tenants/[slug]/seniors/gamification` | GET/POST | Gamification events |
| `/api/tenants/[slug]/seniors/homework` | GET/POST/PATCH | Homework + submissions |
| `/api/tenants/[slug]/seniors/me` | GET/PATCH | User profile |
| `/api/tenants/[slug]/seniors/media/upload` | POST | File upload (R2/Firebase/DB) |
| `/api/tenants/[slug]/seniors/notifications` | GET | Notification counts + lists |
| `/api/tenants/[slug]/seniors/parent/*` | GET/POST | Parent page data, services |
| `/api/tenants/[slug]/seniors/practice-quizzes` | GET | Practice quiz data |
| `/api/tenants/[slug]/seniors/progress` | GET/POST | Topic progress updates |
| `/api/tenants/[slug]/seniors/quiz-attempts` | GET/POST | Quiz submission and scoring |
| `/api/tenants/[slug]/seniors/quizzes` | GET/POST/PATCH/DELETE | Quiz CRUD |
| `/api/tenants/[slug]/seniors/school-admin/*` | GET/POST | Admin dashboard, attendance, timetable |
| `/api/tenants/[slug]/seniors/student/*` | GET | Student dashboard, timetable, topic data |
| `/api/tenants/[slug]/seniors/teacher/*` | GET | Teacher dashboard, attendance |
| `/api/tenants/[slug]/seniors/topics` | GET/POST/PATCH/DELETE | Topics CRUD |
| `/api/tenants/[slug]/seniors/topics/[id]/publish` | POST | Publish topic draft |
| `/api/tenants/[slug]/seniors/topics/[id]/preview` | GET | Topic preview for teacher |
| `/api/public/seniors-media/[id]` | GET | Serve DB-stored media blobs |

---

## 5. Role & Permission Matrix

| Capability | Super Admin | School Admin | Teacher | Student | Parent |
|-----------|:-----------:|:------------:|:-------:|:-------:|:------:|
| Manage all schools | ✅ | ❌ | ❌ | ❌ | ❌ |
| Impersonate school admins | ✅ | ❌ | ❌ | ❌ | ❌ |
| Manage platform team | ✅ | ❌ | ❌ | ❌ | ❌ |
| Platform audit log | ✅ | ❌ | ❌ | ❌ | ❌ |
| Manage school settings/logo | ❌ | ✅ | ❌ | ❌ | ❌ |
| Manage students/teachers/parents | ❌ | ✅ | ❌ | ❌ | ❌ |
| Approve join requests | ❌ | ✅ | ❌ | ❌ | ❌ |
| Manage classes/subjects/academic year | ❌ | ✅ | ❌ | ❌ | ❌ |
| Build class timetable | ❌ | ✅ | ❌ | ❌ | ❌ |
| View all attendance | ❌ | ✅ | ❌ | ❌ | ❌ |
| Manage fee records | ❌ | ✅ | ❌ | ❌ | ❌ |
| Manage transport routes | ❌ | ✅ | ❌ | ❌ | ❌ |
| Manage service catalogs | ❌ | ✅ | ❌ | ❌ | ❌ |
| Manage exam schedule | ❌ | ✅ | ❌ | ❌ | ❌ |
| Post school-wide announcements | ❌ | ✅ | ✅* | ❌ | ❌ |
| Create/edit topic content | ❌ | ❌ | ✅ | ❌ | ❌ |
| Create assignments | ❌ | ❌ | ✅ | ❌ | ❌ |
| Create quizzes | ❌ | ❌ | ✅ | ❌ | ❌ |
| Mark attendance | ❌ | ✅ | ✅ | ❌ | ❌ |
| View assigned classes only | ❌ | ❌ | ✅ | ❌ | ❌ |
| Grade homework submissions | ❌ | ❌ | ✅ | ❌ | ❌ |
| View learning content | ❌ | ❌ | ❌ | ✅ | ❌ |
| Submit homework | ❌ | ❌ | ❌ | ✅ | ❌ |
| Take quizzes | ❌ | ❌ | ❌ | ✅ | ❌ |
| Use AI doubt solver | ❌ | ❌ | ❌ | ✅ | ❌ |
| View own progress | ❌ | ❌ | ❌ | ✅ | ❌ |
| View child's progress | ❌ | ❌ | ❌ | ❌ | ✅ |
| Submit leave requests | ❌ | ❌ | ❌ | ❌ | ✅ |
| Submit transport change requests | ❌ | ❌ | ❌ | ❌ | ✅ |
| Submit service selections | ❌ | ❌ | ❌ | ❌ | ✅ |

*Teachers can post class-targeted announcements; school-wide requires school-admin role.

**JWT Cookie enforcement:** Each role uses a distinct cookie. Middleware checks cookie presence and role-tenant match before serving any page. Server loaders re-verify at the data-fetch layer.

---

## 6. Database & API Overview

### Database Models Summary (PostgreSQL via Prisma)

| Model | Purpose | Key Fields |
|-------|---------|------------|
| `Tenant` | School / organisation record | `slug`, `status`, `enabledProducts[]`, `brandColor` |
| `PlatformUser` | All users (student/teacher/parent/admin) | `userType`, `tenantId`, `email`, `passwordHash` |
| `PlatformSuperAdmin` | Platform-level admin | `email`, `passwordHash`, `isActive` |
| `PlatformAuditLog` | Immutable audit trail | `actorId`, `action`, `tenantId`, `metadata` |
| `SeniorsAcademicYear` | Academic year per school | `label`, `isActive`, `isArchived` |
| `SeniorsClass` | Class (e.g. Class 7A) | `name`, `section`, `board`, `sortOrder` |
| `SeniorsSubject` | Subject per class | `name`, `classId` |
| `SeniorsChapter` | Chapter per subject | `number`, `name` |
| `SeniorsTopic` | Topic per chapter | `slug`, `title`, `learningObjective`, `teacherExplanation`, `diagrams`, `contentStatus`, plus draft fields |
| `SeniorsTopicContent` | Rich content blocks per topic | `contentType`, `body`, `fileUrl`, `bodyFormat` |
| `SeniorsTopicProgress` | Student progress per topic | `progressPercent`, `isCompleted`, `lastVisitedAt` |
| `SeniorsQuiz` | Quiz per topic | `questions` (JSON), draft fields, `status` |
| `SeniorsQuizAttempt` | Student quiz submission | `score`, `maxScore`, `answers` (JSON) |
| `SeniorsAssignment` | Homework assignment | `dueAt`, `targetClassId`, `attachmentUrls[]` |
| `SeniorsAssignmentSubmission` | Student homework submission | `status`, `answerText`, `score`, `feedback` |
| `SeniorsExam` | Scheduled exam | `examAt`, `subjectName`, `targetClassId` |
| `SeniorsAnnouncement` | School/teacher announcement | `audienceType`, `audienceRoles`, `targetClassIds` |
| `SeniorsAiThread` | AI doubt conversation thread | `studentId`, `topicId` |
| `SeniorsAiMessage` | Individual AI chat message | `role`, `content`, `sources` (JSON) |
| `SeniorsStudentGamification` | Per-student streaks and coins | `currentStreak`, `longestStreak`, `coins` |
| `SeniorsGamificationEvent` | Daily coin events | `kind`, `coins`, `day` |
| `SeniorsTimetableSlot` | Class timetable entry | `classId`, `dayOfWeek`, `periodIndex`, `startTime`, `endTime` |
| `SeniorsPersonalTimetableSlot` | Student personal timetable | `studentId`, `dayOfWeek` |
| `SeniorsAttendance` | Daily attendance record | `studentId`, `date`, `status`, `markedById` |
| `SeniorsLeaveRequest` | Parent leave application | `fromDate`, `toDate`, `reason`, `status` |
| `SeniorsFeeRecord` | Student fee entry | `amount`, `dueDate`, `status`, `receiptNo` |
| `SeniorsTransportRoute` | Bus route | `stops` (JSON), `vehicleNo`, `driverPhone` |
| `SeniorsStudentTransport` | Student-route assignment | `stopName`, `pickupTime` |
| `SeniorsParentChild` | Parent-student link | `parentId`, `studentId` |
| `SeniorsSchoolSettings` | School branding/config | `schoolName`, `logoUrl`, `primaryColor`, `markingScheme` |
| `SeniorsServiceCatalog` | Service options catalog | `type`, `items` (JSON), `isOpen` |
| `SeniorsServiceSelection` | Parent service selection | `selections` (JSON), `totalAmount`, `status` |
| `SeniorsMediaFile` | DB-stored media blob | `bytes`, `mimeType`, `sizeBytes` |
| `SeniorsAnalyticsEvent` | App analytics events | `eventType`, `userId`, `role`, `metadata` |
| `SeniorsTeacherAssignment` | Teacher→class→subject link | `teacherId`, `classId`, `subjectId` |
| `SeniorsJoinRequest` | Pending user registration | `role`, `email`, `passwordHash`, `status` |
| `SeniorsTeacherUpdate` | Teacher micro-update/post | `teacherName`, `message`, `avatarUrl` |

**Total models: 33+**  
**All school data models include `tenantId` for isolation.**  
**Cascading deletes are set on all child-of-tenant relationships.**

### API Security Pattern

All tenant-scoped APIs follow this pattern:
```
1. Extract role cookie from request headers
2. Verify JWT → { userId, tenant, role }
3. Check tenant matches URL slug
4. Check role is allowed for endpoint
5. Scope all DB queries by tenantId
6. Return data
```

This is implemented in `src/infrastructure/seniors/seniors-api-auth.ts` and called consistently across all `/api/tenants/[slug]/seniors/*` routes.

---

## 7. Functional Verification Results

> **Note:** No running database was available. Verification is based on static code analysis of API handlers, component data flows, and seed scripts. Claims of "working" mean the implementation is complete end-to-end in code; runtime testing requires a live PostgreSQL instance.

### ✅ Fully Implemented (code-complete, end-to-end)

| Feature | Evidence |
|---------|---------|
| Multi-role JWT authentication | Full cookie lifecycle in `seniors-auth-session.ts`, guards in `middleware.ts` and `role-server.ts` |
| Email OTP login | `request-email-otp/route.ts` → Resend API → `verify-email-otp/route.ts` |
| SMS OTP login | `msg91-otp-service.ts` integrated in login route |
| Password login + forgot password | `login/route.ts` + bcrypt, full reset flow in `forgot-password/*` |
| Join request flow | `seniors-join-requests.ts`, approval/rejection emails, `activate-approved/route.ts` |
| Student home dashboard | `StudentHomePage.tsx` + `student/page/route.ts` — real DB data: homework, exams, announcements, streak |
| Continue Learning card | `continue-learning.ts` — priority algorithm implemented and tested in seed scripts |
| Curriculum browser (Learn) | `StudentLearnPage.tsx` + subjects/chapters/topics from DB |
| Topic page with notes + diagrams | `StudentTopicPage.tsx` (41 KB) — full implementation |
| AI doubt solver (topic-grounded) | `ai-doubt-solver.ts` (22 KB) — Gemini/OpenAI/Ollama routing, topic context injection, thread persistence |
| Quiz taking + scoring | `quiz-attempts/route.ts` + `StudentExamPrepPage.tsx` — real attempt persistence |
| Topic progress tracking | `progress/route.ts` → `SeniorsTopicProgress` |
| Gamification (streaks + coins) | `gamification.ts` + `SeniorsStudentGamification` + `SeniorsGamificationEvent` |
| Leaderboard | `SeniorsSchoolLeaderboard.tsx` — real per-school coin rankings |
| Homework list + submission | `StudentHomeworkClients.tsx` (42 KB) + `homework/route.ts` |
| Homework grading by teacher | `TeacherWorkspaceClients.tsx` — grade entry + score + feedback |
| Teacher Topic Studio | `TeacherTopicStudio.tsx` (91 KB) — TinyMCE editor, diagrams, draft/publish |
| Teacher attendance marking | `TeacherAttendancePanel.tsx` + `teacher/attendance/route.ts` |
| Teacher dashboard | `TeacherDashboardPage.tsx` — class summary, recent content, student activity |
| Announcements (create/view) | Full CRUD in API + UI for teacher and school admin |
| School admin dashboard | `SchoolAdminDashboardPage.tsx` — real stats |
| School admin: students | Add, edit, approve join requests, roll numbers |
| School admin: teachers | Add, assign classes/subjects |
| School admin: classes/subjects | CRUD |
| School admin: timetable | `SchoolAdminTimetablePanel.tsx` + `seniors-timetable.ts` (15 KB) |
| School admin: attendance view | `SchoolAdminAttendancePanel.tsx` |
| School admin: fees | Fee record CRUD per student |
| School admin: transport | Routes, stops, driver info, student assignments |
| School admin: exams | Exam schedule creation |
| School admin: settings | Logo upload, branding colour, marking scheme |
| Parent dashboard | `ParentDashboardPage.tsx` (16 KB) — child overview |
| Parent: homework view | Real homework items for linked child |
| Parent: attendance view | Child attendance records |
| Parent: timetable | Child timetable |
| Parent: announcements | Filtered announcements |
| Parent: fees | Child fee records |
| Parent: transport | Route info + change request |
| Parent: leave requests | Submit + status tracking |
| Parent: service catalogs | Uniform/elective/hobby/books — `ParentServicesPages.tsx` (20 KB) |
| Platform super-admin panel | Full school management, branding, impersonation, audit log |
| File uploads | R2/Firebase/DB routing in `seniors-upload.ts` |
| School-logo upload | Via super-admin and school settings |
| Analytics event tracking | `analytics-tracker.ts` → `SeniorsAnalyticsEvent` |

### ⚠️ Partially Implemented

| Feature | Status | Evidence |
|---------|--------|---------|
| Exam results / marks entry | Schema exists (`SeniorsExam`), schedule UI exists, but **no marks-entry UI or API endpoint** found | `SeniorsExam` has no `results` or `marks` relation; parent `/test-results` page renders data from assignment scores only |
| Report cards | No model, no UI, no API | Completely absent from schema and routes |
| Student search | Route exists (`/student/search`), page renders | Search implementation in `search.ts` is minimal (838 bytes); full-text search not implemented |
| Notification push | Badge count is polled via `notifications/route.ts`; **no FCM/WebPush implementation** | Firebase SDK imported for Storage only; no messaging setup |
| Parent: lesson plan | Route exists (`/parent/lesson-plan`) | Renders via `ParentSectionRoute.tsx` — likely shows topic content; actual lesson plan data model absent |
| Parent: test results | Route exists | Shows data from assignment scores; exam marks absent |

### ❌ Not Implemented

| Feature | Notes |
|---------|-------|
| Classes 1–3 early-years experience | No ClassDojo-style features anywhere in codebase |
| Student portfolios | No model or UI |
| Classroom stories/photos | No model or UI |
| Positive behaviour / habit tracking | No model or UI |
| Social-emotional learning | No model or UI |
| Payment gateway integration | Fee records exist; `paymentLink` is a plain string — no Razorpay/Stripe/UPI integration |
| Report card generation (PDF) | No model, no generator |
| Exam marks entry | No result-entry form or API |
| Parent-teacher direct messaging (DM) | Only announcements exist; no 1-to-1 chat |
| Mobile app | Web only |
| Real-time push notifications | No FCM/WebPush |
| Subject-wise marks ledger | No teacher grade book beyond homework scores |

### ❓ Unable to Verify (requires live environment)

- Actual email delivery via Resend
- SMS OTP delivery via MSG91
- R2 / Firebase Storage file serving
- AI response quality and grounding accuracy
- Database migration state
- Login flows end-to-end

---

## 8. Bugs, Security Concerns & Technical Debt Register

### 🔴 Critical / High

| ID | Severity | Finding | File | Evidence |
|----|----------|---------|------|---------|
| SEC-01 | HIGH | **No CSRF protection** on mutation API routes. JWT cookie auth alone is not sufficient; a cross-origin POST can carry the cookie. | All `route.ts` POST handlers | No `Origin` or `Referer` check; no CSRF token |
| SEC-02 | HIGH | **No rate limiting** on login or OTP endpoints. Brute-force attacks on `/api/auth/seniors/login` and `/api/auth/seniors/request-email-otp` are unrestricted. | `login/route.ts`, `request-email-otp/route.ts` | No IP throttling or attempt counting |
| SEC-03 | HIGH | **Media blob stored in PostgreSQL** (`SeniorsMediaFile.bytes Bytes`). For schools without R2/Firebase configured, uploaded images are written to the main database as raw bytes. This will degrade database performance as content grows. | `src/infrastructure/storage/seniors-db-storage.ts` | Fallback path in `seniors-upload.ts` |
| SEC-04 | MEDIUM | **No row-level security (RLS) in PostgreSQL.** All tenant isolation is application-layer only. A bug in tenantId scoping would expose cross-school data. | Schema-wide | No `CREATE POLICY` statements in schema |
| SEC-05 | MEDIUM | **`SHOW_DEV_OTP=false` default** but code path exists to return OTP in API response. If accidentally enabled in production, OTP bypass is trivial. | `request-email-otp/route.ts` | `SHOW_DEV_OTP` env flag |

### 🟡 Medium

| ID | Severity | Finding | File |
|----|----------|---------|------|
| BUG-01 | MEDIUM | `SeniorsMediaFile` stores full binary blobs in the database with no size cap enforcement at DB level (only application-side check). | `seniors-db-storage.ts`, `academy-image-limits.ts` |
| BUG-02 | MEDIUM | `SeniorsExam` has no result/marks model. Parent "test results" page shows data, implying it re-uses assignment scores — misleading for parents expecting exam marks. | `src/app/[tenant]/(seniors)/parent/test-results/page.tsx` |
| DEBT-01 | MEDIUM | `SchoolAdminSectionPages.tsx` is **207 KB** in a single file. This mega-component is a maintainability risk and may cause slow TypeScript compilation. | `src/presentation/components/templates/seniors/school-admin/SchoolAdminSectionPages.tsx` |
| DEBT-02 | MEDIUM | `TeacherWorkspaceClients.tsx` is **95 KB** in a single file. Same concern. | `src/presentation/components/templates/seniors/teacher/TeacherWorkspaceClients.tsx` |
| DEBT-03 | MEDIUM | `TeacherTopicStudio.tsx` is **91 KB**. | Same concern. |
| DEBT-04 | MEDIUM | No formal automated test suite. Only two script-based test files exist: `test-seniors-logic.mjs` (2 KB) and `test-seniors-e2e-production.mjs` (38 KB, hits live server). No Jest/Vitest unit tests. | `scripts/` |

### 🟢 Low / Notes

| ID | Severity | Finding |
|----|----------|---------|
| DEBT-05 | LOW | `globals.css` is 20 KB — likely contains substantial custom CSS alongside Tailwind. Should be audited for redundancy as Tailwind v4 covers most utility needs. |
| DEBT-06 | LOW | `SeniorsTopic.diagrams` is stored as raw JSON `[]` with no schema enforcement. Diagram structure must be maintained at application layer. |
| DEBT-07 | LOW | `SeniorsQuiz.questions` is stored as JSON — no schema validation. Malformed question JSON would silently produce broken quiz UI. |
| NOTE-01 | INFO | The `Design_Only_Starter.html` (373 KB) and `framer-landing.html` (716 KB) are large static HTML files used as design references and embedded landing pages. They are not part of the app logic but add significant repository size. |

---

## 9. Seniors Compatibility Matrix

### A. Student Experience

| Requirement | Status | Notes |
|-------------|--------|-------|
| Personalised learning dashboard | ✅ **Implemented** | `StudentHomePage.tsx` — real data, homework, exams, streak |
| Curriculum / subjects / topics | ✅ **Implemented** | Full hierarchy: class → subject → chapter → topic |
| Notes, diagrams, revision checklist | ✅ **Implemented** | `StudentTopicPage.tsx` — rich HTML notes, KaTeX math, diagrams |
| Practice quizzes | ✅ **Implemented** | Per-topic quizzes with scoring |
| AI doubt solver (school-content-grounded) | ✅ **Implemented** | Topic context injected into AI prompt; Gemini/OpenAI/Ollama |
| Continue Learning / progress persistence | ✅ **Implemented** | `continue-learning.ts` priority algorithm + `SeniorsTopicProgress` |
| Assignments / homework tracking | ✅ **Implemented** | Full submission + grading flow |
| Academic tracking | ✅ **Implemented** | Progress charts, quiz scores, homework status |
| Leaderboard / gamification | ✅ **Implemented** | Streaks, coins, school leaderboard |

### B. Teacher Workspace

| Requirement | Status | Notes |
|-------------|--------|-------|
| Teacher dashboard | ✅ **Implemented** | Class overview, recent content, student activity |
| Classes / sections / subject assignments | ✅ **Implemented** | `SeniorsTeacherAssignment` — teacher scoped to class+subject |
| Topic Studio / content uploads | ✅ **Implemented** | `TeacherTopicStudio.tsx` — TinyMCE, diagrams, draft/publish |
| Homework creation | ✅ **Implemented** | Full create/edit/due date/attachments |
| Quiz creation | ✅ **Implemented** | Per-topic quiz builder |
| Attendance marking | ✅ **Implemented** | Daily bulk mark UI |
| Student progress overview | ✅ **Implemented** | Student list with per-topic completion in teacher dashboard |
| Exam schedule creation | ⚠️ **Partial** | Exams created by school admin; teacher cannot create directly |
| Exam result entry / grade book | ❌ **Missing** | No marks-entry form or API |
| Parent communication | ⚠️ **Partial** | Announcements only; no DM |
| Student learning-gap insights | ⚠️ **Partial** | Progress % visible; no AI-generated gap analysis |
| Timetable view | ⚠️ **Partial** | Timetable managed by admin; teacher sees class timetable via dashboard |

### C. School Management

| Requirement | Status | Notes |
|-------------|--------|-------|
| Admissions / student records | ✅ **Implemented** | Student CRUD, join requests, roll numbers |
| Teacher / staff management | ✅ **Implemented** | Teacher add/edit, class-subject assignments |
| Classes / sections / academic years | ✅ **Implemented** | Full CRUD |
| Timetable administration | ✅ **Implemented** | `SchoolAdminTimetablePanel.tsx` — visual builder |
| Attendance administration | ✅ **Implemented** | School-wide view + monthly summaries |
| Examination schedule | ✅ **Implemented** | Exam date/subject/class management |
| Examination result / report card | ❌ **Missing** | No marks ledger, no PDF report card |
| Fee management | ✅ **Implemented** | Record CRUD, status tracking |
| Payment processing | ❌ **Missing** | `paymentLink` is a plain string; no gateway |
| School-wide analytics | ⚠️ **Partial** | `SeniorsAnalyticsEvent` events stored; no dashboard visualisation |
| School settings / branding | ✅ **Implemented** | Logo, colour, tagline, marking scheme |
| Parent communication tools | ⚠️ **Partial** | Announcements; no direct messaging |

### D. Parent Experience

| Requirement | Status | Notes |
|-------------|--------|-------|
| Linked-child access | ✅ **Implemented** | `SeniorsParentChild`, multi-child switch |
| Academic progress view | ✅ **Implemented** | Homework, quiz scores, topic progress |
| Homework tracking | ✅ **Implemented** | Full list with status |
| Attendance view | ✅ **Implemented** | Daily records with monthly summary |
| Exam schedule | ✅ **Implemented** | Upcoming exam list |
| Exam results | ⚠️ **Partial** | Shows homework scores; true exam marks absent |
| Teacher announcements | ✅ **Implemented** | Filtered by child's class |
| Leave requests | ✅ **Implemented** | Submit + status tracking |
| Transport details | ✅ **Implemented** | Route, stop, driver info |
| Transport change requests | ✅ **Implemented** | Submit request → admin reviews |
| Service selections (uniform/elective/books) | ✅ **Implemented** | Full catalog + selection flow |
| Timetable | ✅ **Implemented** | Child's class timetable |
| Parent-teacher DM | ❌ **Missing** | No 1-to-1 messaging |

### E. Classes 1–3 Early Years (ClassDojo-inspired)

| Requirement | Status | Notes |
|-------------|--------|-------|
| ClassDojo-inspired community | ❌ **Missing** | No concept exists in codebase |
| Positive behaviour / habit tracking | ❌ **Missing** | No model or UI |
| Social-emotional learning | ❌ **Missing** | No model or UI |
| Student portfolios | ❌ **Missing** | No model or UI |
| Classroom stories / photographs | ❌ **Missing** | No model or UI |
| Teacher-parent engagement | ⚠️ **Partial** | Announcements only; no story feed |

**This entire dimension requires new development.** It is architecturally feasible to add within the existing multi-tenant system (new DB models, new role routes), but represents a significant feature surface.

### F. Product Experience

| Requirement | Status | Notes |
|-------------|--------|-------|
| Apple-inspired premium UI | ✅ **Implemented** | Clean Tailwind components, custom CSS, cohesive design system in `SeniorsUi.tsx` and `globals.css` |
| Segmented navigation / structured workspaces | ✅ **Implemented** | `SeniorsPortalLayout.tsx` — sidebar nav, segmented header, role-specific chrome |
| Netflix Continue Learning | ✅ **Implemented** | Priority card algorithm fully implemented |
| Role-specific interfaces | ✅ **Implemented** | Four distinct portals: student, teacher, school admin, parent |
| One connected school ecosystem | ✅ **Implemented** | All roles operate on same school data, same tenant |
| School branding / theming | ✅ **Implemented** | Per-school colour and logo via `SeniorsSchoolSettings` |
| Responsive design | ⚠️ **Partial** | Tailwind responsive classes used; no dedicated mobile layout or PWA; some large pages may not be mobile-optimised |

---

## 10. Integration Feasibility & Architectural Gaps

### What to Retain (keep exactly as-is)

| Component | Reason |
|-----------|--------|
| Database schema (`schema.prisma`) | Comprehensive, well-normalised, correct cascade rules |
| Multi-tenant isolation architecture | Correct tenantId scoping throughout |
| JWT auth system | Solid, role-aware, multi-cookie design |
| Middleware routing | Clean rewrite logic, legacy redirect support |
| AI doubt solver | Complete, provider-agnostic, topic-grounded |
| Gamification engine | Well-structured, isolated logic |
| Continue Learning algorithm | Well-tested, clean implementation |
| Topic Studio (TinyMCE + diagrams) | Sophisticated content editor |
| Parent services catalog system | Flexible enough for future service types |
| Storage abstraction | R2/Firebase/DB fallback is production-ready |

### What to Extend (add to, not replace)

| Component | Extension Needed |
|-----------|-----------------|
| `SeniorsExam` model | Add `SeniorsExamResult` model: `{ examId, studentId, subject, marks, maxMarks, grade }` |
| Parent portal | Add direct-message thread model and UI |
| Teacher workspace | Add exam result entry form; link to `SeniorsExamResult` |
| Analytics | Build admin analytics dashboard on top of `SeniorsAnalyticsEvent` |
| School admin | Add report card generator (PDF export) using accumulated `SeniorsExamResult` rows |
| Notifications | Wire Firebase Cloud Messaging for real-time push; `firebase-admin` already installed |
| Fee management | Integrate Razorpay or Stripe; replace `paymentLink` string with structured payment record |
| Search | Implement full-text PostgreSQL `tsvector` search in `search.ts` |

### What to Redesign (significant rework needed)

| Component | Issue | Recommendation |
|-----------|-------|----------------|
| `SchoolAdminSectionPages.tsx` (207 KB) | Single-file mega-component | Split into one file per section: `StudentsPanel.tsx`, `TeachersPanel.tsx`, etc. |
| `TeacherWorkspaceClients.tsx` (95 KB) | Single-file mega-component | Split into sub-panels |
| `TeacherTopicStudio.tsx` (91 KB) | Single-file mega-component | Split into step components |
| Security: CSRF | No CSRF protection | Add `SameSite=Strict` on cookies (may already be set — verify) or add CSRF token middleware |
| Security: Rate limiting | No login throttle | Add Redis-backed rate limiter or Vercel Edge rate limit middleware |

### What to Add (new development required)

| Feature | Effort Estimate | Dependencies |
|---------|----------------|-------------|
| **Early Years (Cl. 1–3)** portal with ClassDojo features | Large (2–3 months) | New DB models: `SeniorsClassroomStory`, `SeniorsPortfolio`, `SeniorsHabitRecord` |
| **Student portfolio** system | Medium (3–4 weeks) | New model, photo upload (R2 already set up) |
| **Exam result / marks ledger** | Medium (3–4 weeks) | New model + teacher entry UI + parent view |
| **Report card PDF generation** | Medium (2–3 weeks) | Node PDF library (e.g. `pdfkit` or `puppeteer`) |
| **Payment gateway** | Medium (2–4 weeks) | Razorpay / Stripe SDK + webhook handler |
| **Parent-teacher DM** | Medium (3–4 weeks) | New model + real-time (Polling or Supabase Realtime/FCM) |
| **Push notifications** | Small (1–2 weeks) | FCM setup; `firebase-admin` already installed |
| **Analytics dashboard** | Small (2 weeks) | Use existing `SeniorsAnalyticsEvent` data |
| **CSRF protection** | Small (3–5 days) | Middleware update |
| **Rate limiting** | Small (3–5 days) | Upstash Redis or Vercel middleware |

### Architectural Conflicts / Migration Risks

| Risk | Severity | Mitigation |
|------|----------|-----------|
| DB media blobs (`SeniorsMediaFile`) growing unboundedly | HIGH | Mandate R2 for all new schools; run migration to move existing blobs to R2 |
| Mega-component files making feature additions slow | MEDIUM | Incrementally split on each feature touch |
| No RLS in PostgreSQL | MEDIUM | Acceptable for current scale; add RLS as a future hardening step |
| `SeniorsExam` schema change required for marks | LOW | Additive (new model, no changes to existing model) — no breaking migration |

---

## 11. Recommended Phased Development Roadmap

### Phase 0 — Environment & Security Hardening (Week 1–2)

**Prerequisite before any new features ship.**

| Task | Priority |
|------|----------|
| Set up local development environment with PostgreSQL | P0 |
| Run `pnpm db:migrate` and `pnpm db:seed-seniors-full` | P0 |
| Verify all four role portals load and function | P0 |
| Configure R2 or Firebase Storage (remove DB blob fallback dependency) | P0 |
| Add CSRF protection to all mutation routes | P1 |
| Add rate limiting to auth endpoints | P1 |
| Confirm `SameSite=Strict` on all auth cookies | P1 |
| Run `pnpm typecheck` and fix all TypeScript errors | P1 |
| Run `pnpm lint` and fix errors | P1 |

**Acceptance criteria:** All portals working, auth secure, no TypeScript errors.

---

### Phase 1 — Complete Core Academic Features (Weeks 3–8)

| Task | File(s) to Create/Modify | Effort |
|------|--------------------------|--------|
| Exam result model (`SeniorsExamResult`) | `schema.prisma` + migration | 1 day |
| Teacher: marks entry form for exams | New component in `TeacherWorkspaceClients` | 3–4 days |
| Parent: exam results page (real data) | `ParentSectionPages.tsx` section | 2 days |
| School admin: marks/results overview | New section in `SchoolAdminSectionPages.tsx` | 2 days |
| Report card PDF generation | New API route + `pdfkit` or `puppeteer` | 1 week |
| Analytics dashboard for school admin | New section using `SeniorsAnalyticsEvent` | 1 week |
| Full-text search implementation | `src/application/seniors/search.ts` | 3 days |
| Split mega-components into sub-files | Refactor task (no new features) | 1 week |

**Acceptance criteria:** Teachers can enter marks; parents see real results; report cards downloadable; admin sees analytics.

---

### Phase 2 — Communication & Engagement (Weeks 9–12)

| Task | Effort |
|------|--------|
| Firebase Cloud Messaging setup + notification delivery | 1 week |
| Parent-teacher direct messaging model + UI | 1 week |
| Payment gateway (Razorpay recommended for India) | 1 week |
| Fee payment link → payment record migration | 3 days |
| Teacher: learning-gap insights panel | 1 week |

**Acceptance criteria:** Parents receive push notifications; parent-teacher DMs work; online fee payments confirmed.

---

### Phase 3 — Early Years Portal (Classes 1–3) (Weeks 13–22)

| Task | Effort |
|------|--------|
| New DB models: `SeniorsClassroomStory`, `SeniorsHabitRecord`, `SeniorsPortfolioItem` | 1 week |
| ClassDojo-style teacher dashboard for early years | 2–3 weeks |
| Habit tracking: teacher marks + parent view | 1 week |
| Classroom stories: photo upload + feed | 1–2 weeks |
| Student portfolio: teacher uploads + parent view | 1 week |
| Social-emotional learning content module | 2 weeks |
| Early years parent portal enhancements | 1–2 weeks |

**Acceptance criteria:** Class 1–3 teachers can post stories, track habits, build portfolios; parents engage via app.

---

### Phase 4 — Polish & Scale (Weeks 23–28)

| Task | Effort |
|------|--------|
| PWA support (manifest + service worker) | 1 week |
| Mobile layout optimisation | 2 weeks |
| PostgreSQL RLS implementation | 1 week |
| Performance: dashboard query optimisation + DB indexes audit | 1 week |
| Formal test suite (Vitest unit tests for business logic) | 2 weeks |
| Accessibility audit and fixes | 1 week |

**Acceptance criteria:** App works well on mobile; test coverage >50%; security hardened.

---

## 12. Unverified Areas & Remaining Questions

### Cannot Verify Without Live Environment

| Area | Why Unverifiable |
|------|-----------------|
| Email delivery (Resend) | No live API key |
| SMS OTP delivery (MSG91) | No live credentials |
| R2 file serving | No bucket configured |
| AI response quality | No Gemini/OpenAI key |
| Full login flow end-to-end | No PostgreSQL instance |
| Database migration state | Cannot run Prisma against live DB |
| Join request email templates | Resend template not inspectable |

### Open Questions for Developers

1. **Is there an existing production database?** If yes, what migration state is it in? Can `prisma migrate status` be run against it?
2. **Which storage provider is configured in production?** R2, Firebase, or DB blobs?
3. **Is MSG91 phone OTP actively used or just email OTP?** Affects onboarding flow decisions.
4. **What is the intended AI provider for production?** Gemini is the default; is a key provisioned?
5. **Are there any schools already onboarded (live tenants)?** Affects migration risk.
6. **What is `Design_Only_Starter.html`?** A design mockup from the original designer — is it still the design reference?
7. **Is the Framer landing page (`framer-landing.html`) actively maintained in Framer, or has development moved to the Next.js `SeniorsLanding.tsx`?** Two landing pages exist simultaneously.
8. **Is Class 4 in scope for the ClassDojo-style early years experience?** The brief says "potentially Class 4."
9. **Is there a need for multi-language support (Hindi/regional languages)?** No i18n infrastructure exists.
10. **Is there an SLA or deployment target?** Needed for Phase 0 environment setup.

---

*End of audit. This document was generated by static code analysis of the delivered repository. No application code was modified, deleted, or refactored during this audit.*

