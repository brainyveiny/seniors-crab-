# Seniors staging handoff

Do not use real student data in the pitch or staging checks. Before a school pilot, use a dedicated staging project and database, a real mail provider connected only to controlled test recipients, and separate private media storage if graduating from the database fallback. Keep settings in provider secret stores, not Git or chat.

## Acceptance evidence to capture

- Apply all migrations to a new staging database; separately reconcile the existing environment's migration history without resetting it. Record the exact branch and deploy ID under review.
- Rehearse school creation, invitation, activation and password recovery with synthetic users. Confirm sender, expiry, and lifecycle. No SMS requirement unless the pilot uses phone OTP.
- Use two synthetic schools to cover restricted reads and writes for school admins, teacher subjects/classes, students, and linked parents. Include exports, submissions, assignment grading, attachments and shared-device sign-out. Do not treat the demo test as full coverage.
- Inventory older media. Do not open real records merely to test access. Verify file storage and retention in the approved environment, including deletion and backup expiry.
- Schedule backups, restore into a dedicated sandbox, compare schema and sample synthetic records and attachments, and record recovery time and responsible owner. The local restore drill is not evidence of provider backup settings.
- Connect uptime alerts to an owner and verify a test alert. Keep logs free of credentials and student content.
- Review the pull request and require CI success. Use the Windows rehearsal as the browser reference until browser CI is added. Verify realistic class/roster sizes against synthetic data and record hot routes and agreed response targets.
- Leave live AI off until the school approves what data is sent to providers. Verify grounded answers, missing content and provider outages with synthetic material. Check usage limits before enabling.

## Current verification

The Windows fake-data rehearsal, fresh database migrations, local restore, two-school roster separation and same-browser school switch have passed. The student roster browser pages were exercised on a 1,500-extra-student fixture. None of those are evidence for the hosted site. CI browser execution still needs a reviewed push/PR.

Existing staging was selected, but the exact URL/project and authorized connection must be verified before any hosted check. Do not reuse the live Vercel project or its database by assumption. Keep SENIORS_ENABLE_LIVE_AI false until provider handling is approved.
## Release hardening follow-up

The Preview branch now covers quiz read/submit class checks and common create/edit validation, attendance date validation, parent notification scoping, parent import row validation, atomic account/roster and quiz-progress changes, atomic lesson copying and doubt-chat turns, DB-backed pilot-form throttling, and published-content reindexing. New wellbeing chats are held in memory rather than browser storage. Legacy device data is not migrated or copied anywhere.

The admin overview now aggregates in PostgreSQL. Academic health limits completion and quiz inputs to the relevant school and year but still needs a representative load test before rollout. Additional schema constraints need a data-quality and migration review.

The staging rehearsal deploys source on protected Vercel Preview only. Its fixture route is off without a fresh deployment-only rehearsal token and refuses a database outside the approved staging project (or loopback in explicit isolated-test mode). No rehearsal secret belongs in Git. The test submits a synthetic PNG through private media, then checks grading and cleanup.

A successful fake-school smoke test does not authorize real student data or a production deployment. Browser interaction, full access coverage, provider delivery, backup restore, alerts, and student-data retention require their own evidence.

Verified on 2026-12-07: Preview deployment dpl_7kudQzrgpKRW2h4XN9FtwDokTW59 built and passed TypeScript after both staging database URLs passed strict-TLS preflight. All 14 offline suites passed locally. The staged teacher published a lesson, the student submitted a synthetic worksheet attachment, the assigned teacher could open it privately and graded it, and the student API and rendered HTML both showed the score and feedback. The staging database was independently checked afterward: zero rehearsal schools remained. This was a protected HTTP rehearsal plus a rendered HTML check, not a manual browser walkthrough.

### Student account follow-up

Preview build dpl_8zoPGegqD3NVYdFUkKFTn56dEXLK passed TypeScript and strict staging DB preflight. The fake student signed in, saved progress and a star on their assigned lesson, submitted a private worksheet, received a grade, and signed out. Local student account regression tests cover refusal of out-of-scope writes, no profile for an inactive session, one-account reset selection across fake schools and roles, and single-use tickets. Preview lacks its mail sender and API key, so real reset email delivery and a full browser activation/reset walkthrough remain open.

Keep live AI disabled for student testing. Ask a Doubt needs groundedness and provider-data review; Wellness needs independent offline crisis guidance, explicit AI disclosure and a reviewed data retention policy before student use.

## Ask a Doubt and Wellness follow-up

- Ask a Doubt returns server-checked excerpts from current published material for the student's class. The provider may select from those excerpts; it cannot author the rendered text, invent citations, or receive earlier conversation turns. Out-of-notes and offline responses do not masquerade as model answers. Keep live provider use off until relevance, consent, and retention have been reviewed with synthetic material.
- Wellness is a resource page, not a chatbot or emergency alert service. Its public resource response does not require an account, database, rate-limit check, or AI provider. No chat or crisis cue is stored or sent to a model. The cue detector used for legacy requests and Ask a Doubt is not a clinical assessment.
- New mood check-ins do not store free-text notes. A student chooses whether to share each new check-in with school admins and teachers assigned to their class. Legacy check-ins without express sharing, named crisis records, and notes do not appear in staff views. No historical data was deleted or reclassified.
- Full existing-data retention, classroom policy, provider-contract review, and a realistic browser walkthrough are still release gates. See `docs/seniors-pilot-blockers.md` for the separate audit claims checked against the code. Nothing here authorizes real student data or production deployment.

Preview deployment dpl_CNdqGmLBBxZ2rnL1xuez5A7BFoA4 passed strict staging/TLS preflight, TypeScript, and the fake-student rehearsal for offline resources, the missing-notes fallback, and private versus opted-in check-in visibility. The test school was removed and staging independently showed zero rehearsal schools. All 17 local regression suites passed. A small staff-screen stale-response/error-state cleanup was made locally after the Preview snapshot; the verified backend is unchanged.
