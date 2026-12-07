# Pilot blockers from the December 7 cross-check

Source: the attached read-only audit, checked against preview branch baseline `83da81f`. These are source-review findings, not live exploitation or full test coverage. A green build and the fake-student rehearsal are not a production clearance.

| Priority | Finding | What is actually confirmed | Exit check |
|---|---|---|---|
| Block pilot | Practice rich-media rendering | The HTML is sanitized, then rewritten by a media embed normalizer. The rewrite is not a trusted sink. Other reported media sinks need individual review. | Validate supported media IDs and URL protocols; make sanitization the final boundary; preserve normal video rendering. |
| Block pilot | School-admin account actions | Suspension/reactivation/reset controls send actions with no matching admin dispatcher. A missing suspension table also has an allow fallback. | Wire and authorize the actions, make credential changes and invalidation atomic, and verify normal admin/student lifecycles in a disposable school. |
| Block pilot | Assignment visibility | The assignment API can fall back to school-wide access when a teacher has no assignments and retrieves student submission content. Wellness is separately tightened in this batch. | Deny unassigned teachers and enforce current class/subject access for assignment reads, creation and grading. |
| High | Account activation and OTP handling | Approved join activation reads the approved record without a durable one-time consumption step. Password-reset OTP responses differ in cookie handling. The OTP cap/consume claim is overstated: the current writes already enforce the cap and a single consume with conditional updates; the issuance and expiry/rate-limit paths still warrant targeted concurrency tests. | Single-use activation and uniform public recovery responses, with normal synthetic auth flows and no live probing. |
| Before a PDF-heavy demo | Upload budgets | App code advertises a 15 MiB upload ceiling; the hosted default Function payload limit is 4.5 MB. Vercel has a higher opt-in beta for some configurations, so the actual project limit and download path must be verified. | Match UI/API limits to the deployment or move large files to controlled private storage; test realistic-size uploads and downloads. |
| Before real data | Data integrity and retention | `PlatformUser` has no database-enforced school/email uniqueness. Some remaining table relationships and historic wellness data need a deliberate migration and data-retention review, not speculative deletion or constraint application. | Inspect duplicate and orphan counts in a disposable copy first; agree on retention, backups, and who may access student records. |

The reported whole-codebase lint counts were not reproduced by this cross-check; keep full lints and UI/accessibility issues separate from release-blocking authorization work. `SeniorsTopic` has no generic `status` column, so a suggestion to filter it by `status: "published"` cannot be applied verbatim; confirm visibility against actual draft/published fields and content relations.

Vercel upload reference: https://vercel.com/docs/errors/function_payload_too_large
