# Seniors Messages: isolated release candidate

Status: **not approved for production or real student accounts**. Feature switches remain off by default. This candidate combines the existing Seniors portal with a dedicated private Matrix homeserver/broker and maintained Matrix SDK/Rust WASM crypto. It is not an implementation of WhatsApp's Signal protocol and does not claim an independent human cryptographic audit of the Seniors integration.

## Architecture and boundaries
- Matrix JS SDK 45.4.0; Matrix Rust crypto WASM 19.3.1. Client device private keys and message encryption/decryption remain in the browser. Backend authenticates each request and checks the enrolled device, current school pair and exact room membership.
- Matrix homeserver and broker must be privately reachable, no direct student access, no federation, no open registration, no public rooms. The browser uses same-origin restricted gateway routes. Backend token envelopes are encrypted at rest; message ciphertext is not decrypted by the broker.
- Only current permitted same-tenant relationships may communicate. Students are limited to the same class or their assigned teachers; teachers to same-school teachers/assigned students; parents to their child's assigned teachers. Blocking denies new requests, key exchange, ordinary room reads and joined-room sync. A send already in flight across the two databases may still reach ciphertext storage; atomic cancellation is not yet guaranteed. Historical metadata reports use a separately authorized, pre-block cutoff path; live verification remains a release gate. No plaintext audit log is created.
- Text, replies, learning-resource identifiers, edits and deletion markers are encrypted client-side. The backend checks resource authorization before use; the UI searches already decrypted local events. Deleting is a visible tombstone, not guaranteed remote erasure from a recipient's already decrypted data. Audit metadata is not a copy of plaintext.
- Each enrolled device also holds a separate high-entropy possession credential, wrapped locally and sent only in the same-origin authenticated gateway header; broker stores only its digest. The public device ID alone is never accepted as proof. Device onboarding must use independently verified fingerprints. A pending device cannot enter conversations. Peer identity verification is one-time per trusted identity, not a question before every message. Security checks continue automatically. Browser local encrypted storage is not immune to device compromise, XSS or shared operating-system profiles.
- A device whose keys disappear must use a reviewed recovery flow; it must not silently replace an already approved identity. The current candidate denies additional-device approval and all-lost recovery until the pinned master signature chain and trusted-device ceremony are implemented and tested. User account logout/revocation and permissions must clear the view and stop access; already viewed plaintext cannot be remotely recalled.

## Repeatable local verification
1. Apply this release-gate delta to a clean checkout at 41a0bc8f748d03772a1889a9e787043aaea16605. Do not stack older full patches. Use lockfile installs.
2. Generate Prisma with synthetic isolated DATABASE_URL/DIRECT_URL, then run TypeScript and a production build. Apply only the new migration to a separate disposable database (never production). Execute the policy SQL, broker, gateway, render, and Chromium fixture tests in scripts/.
3. Use private isolated Synapse and broker (see services/seniors-matrix-broker/README.md). Use synthetic identities and fresh local secrets only. Confirm ciphertext and no direct unauthorized access. Test revocation against the actual upstream device, peer pinning and strict roster rotation before send, not merely fake API responses.
4. Run the full authenticated portal browser workflow with two isolated browser profiles: enroll/approve independently, compare SAS, send, reconnect, edit, delete, reply, share, block, report and deny cross-school/unauthorized peer. Verify tampering, replay and account switching; no plaintext in backend logs, network or third-party telemetry.
5. Repeat on actual iPhone Safari, Android Chrome and Windows; test reload, sleep, slow/offline network, browser storage loss, multi-device enrollment and recovery, keyboard and screen rotation. Chromium responsive emulation is not equivalent to physical device validation.
6. Establish school safeguarding workflow (authorized reviewer identity, child consent, minimal retention, report evidence only if deliberately disclosed, escalation, access audit, deletion/retention and legal hold). Require explicit policy ownership and independent qualified cryptographic/application-security review. Never auto-approve a device from its own client-provided assertion.

## Deployment gate
Keep SENIORS_MESSAGES_POLICY_ENABLED, SENIORS_MATRIX_GATEWAY_ENABLED, SENIORS_MESSAGES_RELEASE_APPROVED unset/false on production. All three must be exactly "1" even for authenticated policy and gateway APIs; a hidden navigation item alone is not a release boundary. Isolated tests explicitly set all three. The dependency-free HTTP gate test executes all seven actual route-handler modules and their exported methods against 124 disabled flag combinations, with external auth/database/network boundaries stubbed and checked for zero calls; an all-enabled positive control reaches authentication. This is not a hosted HTTP or full authenticator test. Stage on a separate protected environment, synthetic students only. Do not push to main or public Vercel, run production migrations or expose the upstream listener until the user approves integration after the above gates. The current code is a working engineering candidate, not a security certification.

### 29 December validation checkpoint
The preceding v12 candidate passed 48 actual signed portal/SDK checks and 36 actual signed Chromium checks, including account switching in the same browser profile without carrying forward decrypted history. The v13 delta tightens asynchronous UI session invalidation: clearing a connection invalidates pending action completions, contact responses and event subscriptions immediately. A stale action cannot restore a previous conversation state, change the new session's busy state, navigate to a resource, or repopulate historical references. A separate controlled delayed-response regression covers completion before and after reconnect. Confirm its full browser/build result separately before release. Multi-device recovery remains fail-closed and requires a reviewed design; physical-device and protected-hosted verification remain open.

### Broker database interruption
The v14 browser rehearsal completed 36/36 assertions with clean process exit. The separate CLI broker test then reproduced a crash when PostgreSQL terminated an idle pooled connection. The v15 broker installs a static, non-sensitive idle-pool error handler and bounds connection establishment. The real disposable PostgreSQL regression `scripts/test-seniors-matrix-broker-outage.mjs` exercises idle termination, database shutdown, generic no-store 503 during outage, denial of incorrect broker credentials, and automatic recovery after PostgreSQL restarts. It uses synthetic local credentials only. This does not establish hosted availability or multi-device trust.

### Partial upstream revocation
The management CLI returns exit 2 after local gateway revocation succeeds but Synapse device deletion fails; the revoked token remains cleared. Retrying the same command completes upstream deletion when available, without duplicating the revocation audit record. The isolated broker outage rehearsal uses actual PostgreSQL and an intentionally unavailable then simulated loopback upstream for this particular failure path; the existing real Synapse browser tests separately exercise normal device revocation.

### Pending-device isolation (candidate)
A second device without trusted enrollment must not receive any conversation
history or to-device messages, even from its own Matrix identity. The restricted
enrollment sync now strips both, retains only own-device-list changes and the
key counts needed by the SDK, and verifies pending status again after the
upstream long poll. The HTTP regression includes a simulated approval/revocation
race. The real Synapse/SDK rehearsal also provisions a second device, confirms
that synthetic same-account ciphertext and unsolicited verification packets arrive
at the upstream mailbox but are withheld by the pending gateway, denies room
history and normal-session access, refuses an existing-master reset, and refuses
access after device revocation. Existing first-device bootstrap, cross-user
SAS, encrypted message delivery and school-policy checks are exercised by the
same rehearsal. This is a fail-closed isolation fix, not second-device recovery
or a production security approval.

Pending enrollment also revalidates the same Seniors tenant, role and account
after long polls. A regression reproduced an HTTP 200 after portal-session
revocation with the earlier pending-lane implementation; it now rejects this
response and identity changes before returning even crypto key counts. Normal
sync also checks that the reauthenticated actor matches the original. Fifteen
additional assertions cover session revocation and changed account/tenant.
