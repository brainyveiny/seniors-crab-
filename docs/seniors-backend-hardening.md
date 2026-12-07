# Seniors backend hardening

Use only fake school data in the local rehearsals. Do not deploy these changes or change an existing database as part of local verification. “Implemented” is not “verified in staging.”

| Order | Work | Current evidence / next acceptance check |
|---|---|---|
| 1 | Server-side OTP and verification tickets | Already implemented in this checkout. The pending-join cookie now omits name and email; signed-cookie round trip passed. The isolated auth suite passed against fake accounts and mail transport, including OTP and approval. Rehearse account invitations and password-reset delivery in staging. |
| 2 | Production provisioning credentials | School creation requires an explicit password locally. Shared fallback is absent in the reviewed paths. Bulk teacher import now saves the account and class/subject assignment together; invalid row rollback and corrected retry passed. Live invitations remain unverified. |
| 3 | Private student uploads | Private student storage and authenticated serving already exist locally. Fresh synthetic student and assigned-teacher attachment checks passed. New private uploads use the database, not public providers; focused storage regression passed. Review old uploads and stage private object storage before expanding. |
| 4 | School, class, teacher and parent scope | Local safe topic and roster scope fixes previously passed. Grading history now belongs to the account that created it, and the reviewed teacher content edit guard requires an assignment. Auth and grading boundary tests passed. The two-school admin roster acceptance check passed; the rest of the role/route matrix and school-wide policy decisions are open. |
| 5 | Teacher/student private browser state | Teacher portal now uses memory only; focused reset/legacy purge test passed. Shared portal responses now use memory only. A synthetic admin signed out and switched schools in the same Chrome context without persisted page payloads. Specialized client storage still needs review. |
| 6 | Fresh database migrations | Local baseline and auth migrations exist. Migrate deploy passed twice on an empty disposable database and the browser rehearsal passed. Reconcile existing environments separately. |
| 7 | Atomic school creation | Transaction passes the focused rollback, corrected retry, and duplicate school test. Normal school creation also passes against real disposable PostgreSQL. |
| 8 | Draft/save/submit | Base homework regressions and happy path passed. A final submit with an existing draft requires its exact current revision; stale request and corrected submit passed in the rehearsal. The initial insert now handles concurrent duplicates without aborting the transaction; verify simultaneous requests and browser draft navigation separately. |
| 9 | Other write concurrency | Teacher bulk import rollback/retry passed; grading now rejects unfinished work. The existing isolated auth suite exercises simultaneous account linking. Broader retry/race coverage is still open. |
| 10 | Transactional email | Requires staged provider and fake mailbox to verify delivery, expiry and reset. SMS is conditional. |
| 11 | Backups, restore, logs and alerts | The local dump-and-restore of synthetic schools, graded submissions and private media passed. Hosted backup schedule, alerts, retention and monitoring still require staging setup and verification. |
| 12 | CI | Local tests pass. Workflow now includes a clean Postgres migration/build/typecheck job; The workflow includes a browser rehearsal; it has not run on GitHub. An approved branch/PR and successful runner result are required. |
| 13 | AI in pilot | Offline and safe provider errors passed with fakes; requests are class-grounded in code and provider timeout/limits exist. Hosted chat and embeddings now require explicit opt-in. Live quality, usage, and real-content handling remain unverified; keep AI off for an initial pilot until reviewed. |
| 14 | Performance | Profiled admin student roster locally: 300 extra students, 28 ms median and 75,631 JSON bytes; 1,500, 42 ms median and 378,334 bytes. Eight calls per size on loopback, not a production load test. The admin student UI now pages 50 records; Chrome next/previous passed. On a 1,500-student fixture, the full listing was 378,334 JSON bytes while a 50-student page was 11,098 bytes. Other listings and concurrent staged traffic are still open. |
| 15 | Production configuration and student data lifecycle | Staging review: secrets, dependencies, retention, deletion and sensitive logging. |
| 16 | Module boundaries | Split only as features are touched; keep authorization and validation consistent. |


## Antigravity report follow-up

The attached report describes application/backend findings, not an Antigravity IDE outage. Reviewed against the current Windows code rather than accepting every item as a confirmed bug.

| Work | Current local status |
|---|---|
| Portal request/session handoff | Five affected portal route files now reuse verified API identity instead of re-reading browser cookies in their data loaders. Requests still use the same API role guards. |
| Provider errors and timeout boundaries | Bounded email/SMS/RSS requests; generic provider failures; non-JSON chat/embedding/mail responses handled; Gemini can advance on a missing model. Local mock coverage only. |
| Assignment/homework input validation | Invalid request shape, list fields, due date or score now fail before writes. TypeScript checked. |
| Timetable and attendance | Timetable replacement is atomic; integer validation improved. Attendance now reads the roster once and bounds the records to it. Local rollback/query regression passed. |
| Remaining proposed code work | Other route validation, role checks, write transactions, report query aggregation, parent notification parity, cleanup and indexes. Review individually. |
| New feature or schema decisions | Treat themes, study goals, wellbeing history, direct uploads, and new foreign keys as separate proposals. Do not store additional sensitive student information or apply cleanup/schema changes to existing records without an agreed plan. |