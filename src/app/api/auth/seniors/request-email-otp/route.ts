import { randomBytes } from "node:crypto";
import { after, NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SENIORS_ROLES } from "@/infrastructure/auth/auth-constants";
import { hashPassword, verifyPassword } from "@/infrastructure/auth/password";
import { generateOtp } from "@/infrastructure/auth/phone";
import {
  ChallengeCooldownError,
  bindLoginCredential,
  ChallengeStoreUnavailableError,
  type EligibleChallengeUser,
  issueOtpChallenge,
} from "@/infrastructure/auth/seniors-auth-challenges";
import {
  setSeniorsOtpChallengeCookie,
  type SeniorsAuthMode,
} from "@/infrastructure/auth/seniors-auth-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { sendPlatformEmail } from "@/infrastructure/notifications/email-service";
import { isDevOtpExposed } from "@/infrastructure/notifications/msg91-otp-service";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";

// Dummy bcrypt hash used to equalize work when a login-mode email has no match.
const DUMMY_BCRYPT_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimited = await enforceDistributedRateLimit([
    { key: `req-email-otp:ip:${ip}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (ipLimited) return ipLimited;

  let body: {
    email?: string;
    password?: string;
    mode?: SeniorsAuthMode;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body.email !== "string" || body.email.length > 254 ||
      typeof body.password !== "string" || body.password.length > 72 ||
      (body.mode !== undefined && body.mode !== "login" && body.mode !== "signup")) {
    return NextResponse.json({ error: "Invalid verification request" }, { status: 400 });
  }
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password?.trim() ?? "";
  const mode: SeniorsAuthMode = body.mode === "signup" ? "signup" : "login";

  if (!email || !password) {
    return NextResponse.json(
      { error: "email and password are required" },
      { status: 400 },
    );
  }
  if (mode === "signup" && (password.length < 8 || Buffer.byteLength(password, "utf8") > 72)) {
    return NextResponse.json(
      { error: "Choose a password of at least 8 characters and at most 72 UTF-8 bytes." },
      { status: 400 },
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters" },
      { status: 400 },
    );
  }

  const emailLimited = await enforceDistributedRateLimit([
    { key: `req-email-otp:email:${email}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (emailLimited) return emailLimited;

  try {
    const prisma = getPrismaClient();
    const eligibleUserIds: EligibleChallengeUser[] = [];
    let signupPasswordHash = "";
    let shouldSendOtp = true;

    if (mode === "login") {
      const candidates = await prisma.platformUser.findMany({
        where: {
          email,
          userType: { in: [...SENIORS_ROLES] },
          tenant: { activeTemplateId: "seniors-platform" },
        },
        select: {
          id: true,
          tenantId: true,
          userType: true,
          passwordHash: true,
          tenant: { select: { slug: true } },
        },
      });

      if (candidates.length === 0) {
        await verifyPassword(password, DUMMY_BCRYPT_HASH);
        shouldSendOtp = false;
      } else {
        for (const user of candidates) {
          if (user.passwordHash && (await verifyPassword(password, user.passwordHash))) {
            eligibleUserIds.push({
              id: user.id,
              tenantId: user.tenantId,
              tenantSlug: user.tenant.slug,
              role: user.userType,
              credentialBinding: bindLoginCredential(user.id, user.passwordHash),
            });
          }
        }
        if (eligibleUserIds.length === 0) {
          shouldSendOtp = false;
        }
      }
    } else {
      // Never retain plaintext password: hash immediately before challenge persistence.
      signupPasswordHash = await hashPassword(password);
    }

    const otp = generateOtp();

    if (!shouldSendOtp) {
      // Equalize server state & cooldown behavior without exposing whether the account exists.
      await issueOtpChallenge({
        purpose: "email_otp",
        mode: "login",
        email,
        otp: generateOtp(),
        eligibleUserIds: [],
      });
      const response = NextResponse.json({ ok: true, message: "If your credentials are valid, a verification code has been sent." }, { headers: { "Cache-Control": "no-store" } });
      // Same public cookie shape; this random value does not identify a usable challenge.
      setSeniorsOtpChallengeCookie(response, randomBytes(24).toString("base64url"));
      return response;
    }

    const { rawToken } = await issueOtpChallenge({
      purpose: "email_otp",
      mode,
      email,
      otp,
      passwordHash: signupPasswordHash,
      eligibleUserIds,
    });

    const html = `<h1>Your verification code</h1><p>Use this code to continue signing in to Seniors:</p><p style="font-size:28px;letter-spacing:4px;font-weight:700">${otp}</p><p>This code expires in 10 minutes.</p>`;

    const send = () => sendPlatformEmail({
      to: email,
      subject: `Your Seniors verification code: ${otp}`,
      html,
      templateKey: "seniors_email_otp",
    });
    let exposeDev = false;
    if (process.env.NODE_ENV === "production") {
      // Do not make the public response depend on provider latency or delivery errors.
      after(async () => {
        try {
          const result = await send();
          if (result.status !== "sent") console.error("[seniors OTP] Email delivery unavailable");
        } catch { console.error("[seniors OTP] Email delivery unavailable"); }
      });
    } else {
      const result = await send();
      exposeDev = isDevOtpExposed() || result.status === "queued_dev" || result.status === "failed";
    }
    const response = NextResponse.json({
      ok: true,
      message: mode === "login" ? "If your credentials are valid, a verification code has been sent." : "If delivery is available, a verification code will be sent.",
      ...(exposeDev ? { devOtp: otp } : {}),
    }, { headers: { "Cache-Control": "no-store" } });
    setSeniorsOtpChallengeCookie(response, rawToken);
    return response;
  } catch (error) {
    if (error instanceof ChallengeCooldownError) {
      return NextResponse.json(
        { error: error.message },
        { status: 429, headers: { "Retry-After": String(error.retryAfterSeconds) } },
      );
    }
    if (error instanceof ChallengeStoreUnavailableError) {
      return NextResponse.json(
        { error: "Verification service temporarily unavailable." },
        { status: 503 },
      );
    }
    console.error("[auth/seniors/request-email-otp POST]", error);
    return NextResponse.json({ error: "Failed to request OTP" }, { status: 500 });
  }
}
