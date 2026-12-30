import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { NextRequest, NextResponse } from "next/server";
import { getAuthSigningKey } from "@/infrastructure/auth/auth-constants";
import { setCookieOnResponse } from "@/infrastructure/auth/response-cookies";

export const SUPER_ADMIN_MFA_COOKIE = "seniors_sa_mfa_challenge";
export const SUPER_ADMIN_MFA_ISSUER = "Seniors Admin";
export const SUPER_ADMIN_MFA_PERIOD_SECONDS = 30;
export const SUPER_ADMIN_MFA_DIGITS = 6;
export const SUPER_ADMIN_MFA_RECOVERY_COUNT = 10;

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous chars
const CHALLENGE_TTL_SECONDS = 5 * 60;
const ENVELOPE_PREFIX = "v1";

function isProd(): boolean {
  return process.env.NODE_ENV === "production";
}

function deriveMfaEncryptionKey(signingKey?: Uint8Array): Buffer {
  const base = signingKey ?? getAuthSigningKey();
  return createHash("sha256")
    .update("seniors:super-admin:mfa:v1:", "utf8")
    .update(base)
    .digest();
}

export function base32Encode(input: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    value = (value << 8) | input[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(input: string): Buffer {
  const normalized = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < normalized.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(normalized[i]);
    if (idx === -1) {
      throw new Error("Invalid Base32 secret");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Generate a 160-bit (20-byte) RFC 6238 TOTP secret encoded in Base32. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function buildOtpauthUri(input: {
  secret: string;
  email: string;
  issuer?: string;
}): string {
  const issuer = input.issuer ?? SUPER_ADMIN_MFA_ISSUER;
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(input.email.trim().toLowerCase())}`;
  const params = new URLSearchParams({
    secret: input.secret,
    issuer,
    algorithm: "SHA1",
    digits: String(SUPER_ADMIN_MFA_DIGITS),
    period: String(SUPER_ADMIN_MFA_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function currentTotpCounter(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / SUPER_ADMIN_MFA_PERIOD_SECONDS);
}

/** Compute RFC 4226 / RFC 6238 HMAC-SHA1 dynamic-truncated 6-digit code. */
export function computeTotpCode(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  buf.writeUInt32BE(high, 0);
  buf.writeUInt32BE(low, 4);

  const digest = createHmac("sha1", key).update(buf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  const otp = binary % 10 ** SUPER_ADMIN_MFA_DIGITS;
  return String(otp).padStart(SUPER_ADMIN_MFA_DIGITS, "0");
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export type TotpVerificationResult =
  | { valid: true; counter: number }
  | { valid: false; reason: "format" | "mismatch" | "replay" };

/**
 * Verify a 6-digit TOTP code against a Base32 secret with clock-drift window
 * and optional replay protection (`lastUsedCounter`).
 */
export function verifyTotpCode(
  secretBase32: string,
  rawCode: string,
  options?: { nowMs?: number; window?: number; lastUsedCounter?: number | null },
): TotpVerificationResult {
  const normalized = rawCode.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, reason: "format" };
  }
  const window = options?.window ?? 1;
  const baseCounter = currentTotpCounter(options?.nowMs);
  const lastUsed =
    typeof options?.lastUsedCounter === "number" && Number.isFinite(options.lastUsedCounter)
      ? options.lastUsedCounter
      : null;

  let matchedCounter: number | null = null;
  for (let delta = -window; delta <= window; delta += 1) {
    const candidate = baseCounter + delta;
    if (candidate < 0) continue;
    const expected = computeTotpCode(secretBase32, candidate);
    if (constantTimeStringEqual(normalized, expected)) {
      matchedCounter = candidate;
    }
  }
  if (matchedCounter === null) {
    return { valid: false, reason: "mismatch" };
  }
  if (lastUsed !== null && matchedCounter <= lastUsed) {
    return { valid: false, reason: "replay" };
  }
  return { valid: true, counter: matchedCounter };
}

/** Encrypt a Base32 TOTP secret at rest using AES-256-GCM. */
export function encryptMfaSecret(secretBase32: string, signingKey?: Uint8Array): string {
  const key = deriveMfaEncryptionKey(signingKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secretBase32, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENVELOPE_PREFIX}:${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptMfaSecret(envelope: string, signingKey?: Uint8Array): string {
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== ENVELOPE_PREFIX) {
    throw new Error("Unsupported MFA secret envelope");
  }
  const iv = Buffer.from(parts[1], "base64");
  const tag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");
  const key = deriveMfaEncryptionKey(signingKey);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function generateRecoveryCodes(count: number = SUPER_ADMIN_MFA_RECOVERY_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(8);
    let chars = "";
    for (let j = 0; j < 8; j += 1) {
      chars += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${chars.slice(0, 4)}-${chars.slice(4, 8)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  return createHash("sha256")
    .update("seniors:super-admin:recovery:v1:", "utf8")
    .update(normalized, "utf8")
    .digest("hex");
}

/**
 * Constant-time check against stored SHA-256 recovery code hashes.
 * Returns the remaining hashes when matched so the caller can atomically consume it.
 */
export function verifyAndConsumeRecoveryCode(
  rawCode: string,
  storedHashes: string[],
): { valid: true; remainingHashes: string[] } | { valid: false } {
  const normalized = normalizeRecoveryCode(rawCode);
  if (normalized.length < 8) return { valid: false };
  const candidateHash = Buffer.from(hashRecoveryCode(normalized), "hex");

  let matchIndex = -1;
  for (let i = 0; i < storedHashes.length; i += 1) {
    const stored = Buffer.from(storedHashes[i], "hex");
    if (stored.length === candidateHash.length && timingSafeEqual(candidateHash, stored)) {
      matchIndex = i;
    }
  }
  if (matchIndex === -1) return { valid: false };
  return {
    valid: true,
    remainingHashes: storedHashes.filter((_, i) => i !== matchIndex),
  };
}

export interface SuperAdminMfaChallenge {
  userId: string;
  email: string;
  fullName: string;
  tv: number;
}

export async function signSuperAdminMfaChallenge(
  challenge: SuperAdminMfaChallenge,
): Promise<string> {
  return new SignJWT({
    userId: challenge.userId,
    email: challenge.email,
    fullName: challenge.fullName,
    tv: challenge.tv,
    purpose: "super-admin-mfa-challenge",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${CHALLENGE_TTL_SECONDS}s`)
    .sign(getAuthSigningKey());
}

export async function verifySuperAdminMfaChallenge(
  token: string,
): Promise<SuperAdminMfaChallenge | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSigningKey(), {
      algorithms: ["HS256"],
    });
    if (payload.purpose !== "super-admin-mfa-challenge") return null;
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.fullName !== "string" ||
      typeof payload.tv !== "number" ||
      !Number.isFinite(payload.tv)
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      fullName: payload.fullName,
      tv: payload.tv,
    };
  } catch {
    return null;
  }
}

export async function setSuperAdminMfaChallengeCookie(
  response: NextResponse,
  challenge: SuperAdminMfaChallenge,
) {
  const token = await signSuperAdminMfaChallenge(challenge);
  setCookieOnResponse(response, SUPER_ADMIN_MFA_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: CHALLENGE_TTL_SECONDS,
  });
}

export function clearSuperAdminMfaChallengeCookie(response: NextResponse) {
  setCookieOnResponse(response, SUPER_ADMIN_MFA_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getSuperAdminMfaChallengeFromRequest(
  request: NextRequest,
): Promise<SuperAdminMfaChallenge | null> {
  const token = request.cookies.get(SUPER_ADMIN_MFA_COOKIE)?.value;
  if (!token) return null;
  return verifySuperAdminMfaChallenge(token);
}
