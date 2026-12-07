import { SignJWT, jwtVerify } from "jose";
import type { NextRequest, NextResponse } from "next/server";
import {
  getAuthSigningKey,
  AUTH_SENIORS_AUTH_TICKET_COOKIE,
  AUTH_SENIORS_JOIN_REQUEST_COOKIE,
  AUTH_SENIORS_OTP_COOKIE,
} from "@/infrastructure/auth/auth-constants";
import type { SeniorsRole } from "@/infrastructure/auth/auth-constants";
import { setCookieOnResponse } from "@/infrastructure/auth/response-cookies";
import { SENIORS_SCHOOL_COOKIE } from "@/shared/lib/seniors-platform-urls";

export type SeniorsAuthMode = "login" | "signup" | "forgot";

export interface SeniorsJoinRequestSession {
  purpose: "seniors-join-request";
  requestId: string;
  tenant: string;
  role: "student" | "teacher" | "parent";
}

function isProd() {
  return process.env.NODE_ENV === "production";
}

async function sign(payload: Record<string, unknown>, expiresIn: string) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getAuthSigningKey());
}

async function verify<T>(token: string): Promise<T | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSigningKey());
    return payload as T;
  } catch {
    return null;
  }
}

const CHALLENGE_COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 10,
};

/** Stores ONLY an opaque random challenge token; OTP/password digests stay server-side. */
export function setSeniorsOtpChallengeCookie(
  response: NextResponse,
  rawToken: string,
) {
  setCookieOnResponse(response, AUTH_SENIORS_OTP_COOKIE, rawToken, {
    ...CHALLENGE_COOKIE_OPTS,
    secure: isProd(),
  });
}

export function clearSeniorsOtpChallengeCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_SENIORS_OTP_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export function getSeniorsOtpTokenFromRequest(request: NextRequest): string | null {
  const token = request.cookies.get(AUTH_SENIORS_OTP_COOKIE)?.value?.trim();
  return token || null;
}

/** Stores ONLY an opaque random ticket token; verified state & hash stay server-side. */
export function setSeniorsAuthTicketCookie(
  response: NextResponse,
  rawToken: string,
) {
  setCookieOnResponse(response, AUTH_SENIORS_AUTH_TICKET_COOKIE, rawToken, {
    ...CHALLENGE_COOKIE_OPTS,
    secure: isProd(),
  });
}

export function clearSeniorsAuthTicketCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_SENIORS_AUTH_TICKET_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export function getSeniorsAuthTicketTokenFromRequest(
  request: NextRequest,
): string | null {
  const token = request.cookies.get(AUTH_SENIORS_AUTH_TICKET_COOKIE)?.value?.trim();
  return token || null;
}

const JOIN_REQUEST_COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24, // 24 hours
};

export async function setSeniorsJoinRequestSessionCookie(
  response: NextResponse,
  session: SeniorsJoinRequestSession,
) {
  const token = await sign({
    purpose: session.purpose,
    requestId: session.requestId,
    tenant: session.tenant,
    role: session.role,
  }, "24h");
  setCookieOnResponse(response, AUTH_SENIORS_JOIN_REQUEST_COOKIE, token, {
    ...JOIN_REQUEST_COOKIE_OPTS,
    secure: isProd(),
  });
}

export function clearSeniorsJoinRequestSessionCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_SENIORS_JOIN_REQUEST_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getSeniorsJoinRequestSessionFromRequest(
  request: NextRequest,
): Promise<SeniorsJoinRequestSession | null> {
  const token = request.cookies.get(AUTH_SENIORS_JOIN_REQUEST_COOKIE)?.value;
  if (!token) return null;
  const payload = await verify<SeniorsJoinRequestSession>(token);
  if (
    !payload ||
    payload.purpose !== "seniors-join-request" ||
    typeof payload.requestId !== "string" ||
    typeof payload.tenant !== "string" ||
    (payload.role !== "student" &&
      payload.role !== "teacher" &&
      payload.role !== "parent")
  ) {
    return null;
  }
  return payload;
}

export function isJoinRequestRole(
  role: SeniorsRole,
): role is "student" | "teacher" | "parent" {
  return role === "student" || role === "teacher" || role === "parent";
}

export function setSeniorsSchoolCookie(response: NextResponse, slug: string) {
  setCookieOnResponse(response, SENIORS_SCHOOL_COOKIE, slug, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSeniorsSchoolCookie(response: NextResponse) {
  setCookieOnResponse(response, SENIORS_SCHOOL_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}
