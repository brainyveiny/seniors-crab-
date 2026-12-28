import { SignJWT } from "jose";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import {
  AUTH_ADMIN_COOKIE,
  AUTH_PARENT_COOKIE,
  getAuthSigningKey,
  AUTH_STUDENT_COOKIE,
  AUTH_TEACHER_COOKIE,
} from "@/infrastructure/auth/auth-constants";
import {
  type AuthSession,
  verifyAdminToken,
} from "@/infrastructure/auth/edge-jwt";
import { setCookieOnResponse } from "@/infrastructure/auth/response-cookies";
import { getUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { verifyActiveStudentToken } from "@/infrastructure/auth/student-session-revocation";
import { SENIORS_VIEWER_COOKIE } from "@/shared/lib/seniors-viewer";

export { type AuthSession, verifyAdminToken };

async function resolveTokenVersion(session: AuthSession): Promise<number> {
  if (typeof session.tv === "number" && Number.isFinite(session.tv)) {
    return session.tv;
  }
  return getUserSessionVersion(session.userId);
}

async function signSessionToken(
  session: AuthSession,
  expiresIn: string,
): Promise<string> {
  const tv = await resolveTokenVersion(session);
  const claims: Record<string, string | number> = {
    userId: session.userId,
    tenant: session.tenant,
    role: session.role,
    email: session.email,
    fullName: session.fullName,
    tv,
  };
  if (session.role === "student") claims.jti = crypto.randomUUID();
  if (session.impersonatedBy) {
    claims.impersonatedBy = session.impersonatedBy;
  }
  if (typeof session.impersonatedTv === "number" && Number.isFinite(session.impersonatedTv)) {
    claims.impersonatedTv = session.impersonatedTv;
  }

  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getAuthSigningKey());
}

export async function createAdminSessionToken(
  session: AuthSession,
  expiresIn = "7d",
): Promise<string> {
  return signSessionToken(session, expiresIn);
}

function isProd() {
  return process.env.NODE_ENV === "production";
}

export function setSeniorsViewerCookie(response: NextResponse) {
  setCookieOnResponse(response, SENIORS_VIEWER_COOKIE, crypto.randomUUID(), {
    httpOnly: false,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSeniorsViewerCookie(response: NextResponse) {
  setCookieOnResponse(response, SENIORS_VIEWER_COOKIE, "", {
    httpOnly: false,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function setAdminSessionCookie(
  response: NextResponse,
  session: AuthSession,
) {
  const impersonating = Boolean(session.impersonatedBy);
  const token = await signSessionToken(session, impersonating ? "15m" : "7d");
  setCookieOnResponse(response, AUTH_ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: impersonating ? 15 * 60 : 60 * 60 * 24 * 7,
  });
  setSeniorsViewerCookie(response);
}

export async function setStudentSessionCookie(
  response: NextResponse,
  session: AuthSession,
) {
  const token = await signSessionToken(session, "7d");
  setCookieOnResponse(response, AUTH_STUDENT_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  setSeniorsViewerCookie(response);
}

export function clearAdminSessionCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_ADMIN_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export function clearStudentSessionCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_STUDENT_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function setParentSessionCookie(
  response: NextResponse,
  session: AuthSession,
) {
  const token = await signSessionToken(session, "7d");
  setCookieOnResponse(response, AUTH_PARENT_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  setSeniorsViewerCookie(response);
}

export function clearParentSessionCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_PARENT_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function setTeacherSessionCookie(
  response: NextResponse,
  session: AuthSession,
) {
  const token = await signSessionToken(session, "7d");
  setCookieOnResponse(response, AUTH_TEACHER_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  setSeniorsViewerCookie(response);
}

export function clearTeacherSessionCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_TEACHER_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getParentSessionFromRequest(
  request: NextRequest,
): Promise<AuthSession | null> {
  const token = request.cookies.get(AUTH_PARENT_COOKIE)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function getTeacherSessionFromRequest(
  request: NextRequest,
): Promise<AuthSession | null> {
  const token = request.cookies.get(AUTH_TEACHER_COOKIE)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function getParentSessionFromCookies(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_PARENT_COOKIE)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function getTeacherSessionFromCookies(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_TEACHER_COOKIE)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function getAdminSessionFromRequest(
  request: NextRequest,
): Promise<AuthSession | null> {
  const bearer = request.headers.get("authorization");
  if (bearer?.startsWith("Bearer ")) {
    const token = bearer.slice(7).trim();
    if (token) {
      const session = await verifyAdminToken(token);
      if (session) return session;
    }
  }

  const token = request.cookies.get(AUTH_ADMIN_COOKIE)?.value;
  if (!token) return null;
  const session = await verifyAdminToken(token);
  if (!session) return null;
  return session;
}

export async function getStudentSessionFromRequest(
  request: NextRequest,
): Promise<AuthSession | null> {
  const token = request.cookies.get(AUTH_STUDENT_COOKIE)?.value;
  if (!token) return null;
  const session = await verifyActiveStudentToken(token);
  if (!session) return null;
  return session;
}

export async function getStudentSessionFromCookies(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_STUDENT_COOKIE)?.value;
  if (!token) return null;
  const session = await verifyActiveStudentToken(token);
  if (!session) return null;
  return session;
}
