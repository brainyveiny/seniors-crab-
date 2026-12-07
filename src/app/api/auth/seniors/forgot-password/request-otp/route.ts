import { randomBytes } from "node:crypto";
import { after, NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SENIORS_ROLES } from "@/infrastructure/auth/auth-constants";
import { generateOtp } from "@/infrastructure/auth/phone";
import {
  ChallengeCooldownError,
  ChallengeStoreUnavailableError,
  issueOtpChallenge,
} from "@/infrastructure/auth/seniors-auth-challenges";
import { setSeniorsOtpChallengeCookie } from "@/infrastructure/auth/seniors-auth-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { sendPlatformEmail } from "@/infrastructure/notifications/email-service";
import { isDevOtpExposed } from "@/infrastructure/notifications/msg91-otp-service";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";

const GENERIC_FORGOT_MESSAGE =
  "If an account exists for this email, we sent a reset code.";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimited = await enforceDistributedRateLimit([
    { key: `request-otp:ip:${ip}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (ipLimited) return ipLimited;

  let body: { email?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body.email !== "string" || body.email.length > 254) {
    return NextResponse.json({ error: "Invalid verification request" }, { status: 400 });
  }
  const email = body.email?.trim().toLowerCase() ?? "";

  if (!email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  const emailLimited = await enforceDistributedRateLimit([
    { key: `request-otp:email:${email}`, maxRequests: 5, windowMs: 10 * 60 * 1000 },
  ]);
  if (emailLimited) return emailLimited;

  try {
    const prisma = getPrismaClient();
    const users = await prisma.platformUser.findMany({
      where: {
        email,
        userType: { in: [...SENIORS_ROLES] },
        tenant: { activeTemplateId: "seniors-platform" },
      },
      select: { id: true },
      take: 1,
    });

    // Enforce the same cooldown & response cadence even when no user exists to prevent email enumeration.
    if (users.length === 0) {
      await issueOtpChallenge({
        purpose: "forgot_otp",
        mode: "forgot",
        email,
        otp: generateOtp(),
      });
      const response = NextResponse.json({ ok: true, message: GENERIC_FORGOT_MESSAGE }, { headers: { "Cache-Control": "no-store" } });
      // Same public cookie shape; this random value does not identify a usable challenge.
      setSeniorsOtpChallengeCookie(response, randomBytes(24).toString("base64url"));
      return response;
    }

    const otp = generateOtp();
    const { rawToken } = await issueOtpChallenge({
      purpose: "forgot_otp",
      mode: "forgot",
      email,
      otp,
    });

    const html = `<h1>Reset your Seniors password</h1><p>Use this code to reset your password:</p><p style="font-size:28px;letter-spacing:4px;font-weight:700">${otp}</p><p>This code expires in 10 minutes. If you did not request this, ignore the email.</p>`;

    const send = () => sendPlatformEmail({
      to: email,
      subject: `Seniors password reset code: ${otp}`,
      html,
      templateKey: "seniors_forgot_otp",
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
      message: GENERIC_FORGOT_MESSAGE,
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
    console.error("[auth/seniors/forgot-password/request-otp POST]", error);
    return NextResponse.json({ error: "Failed to request reset" }, { status: 500 });
  }
}
