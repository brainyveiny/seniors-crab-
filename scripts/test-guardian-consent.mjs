import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const {
  CONSENT_FEATURES,
  CONSENT_FEATURE_NOTICES,
  CURRENT_NOTICE_VERSION,
  DEFAULT_RETENTION_POLICY,
  isConsentFeature,
  sanitizeEvidenceRef,
} = await import(path.join(root, "src/domain/seniors/guardian-consent.ts"));

assert.equal(CONSENT_FEATURES.length, 7);
for (const f of CONSENT_FEATURES) {
  assert.equal(isConsentFeature(f), true);
  const n = CONSENT_FEATURE_NOTICES[f];
  assert.ok(n.title && n.labelKn && n.whatData && n.whyNeeded && n.retention && n.withdrawalEffect);
}
assert.equal(isConsentFeature("unknown_feature"), false);
assert.equal(DEFAULT_RETENTION_POLICY.noticeVersion, CURRENT_NOTICE_VERSION);
assert.equal(sanitizeEvidenceRef(" Binder-2026/041 <script> "), "Binder-2026/041 script");
console.log("✓ Guardian consent domain definitions, Kannada labels & sanitizer passed");

// Static wiring checks
const migration = read("prisma/migrations/20261230040000_guardian_consent_lifecycle/migration.sql");
assert.match(migration, /WHERE "status" = 'granted'/);
assert.match(migration, /SeniorsRetentionPolicy/);
assert.match(migration, /SeniorsDeletionRequest/);

assert.match(read("src/app/api/tenants/[slug]/seniors/ai/doubts/route.ts"), /requireGuardianConsent\([^)]*"live_ai"\)/);
assert.match(read("src/app/api/tenants/[slug]/seniors/messages/session/route.ts"), /requireGuardianConsent\([^)]*"messaging"\)/);
assert.match(read("src/app/api/tenants/[slug]/seniors/student/scheduled-materials/route.ts"), /requireGuardianConsent\([^)]*"scheduled_materials"\)/);
assert.match(read("src/app/api/tenants/[slug]/seniors/student/wellbeing/route.ts"), /requireGuardianConsent\([^)]*"wellbeing_sharing"\)/);

const adminConsent = read("src/app/api/tenants/[slug]/seniors/school-admin/consent/route.ts");
assert.match(adminConsent, /evidenceRef/);
assert.match(adminConsent, /secondConfirmation/);
assert.match(adminConsent, /school_assisted_paper_recorded/);

const deletion = read("src/app/api/tenants/[slug]/seniors/privacy/deletion/route.ts");
assert.match(deletion, /if \(row\.legalHold\)/);
assert.match(deletion, /status: 409/);

console.log("✓ All consent gate, paper-consent guard, legal-hold, and partial-unique invariants passed");
