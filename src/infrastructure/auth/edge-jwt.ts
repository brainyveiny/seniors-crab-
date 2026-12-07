import { jwtVerify } from "jose";
import type { SuperAdminSession } from "@/domain/entities/super-admin";
import { getAuthSigningKey, type SeniorsRole } from "@/infrastructure/auth/auth-constants";

type Role =
  | "student"
  | "admin"
  | "sub-admin"
  | "expert"
  | SeniorsRole;

export interface AuthSession {
  userId: string;
  tenant: string;
  role: Role;
  email: string;
  fullName: string;
  /** Set when a platform super admin is managing this tenant via impersonation */
  impersonatedBy?: string;
  /** Super-admin session revocation epoch captured when impersonation started. */
  impersonatedTv?: number;
  /** Session revocation epoch (`SeniorsSessionVersion`). */
  tv?: number;
}

export async function verifyAdminToken(token: string): Promise<AuthSession | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSigningKey());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.tenant !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.fullName !== "string"
    ) {
      return null;
    }

    const session: AuthSession = {
      userId: payload.userId,
      tenant: payload.tenant,
      role: payload.role as Role,
      email: payload.email,
      fullName: payload.fullName,
    };
    if (typeof payload.impersonatedBy === "string") {
      session.impersonatedBy = payload.impersonatedBy;
    }
    if (typeof payload.impersonatedTv === "number" && Number.isFinite(payload.impersonatedTv)) {
      session.impersonatedTv = payload.impersonatedTv;
    }
    if (typeof payload.tv === "number" && Number.isFinite(payload.tv)) {
      session.tv = payload.tv;
    }
    return session;
  } catch {
    return null;
  }
}

export async function verifySuperAdminToken(
  token: string,
): Promise<SuperAdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSigningKey());
    if (
      payload.role !== "super-admin" ||
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.fullName !== "string"
    ) {
      return null;
    }
    const session: SuperAdminSession = {
      userId: payload.userId,
      role: "super-admin",
      email: payload.email,
      fullName: payload.fullName,
    };
    if (typeof payload.tv === "number" && Number.isFinite(payload.tv)) {
      session.tv = payload.tv;
    }
    return session;
  } catch {
    return null;
  }
}
