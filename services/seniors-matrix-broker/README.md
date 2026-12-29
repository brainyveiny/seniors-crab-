# Seniors Messages private Matrix broker (production candidate, disabled)

This is an isolated implementation candidate. DO NOT enable or expose it until reviewed release gates are met. E2EE itself is the maintained Matrix Rust crypto client, not any broker cryptography. AES-256-GCM protects server access tokens at rest, not chat content. Private keys live only in verified devices; broker stores approved public fingerprints, token envelopes, room and report metadata. No plaintext message content.

## Runtime separation
- Dedicated Synapse homeserver with no federation or public listener: registration disabled, no guest access, no public rooms, no URL previews; private network/TLS reverse proxy only. Admin token available exclusively to broker. Browser connects only to authenticated Seniors transport routes. Ensure direct admin/client listener is unreachable from user subnet/Internet. Do not run public test on school data.
- Dedicated private broker PostgreSQL database, least-privilege DB user. Its credentials/tokens/keys must never be in source, browser storage, ordinary logs, Vercel public variables or shell arguments. Keep secret key backup/recovery with controlled access. No shared service role.
- Broker listener loopback by default (use private TLS reverse proxy for internal service). Environment keys: SENIORS_MATRIX_UPSTREAM_URL, SENIORS_MATRIX_BROKER_TOKEN, SENIORS_MATRIX_TOKEN_WRAP_KEY (32-byte base64), SENIORS_MATRIX_ID_SECRET, SENIORS_MATRIX_ADMIN_TOKEN, SENIORS_MATRIX_SERVER_NAME, SENIORS_MATRIX_BROKER_DATABASE_URL. Never reuse production database or tokens for tests.
- Run `node services/seniors-matrix-broker/broker.mjs migrate` then `node services/seniors-matrix-broker/broker.mjs`. Main app flags SENIORS_MESSAGES_POLICY_ENABLED and SENIORS_MATRIX_GATEWAY_ENABLED default off; configure private broker URL/token and internal upstream only after verification.
- API client cannot call broker directly; gateway authenticates Seniors role and minimum policy, maps approved device to server-held Matrix access token, limits endpoint paths/query and body size. Browser receives placeholder token only.

## Device enrollment
1. A verified Seniors portal session requests a stable new random deviceId via session POST op=request-enrollment. Broker provisions pseudonymous Matrix identity and pending device. Restricted enrollment route permits own keys, own filtered sync, own cross-signing public keys/signatures only. No conversations or peer key exchange.
2. Initial cross-signing UIA password challenge handled inside private broker; no browser sees generated account password. Broker rejects master reset when another approved device exists.
3. A separately authenticated and designated school reviewer must compare the device's Ed25519/Curve25519/master public fingerprints directly in a trusted ceremony. Local operator CLI approve consumes stdin JSON {actor:{tenantId,userId,role},deviceId,proof:{ed25519Key,curve25519Key,masterKey},reviewerId}. Broker verifies actual upstream key values and persists exact proof. CLI is not an HTTP endpoint; reviewer identity authentication and authorized workflow still require independent security review before launch.
4. Normal session succeeds only for approved exact keys; key change fails closed. Additional-device approval is currently disabled; any future reviewed path must preserve the same approved master. Client must independently verify expected room participants and exact signed sender device before sending/decryption. Force discard/rotate outbound Megolm session on device roster change/revocation. Revocation CLI commits status first, clears token, deletes upstream Synapse device and records upstream completion. Retry revocation if deletion failed (CLI exit 2 means local revocation committed but upstream removal is incomplete; exit 0 means upstream removal confirmed). Prior plaintext cannot be remotely erased.
5. Metadata-only reports are deduplicated by actor/event; designated-reviewer queue access and separately consented evidence sharing, retention and legal hold are release gates, not yet implemented. Never collect plaintext into telemetry.

## Sources
Synapse official admin APIs: https://element-hq.github.io/synapse/latest/admin_api/user_admin_api.html and https://element-hq.github.io/synapse/latest/admin_api/room_membership.html ; Matrix Client-Server specification https://spec.matrix.org/latest/client-server-api/ . No production claims from static tests.

## Required independent tests
Run policy SQL tests, gateway rule tests, broker simulated tests; actual Synapse + real SDK integration harness uses isolated loopback, generated synthetic users/keys, no live data. Verify strict no-federation/network isolation, direct endpoint denial, multi-device and recovery including revoked device cannot decrypt new events, unexpected third member rejection, compromised-directory/role changes, true sync replay and signed devices, real iOS Safari/Android/Windows, guest/child consent and retention. Never bypass release flags or approve key itself from client cookie alone.

### Additional device and identity recovery release blocker
A second pending device can upload its own public device keys, but current
broker deliberately denies **all additional approvals** for an account with an
ever-approved master. Matching the public master alone is not trusted-device
proof, even when a reviewer compares it. The same applies when every old
device was revoked. Ordinary approved-device reload does not require a new
ceremony. Pending provisioning is bounded to two devices per account.

The minimal remaining supported Matrix path (not a new cryptographic protocol):
1. Current independently approved device (possessing its local proof and
   encrypted crypto store) opens a short-lived, single-use ceremony for one
   exact pending own-account device. Separate school reviewer identity verified
   with actual role+designation, no impersonation or self approval. Persist
   ceremony IDs, timestamps, approval state and device public fingerprints
   only, never private keys or SAS secret.
2. Pending device and trusted old device use official Matrix SDK
   `requestDeviceVerification(ownMxid,pendingDeviceId)` or
   `requestOwnUserVerification()` with explicit SAS/QR comparison. Restrict
   enrollment gateway to those two exact own-account device IDs; allow only
   Matrix verification/key lookup and signature-upload endpoints during the
   ceremony, not wildcard recipients or encrypted arbitrary Olm payloads
   (these may contain room keys). Do not let pending devices sync rooms.
3. Independent backend reviewer verifies actual upstream pending device
   public keys **and cryptographically valid self-signing signature chain**
   from the independently pinned master to the self-signing key and from that
   key to the new device. Use maintained Matrix/Rust crypto mechanisms or a
   reviewed canonical-JSON Ed25519 verifier following official Matrix signing
   rules; don't trust a browser boolean, homeserver-supplied unsigned keys, or
   mere presence of a signature. Require observed trusted-device confirmation,
   exact current credential digests, fresh roster and no changed master in same
   per-account lock before approval. Then only after approval permit room
   delivery, update approved roster revision and rotate outbound Megolm.
4. If all devices are lost/revoked, no old-device proof is possible. Provide
   separately authorized school privacy/security identity reset, independent
   multi-party review, notifications/key-change acknowledgment for contacts,
   new epoch and no automatic history recovery. Old master pin/history remains
  ; encrypted backup recovery requires explicit user-controlled recovery key,
   audited policy and separate implementation. Current candidate denies reset.
5. Mandatory real isolated tests: pending device cannot read room/key events,
   wrong proof and forged old-master comparison denied, two-device SAS succeeds
   only with real trusted old device, signature mutation/replay/expired
   ceremony denied, concurrent approval/revoke cannot reopen enrollment, old
   device revoked upstream and no future ciphertext can decrypt there after
   ratchet, independent iOS/Android/Windows sessions. Never say full multi-device
   recovery is ready until these pass.

Official SDK CryptoApi methods and Matrix cross-signing description:
https://matrix-org.github.io/matrix-js-sdk/interfaces/crypto.CryptoApi.html
https://spec.matrix.org/latest/client-server-api/#cross-signing
