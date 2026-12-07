import { NextResponse } from "next/server";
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
      return NextResponse.json({
        ok: true,
        message: GENERIC_FORGOT_MESSAGE,
      });
    }

    const otp = generateOtp();
    const { rawToken } = await issueOtpChallenge({
      purpose: "forgot_otp",
      mode: "forgot",
      email,
      otp,
    });

    const html = `<h1>Reset your Seniors password</h1><p>Use this code to reset your password:</p><p style="font-size:28px;letter-spacing:4px;font-weight:700">${otp}</p><p>This code expires in 10 minutes. If you did not request this, ignore the email.</p>`;

    const emailResult = await sendPlatformEmail({
      to: email,
      subject: `Seniors password reset code: ${otp}`,
      html,
      templateKey: "seniors_forgot_otp",
    });

    const isNonProd = process.env.NODE_ENV !== "production";
    const exposeDev =
      isNonProd &&
      (isDevOtpExposed() ||
        emailResult.status === "queued_dev" ||
        emailResult.status === "failed");

    if (emailResult.status === "failed") {
      console.error(
        "[seniors-forgot-otp] Resend failed",
        emailResult.errorMessage,
        "from=",
        emailResult.fromEmail,
      );
      if (!isNonProd) {
        return NextResponse.json(
          { error: "Could not send OTP email. Try again later." },
          { status: 502 },
        );
      }
      console.info("[seniors-forgot-otp:dev]", email, "email failed in non-prod");
    }

    if (emailResult.status === "sent") {
      console.info("[seniors-forgot-otp] sent via Resend", email, emailResult.providerId);
    }

    const response = NextResponse.json({
      ok: true,
      message: GENERIC_FORGOT_MESSAGE,
      ...(exposeDev ? { devOtp: otp } : {}),
    });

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
