<p align="center">
  <img src="public/assets/seniors/seniors-logo.png" alt="Seniors logo" width="100" />
</p>

<h1 align="center">Seniors.</h1>

<p align="center"><strong>School, beyond the classroom.</strong></p>
<p align="center">A school-first digital academic platform by Crab.<br />
Built to bring the same quality of learning to different schools, devices and circumstances.</p>

<p align="center">
  <a href="https://seniors-crab.vercel.app/seniors">Explore Seniors</a> ·
  <a href="https://seniors-crab.vercel.app/seniors/for/student">Student experience</a> ·
  <a href="#development">Developer setup</a>
</p>

<p align="center">
  <code>Next.js</code> &nbsp; <code>React</code> &nbsp; <code>TypeScript</code> &nbsp; <code>PostgreSQL</code> &nbsp; <code>Prisma</code>
</p>

---

## What is Seniors?

A lesson does not end when the school bell rings. Students need a way to revisit what their own teacher explained, practise it, understand their mistakes and see what to learn next. Teachers need a manageable way to publish material, review work and communicate progress. Parents need visibility without having to chase several different apps.

Seniors brings those academic workflows into one school-specific workspace. It is designed to complement teachers and existing school systems, rather than replace them.

Our aim is to bridge the gap between a traditional blackboard classroom and a modern digital classroom, without making expensive devices a requirement.

## The experience

| Workspace | What it is designed to do |
| :-- | :-- |
| **Student** | Follow lessons, revisit notes, submit classwork, practise for exams, review feedback and track progress. |
| **Teacher** | Organise class content, assignments, quizzes, attendance and grading. |
| **Parent** | Follow their linked child's school activities, attendance, assignments and academic progress. |
| **School administration** | Manage school accounts, classes, subjects, academic schedules and school services. |
| **Crab Control** | Manage school onboarding and platform-level operations. |

The student portal is the first product experience being refined. The visual direction is a calm, responsive workspace with clear navigation, readable academic content and distinct sections for learning, classwork, exam preparation, progress and Studio. The [student experience](https://seniors-crab.vercel.app/seniors/for/student) is the best way to explore that interface directly.

### A typical learning workflow

1. A teacher publishes a lesson and accompanying practice.
2. A student opens the assigned material, revisits it, and submits their work.
3. The teacher reviews the submission and returns a grade or feedback.
4. Students see the result and parents can follow the appropriate academic information.

The platform is designed around school-owned content and academic relationships, with help and guidance tied to the student's classroom context.

## Technology

| Layer | Technology |
| :-- | :-- |
| Web application | Next.js App Router, React, TypeScript |
| Interface | Tailwind CSS, accessible components, responsive layouts |
| Server | Next.js server components and route handlers |
| Database | PostgreSQL (hosted through Supabase), Prisma ORM |
| Hosting | Vercel |
| Verification | GitHub Actions, isolated PostgreSQL integration tests and browser rehearsals |

```mermaid
flowchart LR
    A["Students · Teachers · Parents"] --> UI["Seniors web workspace"]
    B["School & platform administrators"] --> UI
    UI --> APP["Next.js application"]
    APP --> LOGIC["Academic services and role authorization"]
    LOGIC --> DB[("PostgreSQL / Prisma")]
    LOGIC --> MEDIA["Media and optional service integrations"]
```

The architecture separates the interface, application services, domain logic and infrastructure. Each school is treated as a separate tenant, with authorization based on the user's role and school relationships.

## Repository structure

```text
src/
  app/              Routes, pages and API handlers
  application/      Application workflows and services
  domain/           Academic entities and domain logic
  infrastructure/   Database and service integrations
  presentation/     Components, layouts and UI
  shared/           Shared utilities
prisma/             Database schema and migrations
public/             Static assets
scripts/            Development, fixture and verification scripts
docs/               Engineering notes and release guidance
.github/workflows/  Automated checks
```

## Development status

Seniors is under active development. A public demonstration is available; it is not a claim that the platform is ready for a real-student rollout.

| Area | Status |
| :-- | :-- |
| School-specific learning, assignments, quizzes and feedback | Implemented; core synthetic workflows exercised |
| Student, teacher, parent and administrative workspaces | Implemented; broader workflow and device verification continues |
| Responsive web and installable-app experience | Being verified across screen sizes and devices |
| Smart Notes, lesson playback and progress | In development and refinement |
| Seniors Messages and live AI | Gated; not publicly enabled for real students |
| Offline Smart Lessons and TV classroom mode | Planned; separate formative work |
| Child privacy, recovery and school-pilot readiness | Release gates remain; synthetic testing only |

Design ambitions and engineering candidates are deliberately distinguished from released functionality.

## Development

**Prerequisites:** Node.js 22, npm, Git and a disposable PostgreSQL database. The CI environment uses Node.js 22.

```bash
git clone https://github.com/brainyveiny/seniors-crab-.git
cd seniors-crab-
```

Copy `.env.example` to a local `.env`, configure the isolated development database and a fresh development authentication secret, and follow the [staging guidance](docs/seniors-staging-gate.md). Do not use production database credentials or real student records.

```bash
npm ci
npm run db:generate
npm run typecheck
npm run test:seniors
npm run dev
```

Open [http://localhost:3000/seniors](http://localhost:3000/seniors). Database setup, migrations and fixtures must be run only against an explicitly selected disposable development database. The example environment file and test scripts document required configuration.

### Verification

```bash
npm run typecheck
npm run test:seniors
npm run build
```

See the [GitHub Actions workflow](.github/workflows/seniors-tests.yml) for additional regression, fresh-database and integration checks. A passing local test does not establish production readiness.

## Responsible development

Seniors is built for a school environment where personal information and access must be handled carefully. Work is tested with synthetic accounts and data. Feature availability is controlled through release gates; optional live AI and encrypted messaging remain gated until their operational and safety requirements are met.

See [staging and release guidance](docs/seniors-staging-gate.md) and [privacy lifecycle notes](docs/seniors-privacy-retention-lifecycle.md) for the current engineering boundaries. Never commit credentials, real student information or private media.

---

<p align="center"><strong>Built by Crab.</strong><br />
One academic experience, across different classrooms.</p>
