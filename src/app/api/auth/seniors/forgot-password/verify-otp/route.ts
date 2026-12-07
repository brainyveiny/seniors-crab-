import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  ChallengeStoreUnavailableError,
  verifyOtpAndIssueTicket,
} from "@/infrastructure/auth/seniors-auth-challenges";
import {
  clearSeniorsOtpChallengeCookie,
  getSeniorsOtpTokenFromRequest,
  setSeniorsAuthTicketCookie,
} from "@/infrastructure/auth/seniors-auth-session";
import { isDatabaseConfigured } from "@/infrastructure/database/prisma";
import {
  clientIpFromRequest,
  enforceDistributedRateLimit,
} from "@/infrastructure/seniors/rate-limit";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  try {
    const body = (await request.json()) as { email?: string; otp?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const otp = body.otp?.trim() ?? "";

    if (!email || !otp) {
      return NextResponse.json({ error: "email and otp are required" }, { status: 400 });
    }

    const ip = clientIpFromRequest(request);
    const limited = await enforceDistributedRateLimit(
      [
        { key: `otp-verify:ip:${ip}`, maxRequests: 10, windowMs: 10 * 60_000 },
        { key: `otp-verify:acct:${ip}:${email}`, maxRequests: 5, windowMs: 10 * 60_000 },
      ],
      "Too many OTP attempts. Please request a new code.",
    );
    if (limited) return limited;

    const rawToken = getSeniorsOtpTokenFromRequest(request);
    if (!rawToken) {
      return NextResponse.json({ error: "Invalid or expired OTP" }, { status: 400 });
    }

    const result = await verifyOtpAndIssueTicket({
      rawToken,
      purpose: "forgot_otp",
      expectedModes: ["forgot"],
      email,
      otp,
      nextPurpose: "forgot_ticket",
    });

    if (!result.ok) {
      if (result.reason === "locked") {
        const res = NextResponse.json(
          { error: "Too many OTP attempts. Please request a new code." },
          { status: 429 },
        );
        clearSeniorsOtpChallengeCookie(res);
        return res;
      }
      return NextResponse.json({ error: "Invalid or expired OTP" }, { status: 400 });
    }

    const response = NextResponse.json({ ok: true });
    clearSeniorsOtpChallengeCookie(response);
    setSeniorsAuthTicketCookie(response, result.ticketToken);
    return response;
  } catch (error) {
    if (error instanceof ChallengeStoreUnavailableError) {
      return NextResponse.json(
        { error: "Verification service temporarily unavailable." },
        { status: 503 },
      );
    }
    console.error("[auth/seniors/forgot-password/verify-otp POST]", error);
    return NextResponse.json({ error: "Failed to verify OTP" }, { status: 500 });
  }
}
