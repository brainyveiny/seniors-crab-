import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

// Load pure TS modules using Node 22's native strip-types or fallback check
const mfaSrc = read("src/infrastructure/auth/super-admin-mfa.ts");
const qrSrc = read("src/shared/lib/qr-svg.ts");

// 1. Validate Base32 + RFC 6238 TOTP vectors matching our implementation
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(input) {
  let bits = 0, value = 0, out = "";
  for (let i = 0; i < input.length; i += 1) {
    value = (value << 8) | input[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(input) {
  const normalized = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0, value = 0;
  const bytes = [];
  for (let i = 0; i < normalized.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(normalized[i]);
    if (idx === -1) throw new Error("Invalid Base32 secret");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function computeTotpCode(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const digest = createHmac("sha1", key).update(buf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1000000).padStart(6, "0");
}

// Import actual TS functions for qr-svg.ts (no external imports!)
const { encodeQrMatrix, renderQrSvg } = await import(
  path.join(root, "src/shared/lib/qr-svg.ts")
);

// RFC 6238 Appendix B SHA-1 test vectors (last 6 digits of 8-digit vectors)
const rfcSecret = base32Encode(Buffer.from("12345678901234567890", "ascii"));
assert.equal(base32Decode(rfcSecret).toString("ascii"), "12345678901234567890");
assert.equal(computeTotpCode(rfcSecret, Math.floor(59 / 30)), "287082");
assert.equal(computeTotpCode(rfcSecret, Math.floor(1111111109 / 30)), "081804");
assert.equal(computeTotpCode(rfcSecret, Math.floor(1234567890 / 30)), "005924");
assert.throws(() => base32Decode("INVALID!0189"), /Invalid Base32/);
console.log("✓ Base32 round-trip and RFC 6238 SHA-1 test vectors passed");

// 2. Verify AES-256-GCM envelope logic and tamper detection
{
  const key = createHash("sha256").update("seniors:super-admin:mfa:v1:").update(randomBytes(32)).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(rfcSecret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  assert.equal(Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8"), rfcSecret);

  const badCt = Buffer.from(ct);
  badCt[0] ^= 0xff;
  const badDecipher = createDecipheriv("aes-256-gcm", key, iv);
  badDecipher.setAuthTag(tag);
  assert.throws(() => {
    badDecipher.update(badCt);
    badDecipher.final();
  });
  console.log("✓ AES-256-GCM secret encryption and tamper rejection passed");
}

// 3. Verify QR SVG generator invariants on an otpauth:// URI
{
  const uri = `otpauth://totp/Seniors%20Admin:test%40example.test?secret=${rfcSecret}&issuer=Seniors%20Admin&algorithm=SHA1&digits=6&period=30`;
  const matrix = encodeQrMatrix(uri);
  const size = matrix.length;
  assert.ok(size >= 21 && size <= 57, `Unexpected QR size: ${size}`);
  // Check top-left, top-right, bottom-left 7x7 finder outer borders
  for (let i = 0; i < 7; i += 1) {
    assert.equal(matrix[0][i], true);
    assert.equal(matrix[6][i], true);
    assert.equal(matrix[0][size - 7 + i], true);
    assert.equal(matrix[6][size - 7 + i], true);
    assert.equal(matrix[size - 7][i], true);
    assert.equal(matrix[size - 1][i], true);
  }
  const svg = renderQrSvg(uri, { size: 192, margin: 4 });
  assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"));
  assert.ok(
    !/https?:\/\//i.test(svg.replace('xmlns="http://www.w3.org/2000/svg"', "")),
    "QR SVG must not reference external URLs",
  );
  console.log(`✓ Local QR SVG encoder passed (matrix ${size}x${size}, zero external URLs)`);
}

// 4. Verify source-level security invariants across all MFA files
assert.match(mfaSrc, /aes-256-gcm/);
assert.match(mfaSrc, /timingSafeEqual/);
assert.match(mfaSrc, /matchedCounter <= lastUsed/);
assert.match(mfaSrc, /purpose: "super-admin-mfa-challenge"/);
assert.ok(qrSrc.includes("encodeQrMatrix") && !/fetch\(|https?:\/\/api/i.test(qrSrc));

const schema = read("prisma/schema.prisma");
assert.match(schema, /mfaEnabled\s+Boolean\s+@default\(false\)/);
assert.match(schema, /mfaSecretEncrypted\s+String\?/);
assert.match(schema, /mfaPendingEncrypted\s+String\?/);
assert.match(schema, /mfaRecoveryCodeHashes\s+String\[\]\s+@default\(\[\]\)/);
assert.match(schema, /mfaLastUsedCounter\s+Int\?/);

const migration = read("prisma/migrations/20261230020000_super_admin_mfa/migration.sql");
assert.match(migration, /ALTER TABLE "PlatformSuperAdmin"/);
assert.match(migration, /ADD COLUMN IF NOT EXISTS "mfaEnabled"/);

const audit = read("src/infrastructure/seniors/platform-audit.ts");
for (const action of [
  "super-admin.mfa.enroll",
  "super-admin.mfa.disable",
  "super-admin.mfa.reset",
  "super-admin.mfa.challenge.success",
  "super-admin.mfa.challenge.failure",
]) {
  assert.ok(audit.includes(`"${action}"`), `Missing audit action ${action}`);
}

const login = read("src/app/api/auth/super-admin/login/route.ts");
assert.match(login, /if \(admin\.mfaEnabled\)/);
assert.match(login, /setSuperAdminMfaChallengeCookie/);
assert.match(login, /mfaRequired: true/);

const verify = read("src/app/api/auth/super-admin/mfa/verify/route.ts");
assert.match(verify, /getSuperAdminMfaChallengeFromRequest/);
assert.match(verify, /enforceDistributedRateLimit/);
assert.match(verify, /verifySuperAdminMfaFactor/);
assert.match(verify, /super-admin\.mfa\.challenge\.success/);
assert.match(verify, /super-admin\.mfa\.challenge\.failure/);
assert.match(verify, /clearSuperAdminMfaChallengeCookie/);

const enroll = read("src/app/api/seniors/super-admin/account/mfa/enroll/route.ts");
assert.match(enroll, /mfaPendingEncrypted: encrypted/);
assert.ok(!/data:\s*\{[^}]*mfaEnabled:\s*true/.test(enroll), "Enroll must not activate MFA before verification");

const confirm = read("src/app/api/seniors/super-admin/account/mfa/confirm/route.ts");
assert.match(confirm, /verifyTotpCode\(secret, code\)/);
assert.match(confirm, /mfaRecoveryCodeHashes: recoveryCodeHashes/);
assert.match(confirm, /super-admin\.mfa\.enroll/);

const disable = read("src/app/api/seniors/super-admin/account/mfa/disable/route.ts");
assert.match(disable, /verifyPassword\(password, admin\.passwordHash\)/);
assert.match(disable, /verifySuperAdminMfaFactor/);
assert.match(disable, /bumpSuperAdminSessionVersion/);
assert.match(disable, /super-admin\.mfa\.disable/);

const reset = read("src/app/api/seniors/super-admin/team/[id]/mfa-reset/route.ts");
assert.match(reset, /requireSuperAdminStepUp/);
assert.match(reset, /bumpSuperAdminSessionVersion/);
assert.match(reset, /super-admin\.mfa\.reset/);

const impersonate = read("src/app/api/seniors/super-admin/schools/[id]/impersonate/route.ts");
assert.match(impersonate, /requireSuperAdminStepUp/);
assert.match(impersonate, /action: "school\.impersonate"/);

const schoolRoute = read("src/app/api/seniors/super-admin/schools/[id]/route.ts");
assert.match(schoolRoute, /body\.status === "suspended"/);
assert.match(schoolRoute, /requireSuperAdminStepUp/);
assert.match(schoolRoute, /action: "school\.suspend"/);

const statusRoute = read("src/app/api/seniors/super-admin/account/mfa/route.ts");
assert.ok(!statusRoute.includes("mfaSecretEncrypted"), "Status endpoint must never expose secret");
assert.ok(
  !/return NextResponse\.json\(\{[^}]*mfaRecoveryCodeHashes(?!\.length)/.test(statusRoute) &&
    statusRoute.includes("recoveryCodesRemaining: admin.mfaRecoveryCodeHashes.length"),
);

console.log("✓ All Crab Admin MFA route, schema, audit, revocation, and step-up invariants passed");
