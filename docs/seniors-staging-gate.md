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