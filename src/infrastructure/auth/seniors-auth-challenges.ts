import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getAuthSigningKey } from "@/infrastructure/auth/auth-constants";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";

export type SeniorsChallengeMode = "login" | "signup" | "forgot";
export type SeniorsOtpPurpose = "email_otp" | "forgot_otp";
export type SeniorsTicketPurpose = "auth_ticket" | "forgot_ticket";

export type EligibleChallengeUser = {
  id: string;
  tenantId: string;
  tenantSlug: string;
  role: string;
  credentialBinding?: string;
};

export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const TICKET_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_RESENDS_IN_WINDOW = 5;

let nowOverride: (() => Date) | null = null;

function currentTime(): Date {
  return nowOverride ? nowOverride() : new Date();
}

export function setAuthChallengeClockForTests(fn: (() => Date) | null): void {
  nowOverride = fn;
}

export class ChallengeStoreUnavailableError extends Error {
  constructor(message = "Authentication challenge store is unavailable") {
    super(message);
    this.name = "ChallengeStoreUnavailableError";
  }
}

export class ChallengeCooldownError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
  ) {
    super(message);
    this.name = "ChallengeCooldownError";
  }
}

function hmacDigest(payload: string): string {
  return createHmac("sha256", getAuthSigningKey()).update(payload).digest("hex");
}

export function bindLoginCredential(userId: string, passwordHash: string): string {
  return hmacDigest(JSON.stringify(["login-credential-v1", userId, passwordHash]));
}

export function matchesLoginCredentialBinding(userId: string, passwordHash: string, binding?: string): boolean {
  return typeof binding === "string" && constantTimeEqualHex(bindLoginCredential(userId, passwordHash), binding);
}

function generateOpaqueToken(): string {
  return randomBytes(24).toString("base64url");
}

function hashCookieToken(rawToken: string): string {
  return hmacDigest(`cookie:${rawToken}`);
}

function hashOtpSecret(
  email: string,
  mode: SeniorsChallengeMode,
  purpose: SeniorsOtpPurpose,
  otp: string,
  tokenDigest: string,
): string {
  return hmacDigest(`otp:${email}:${mode}:${purpose}:${otp}:${tokenDigest}`);
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function requireDb() {
  if (!isDatabaseConfigured()) {
    throw new ChallengeStoreUnavailableError("Database is not configured");
  }
  return getPrismaClient();
}

/**
 * Create a server-side OTP challenge with HMAC-SHA256 digest and supersede any
 * previously active OTP challenges for the same `(email, mode, purpose)`.
 * Returns the opaque random token to place in an HttpOnly cookie.
 */
export async function issueOtpChallenge(input: {
  purpose: SeniorsOtpPurpose;
  mode: SeniorsChallengeMode;
  email: string;
  otp: string;
  tenantSlug?: string;
  passwordHash?: string;
  eligibleUserIds?: EligibleChallengeUser[];
  enforceCooldown?: boolean;
}): Promise<{ rawToken: string; challengeId: string; expiresAt: Date }> {
  const prisma = requireDb();
  const email = input.email.trim().toLowerCase();
  const otp = input.otp.trim();
  const now = currentTime();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  const rawToken = generateOpaqueToken();
  const tokenDigest = hashCookieToken(rawToken);
  const otpDigest = hashOtpSecret(email, input.mode, input.purpose, otp, tokenDigest);

  try {
    const created = await prisma.$transaction(async (tx) => {
      if ("$executeRaw" in tx && typeof tx.$executeRaw === "function") {
        const lockKey = `otp:${email}:${input.mode}:${input.purpose}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      }

      const latest = await tx.seniorsAuthChallenge.findFirst({
        where: {
          email,
          mode: input.mode,
          purpose: input.purpose,
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          createdAt: true,
          consumedAt: true,
          supersededAt: true,
          resendCount: true,
        },
      });

      const enforceCooldown = input.enforceCooldown !== false;
      if (enforceCooldown && latest) {
        const elapsedMs = now.getTime() - latest.createdAt.getTime();
        if (elapsedMs < OTP_RESEND_COOLDOWN_MS && !latest.consumedAt) {
          const retryAfter = Math.max(
            1,
            Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000),
          );
          throw new ChallengeCooldownError(
            `Please wait ${retryAfter}s before requesting a new verification code.`,
            retryAfter,
          );
        }
      }

      const recentWindowStart = new Date(now.getTime() - 15 * 60 * 1000);
      const recentCount = await tx.seniorsAuthChallenge.count({
        where: {
          email,
          mode: input.mode,
          purpose: input.purpose,
          createdAt: { gte: recentWindowStart },
        },
      });
      if (enforceCooldown && recentCount >= OTP_MAX_RESENDS_IN_WINDOW) {
        throw new ChallengeCooldownError(
          "Too many verification code requests. Please wait 15 minutes and try again.",
          900,
        );
      }

      // Invalidate any older unconsumed OTPs and scrub sensitive secrets.
      await tx.seniorsAuthChallenge.updateMany({
        where: {
          email,
          mode: input.mode,
          purpose: input.purpose,
          consumedAt: null,
          supersededAt: null,
        },
        data: {
          supersededAt: now,
          otpDigest: "",
          passwordHash: "",
          eligibleUserIds: [] as unknown as object,
        },
      });

      return tx.seniorsAuthChallenge.create({
        data: {
          tokenDigest,
          purpose: input.purpose,
          mode: input.mode,
          email,
          tenantSlug: input.tenantSlug?.trim().toLowerCase() ?? "",
          otpDigest,
          passwordHash: input.passwordHash ?? "",
          eligibleUserIds: (input.eligibleUserIds ?? []) as unknown as object,
          attempts: 0,
          maxAttempts: OTP_MAX_ATTEMPTS,
          resendCount: recentCount + 1,
          expiresAt,
        },
        select: { id: true, expiresAt: true },
      });
    });

    return { rawToken, challengeId: created.id, expiresAt: created.expiresAt };
  } catch (error) {
    if (
      error instanceof ChallengeCooldownError ||
      error instanceof ChallengeStoreUnavailableError
    ) {
      throw error;
    }
    throw new ChallengeStoreUnavailableError(
      error instanceof Error ? error.message : "Failed to persist OTP challenge",
    );
  }
}

export type VerifyOtpResult =
  | {
      ok: true;
      mode: SeniorsChallengeMode;
      email: string;
      ticketToken: string;
      expiresAt: Date;
    }
  | {
      ok: false;
      reason: "invalid" | "expired" | "locked" | "mismatch";
    };

/**
 * Verify OTP against the server-side HMAC digest, increment attempt count on
 * mismatch, atomically consume the OTP challenge on match, and mint a
 * single-use verified ticket (`auth_ticket` or `forgot_ticket`).
 */
export async function verifyOtpAndIssueTicket(input: {
  rawToken: string;
  purpose: SeniorsOtpPurpose;
  expectedModes: SeniorsChallengeMode[];
  email: string;
  otp: string;
  nextPurpose: SeniorsTicketPurpose;
}): Promise<VerifyOtpResult> {
  const prisma = requireDb();
  const rawToken = input.rawToken.trim();
  const email = input.email.trim().toLowerCase();
  const otp = input.otp.trim();
  if (!rawToken || !email || !otp) return { ok: false, reason: "invalid" };

  const tokenDigest = hashCookieToken(rawToken);
  const now = currentTime();

  try {
    const challenge = await prisma.seniorsAuthChallenge.findUnique({
      where: { tokenDigest },
    });
    if (
      !challenge ||
      challenge.purpose !== input.purpose ||
      !input.expectedModes.includes(challenge.mode as SeniorsChallengeMode) ||
      challenge.email !== email
    ) {
      return { ok: false, reason: "invalid" };
    }

    if (challenge.consumedAt || challenge.supersededAt) {
      return { ok: false, reason: "invalid" };
    }
    if (challenge.expiresAt <= now) {
      return { ok: false, reason: "expired" };
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      return { ok: false, reason: "locked" };
    }

    const candidateDigest = hashOtpSecret(
      challenge.email,
      challenge.mode as SeniorsChallengeMode,
      input.purpose,
      otp,
      tokenDigest,
    );

    if (!constantTimeEqualHex(candidateDigest, challenge.otpDigest)) {
      const updated = await prisma.seniorsAuthChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          supersededAt: null,
          attempts: { lt: challenge.maxAttempts },
        },
        data: { attempts: { increment: 1 } },
      });
      if (updated.count === 0) return { ok: false, reason: "locked" };
      const lockedUpdate = await prisma.seniorsAuthChallenge.updateMany({
        where: {
          id: challenge.id,
          attempts: { gte: challenge.maxAttempts },
          supersededAt: null,
        },
        data: {
          supersededAt: now,
          otpDigest: "",
          passwordHash: "",
          eligibleUserIds: [] as unknown as object,
        },
      });
      if (lockedUpdate.count > 0 || challenge.attempts + 1 >= challenge.maxAttempts) {
        return { ok: false, reason: "locked" };
      }
      return { ok: false, reason: "mismatch" };
    }

    const ticketToken = generateOpaqueToken();
    const ticketDigest = hashCookieToken(ticketToken);
    const ticketExpiresAt = new Date(now.getTime() + TICKET_TTL_MS);

    const issued = await prisma.$transaction(async (tx) => {
      const consumed = await tx.seniorsAuthChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          supersededAt: null,
          expiresAt: { gt: now },
          attempts: { lt: challenge.maxAttempts },
        },
        data: {
          consumedAt: now,
          otpDigest: "",
          passwordHash: "",
          eligibleUserIds: [] as unknown as object,
        },
      });
      if (consumed.count !== 1) return null;

      await tx.seniorsAuthChallenge.updateMany({
        where: {
          email: challenge.email,
          mode: challenge.mode,
          purpose: input.nextPurpose,
          consumedAt: null,
          supersededAt: null,
        },
        data: {
          supersededAt: now,
          otpDigest: "",
          passwordHash: "",
          eligibleUserIds: [] as unknown as object,
        },
      });

      await tx.seniorsAuthChallenge.create({
        data: {
          tokenDigest: ticketDigest,
          purpose: input.nextPurpose,
          mode: challenge.mode,
          email: challenge.email,
          tenantSlug: challenge.tenantSlug,
          otpDigest: "",
          passwordHash: challenge.passwordHash,
          eligibleUserIds: (challenge.eligibleUserIds ?? []) as unknown as object,
          attempts: 0,
          maxAttempts: 1,
          resendCount: 0,
          expiresAt: ticketExpiresAt,
        },
      });

      return {
        mode: challenge.mode as SeniorsChallengeMode,
        email: challenge.email,
        ticketToken,
        expiresAt: ticketExpiresAt,
      };
    });

    if (!issued) return { ok: false, reason: "invalid" };
    return { ok: true, ...issued };
  } catch (error) {
    if (error instanceof ChallengeStoreUnavailableError) throw error;
    throw new ChallengeStoreUnavailableError(
      error instanceof Error ? error.message : "Failed to verify OTP challenge",
    );
  }
}

export type ActiveTicketRecord = {
  id: string;
  purpose: SeniorsTicketPurpose;
  mode: SeniorsChallengeMode;
  email: string;
  tenantSlug: string;
  passwordHash: string;
  eligibleUserIds: EligibleChallengeUser[];
  expiresAt: Date;
};

/**
 * Inspect an active, unconsumed, un-superseded verified ticket without yet
 * consuming it (so multi-step validation errors like `needsSchoolCode` can
 * prompt without destroying the ticket prematurely).
 */
export async function readActiveVerifiedTicket(input: {
  rawToken: string;
  purpose: SeniorsTicketPurpose;
  expectedModes?: SeniorsChallengeMode[];
}): Promise<ActiveTicketRecord | null> {
  const prisma = requireDb();
  const rawToken = input.rawToken.trim();
  if (!rawToken) return null;

  const tokenDigest = hashCookieToken(rawToken);
  const now = currentTime();
  try {
    const row = await prisma.seniorsAuthChallenge.findUnique({
      where: { tokenDigest },
    });
    if (!row || row.purpose !== input.purpose) return null;
    if (
      input.expectedModes &&
      !input.expectedModes.includes(row.mode as SeniorsChallengeMode)
    ) {
      return null;
    }
    if (row.consumedAt || row.supersededAt || row.expiresAt <= now) return null;

    const eligible = Array.isArray(row.eligibleUserIds)
      ? (row.eligibleUserIds as unknown as EligibleChallengeUser[])
      : [];

    return {
      id: row.id,
      purpose: row.purpose as SeniorsTicketPurpose,
      mode: row.mode as SeniorsChallengeMode,
      email: row.email,
      tenantSlug: row.tenantSlug,
      passwordHash: row.passwordHash,
      eligibleUserIds: eligible,
      expiresAt: row.expiresAt,
    };
  } catch (error) {
    if (error instanceof ChallengeStoreUnavailableError) throw error;
    throw new ChallengeStoreUnavailableError(
      error instanceof Error ? error.message : "Failed to read auth ticket",
    );
  }
}

/**
 * Atomically consume a verified ticket inside an existing Prisma transaction
 * (or standalone if no `tx` provided). Returns `false` if already consumed,
 * expired, or superseded — preventing concurrent replay attacks.
 */
export async function consumeTicketAtomic(
  ticketId: string,
  txClient?: Pick<ReturnType<typeof getPrismaClient>, "seniorsAuthChallenge">,
): Promise<boolean> {
  const client = txClient ?? requireDb();
  const now = currentTime();
  const res = await client.seniorsAuthChallenge.updateMany({
    where: {
      id: ticketId,
      consumedAt: null,
      supersededAt: null,
      expiresAt: { gt: now },
    },
    data: {
      consumedAt: now,
      otpDigest: "",
      passwordHash: "",
      eligibleUserIds: [] as unknown as object,
    },
  });
  return res.count === 1;
}
