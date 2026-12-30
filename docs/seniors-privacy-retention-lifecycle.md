# Seniors Guardian Consent & Retention/Deletion Lifecycle

Notice version: `2026-12-30-v1` (aligned with India DPDP child-data duties taking effect 13 May 2027).

## Non-cascading student tables covered by export & deletion
1. `SeniorsAssignmentSubmission` (homework text, attachment URLs, grades)
2. `SeniorsQuizAttempt` (answers, scores)
3. `SeniorsTopicProgress` (completion status)
4. `SeniorsGamificationEvent` (points/streak events)
5. `SeniorsMediaFile` (only files strictly referenced by the deleted student's submissions and not shared elsewhere)
6. `SeniorsAnalyticsEvent` where `eventType = "wellbeing_pulse"` (mood check-ins)
7. `SeniorsExamResult` (Exam Marks Ledger rows)
8. `SeniorsAiThread` (cascades to `SeniorsAiMessage`)

## Default per-tenant retention policy (`SeniorsRetentionPolicy`)
- `academicDays`: 1825 (5 years)
- `wellbeingDays`: 90 (90 days)
- `aiDoubtDays`: 30 (30 days)
- `mediaDays`: 365 (1 year)
- `deletionSlaDays`: 30 (30 days)
- `legalHoldDefault`: `false`

## Workflow
1. **Export (`GET /api/tenants/[slug]/seniors/privacy/export`)**: verified guardian (`childId`) or school admin (`studentId`). Logged as `privacy.export.downloaded`.
2. **Deletion (`POST /api/tenants/[slug]/seniors/privacy/deletion`)**: `request` (captures dry-run counts) → `dry_run` → optional `set_legal_hold` (blocks execution with HTTP 409) → `approve` / `reject` → `execute` (transactional delete + withdraws active consents + logs `privacy.deletion.executed`).
3. **Consent (`requireGuardianConsent`)**: additional fail-closed server gate for `live_ai`, `messaging`, `live_mic`, `scheduled_materials`, `wellbeing_sharing`, `media_photos`, `core_academic`. Never enables a feature whose platform flag is off.
