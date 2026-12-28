# Student-only readiness pass — 28 December 2026

Scope: student portal only, no design replacement, no new paid services. GitHub baseline `c3a12444bf77a92f02eced7b83e7878aff7c8099`; cloud checkout does not include the laptop's 19 uncommitted Antigravity files. Production, GitHub and Supabase were not changed. Keep the cloud patch separate until reviewing the local worktree.

## Changes

* Home renders from one server-provided timestamp with an explicit Asia/Kolkata school calendar. Greeting, schedule, homework due-day and exam dates are consistent across server/browser time zones. Dismissed notifications are read after hydration rather than during the first render. This targets plausible causes of the previously observed React #418; browser verification is needed before calling hydration fixed.
* Student SSR loaders stop before querying private data on school suspension, account removal, cross-tenant or missing-session access denial. The suspended school redirects to its public tenant route, which renders its existing suspended-school screen.
* Progress starts independent curriculum, quiz and homework reads together, preserving access checks and result semantics. Removed unused JSON prefetch on Learn/Progress and full eager sidebar route prefetch on the student portal only; the default route prefetch and useful Home/Exam Prep/School data warming remain. No speed claim until measured against comparable hosted conditions.
* In-flight student profile responses are rejected after logout/account switch or invalidation of the request scope; a stale request cannot overwrite the current profile.
* Student navigation touch targets are at least 44px on mobile; desktop appearance unchanged. The laptop already contains contrast corrections, a darker Wellness support badge and labelled Studio editing inputs; preserve those local fixes rather than duplicating them here.
* Ask a Doubt existing retry test failed on the GitHub baseline. Restored failed-question bubble and explicit retry, without clearing newer draft input or duplicating the local failed bubble. Added a screen-readable input label/failure announcement. No AI provider enabled; provider availability and real network calls not claimed.

## Verified

- Locked dependencies successfully installed with scripts disabled after the first install hit a Prisma binary download reset; Prisma client generated separately, no package changes.
- TypeScript: `tsc --noEmit --incremental false` passed.
- Git diff whitespace check passed.
- All three Prisma migrations applied successfully to an isolated loopback PostgreSQL 19 test cluster. Synthetic Greenfield school seeded with 50 students, 5 classes, 370 topics, 208 quizzes, 11 homework items and 5 exams; synthetic student sign-in passed. All 18 student routes returned HTTP 200 with no inspected server-error markup. No hosted database or real pupil information was touched. Cold development compile timings are not a performance benchmark.
- Browser executable was absent from the standard system path and the Playwright CDN download failed; the temporary npm Chromium runtime successfully launched a blank page. The actual multi-viewport browser rehearsal is underway.
- 19 targeted offline/mock suites passed after the doubt retry fix: student-readiness, student-account, student-nav, progress-report, classes-learn, classwork-dashboard, homework-client-responses, doubt-chat-retry, doubt-grounding, wellness-safety, exam-data-foundation, exam-inputs, exam-prep-classification, exam-prep-ux, live-class, bookmark-persistence, media-boundaries, backend-boundaries, role-portal-guard.
- New readiness tests use the actual calendar/SSR loader/profile cache with controlled date, access and deferred request doubles. They verify midnight across UTC/IST/Los Angeles, denial before private reads and stale response isolation.

## Remaining verification

- Browser rehearsal and production-like navigation timings, including hydration and dashboard content; physical iOS Safari and Android Chrome tests; protected Preview after merging with the latest laptop branch.
- Existing laptop accessibility findings (51 flags to 11 after experimental contrast and input labelling) are from the earlier audit, not a new cloud accessibility measurement.
- Apply only necessary cloud hunks after checking local diffs. Re-run TypeScript and student tests; do not overwrite Antigravity edits or promote production before staging verification.

### Follow-up repair, 08:16 IST
- Studio now uses tab-session storage scoped to school, role and current viewer; account switches remount the board and stale writes are rejected. Logout clears session storage and signals other tabs. Legacy unowned boards are not automatically restored or destructively migrated.
- Homework draft inputs are checked; unexpected draft, practice quiz, gamification and Brief failures return safe messages. Conflict responses retain the student's server draft. Draft deletion is a single pending-only, tenant/student-scoped operation so delayed deletion cannot delete a submitted/graded assignment.
- Explicitly saved approved transcripts recover on refresh in the same browser session. Automated capture and raw microphone captions stay in memory, never persisted; no school data or live provider was used.
- Focused tests passed for API errors, draft validation/conflicts/deletion and Studio viewer isolation; live-class transcript refresh/scope assertions passed. Full physical phone and hosted performance verification remain separate.
