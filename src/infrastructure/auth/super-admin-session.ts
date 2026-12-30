import { SignJWT } from "jose";
import type { NextRequest, NextResponse } from "next/server";
import type { SuperAdminSession } from "@/domain/entities/super-admin";
import {
  getAuthSigningKey,
  AUTH_SUPER_ADMIN_COOKIE,
} from "@/infrastructure/auth/auth-constants";
import { verifySuperAdminToken } from "@/infrastructure/auth/edge-jwt";
import { setCookieOnResponse } from "@/infrastructure/auth/response-cookies";
import { getSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";

import { SENIORS_CONTROL_VIEWER_COOKIE } from "@/shared/lib/seniors-viewer";

export { verifySuperAdminToken };

function isProd() {
  return process.env.NODE_ENV === "production";
}

async function signSuperAdminToken(session: SuperAdminSession): Promise<string> {
  const tv =
    typeof session.tv === "number" && Number.isFinite(session.tv)
      ? session.tv
      : await getSuperAdminSessionVersion(session.userId);
  return new SignJWT({
    userId: session.userId,
    role: "super-admin",
    email: session.email,
    fullName: session.fullName,
    tv,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getAuthSigningKey());
}

export async function setSuperAdminSessionCookie(
  response: NextResponse,
  session: SuperAdminSession,
) {
  const token = await signSuperAdminToken(session);
  setCookieOnResponse(response, AUTH_SUPER_ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  setCookieOnResponse(response, SENIORS_CONTROL_VIEWER_COOKIE, crypto.randomUUID(), {
    httpOnly: false,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export function clearSuperAdminSessionCookie(response: NextResponse) {
  setCookieOnResponse(response, AUTH_SUPER_ADMIN_COOKIE, "", {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  setCookieOnResponse(response, SENIORS_CONTROL_VIEWER_COOKIE, "", {
    httpOnly: false,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getSuperAdminSessionFromRequest(
  request: NextRequest,
): Promise<SuperAdminSession | null> {
  const token = request.cookies.get(AUTH_SUPER_ADMIN_COOKIE)?.value;
  if (!token) return null;
  return verifySuperAdminToken(token);
}
