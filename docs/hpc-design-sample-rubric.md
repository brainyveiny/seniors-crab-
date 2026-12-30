# Holistic Progress Card (HPC) — Design-Only Sample & Rubric

> **Status: DESIGN-ONLY.** No schema, API, or UI implementation until at least one pilot school explicitly requests HPC.

## Alignment (NCF-SE / NEP 2020)
A 360-degree view complementing the implemented `SeniorsExamResult` term report card — without adding grading burden on teachers during initial pilot rollout.

## Proposed Rubric Dimensions (3 levels: Beginner / Proficient / Advanced)
| Domain | Sample Indicators | Data Source (existing/reused) |
|---|---|---|
| **Scholastic** | Conceptual clarity, problem solving, exam performance | `SeniorsExamResult`, `SeniorsQuizAttempt`, `SeniorsAssignmentSubmission` |
| **Attendance & Regularity** | Term attendance percentage, punctuality | `SeniorsAttendance` |
| **Classroom Engagement** | Lab participation, observations | `SeniorsTeacherObservation` |
| **Co-scholastic & Values** | Teamwork, curiosity, responsibility | Teacher dropdown (no free-text minor notes required) |
| **Student Self-Reflection** | "What I learned / goal for next term" | Optional opt-in prompt (no AI processing) |
| **Parent Reflection** | "Observed strengths / support needed at home" | Optional guardian input via Parent portal |

## Sample Scale
- **Stream / Beginner:** Needs guided support to demonstrate the indicator.
- **Mountain / Proficient:** Independently meets class-level expectation.
- **Sky / Advanced:** Consistently extends understanding and helps peers.

## Data-Safety Rules Before Any Implementation
- Requires active `core_academic` guardian consent.
- No sensitive psychological/clinical profiling or automated scoring.
- Printable via the same `@media print` pattern used by `ParentReportCardPage`.
