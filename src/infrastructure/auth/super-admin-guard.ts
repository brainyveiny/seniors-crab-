import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { SuperAdminSession } from "@/domain/entities/super-admin";
import { AUTH_SUPER_ADMIN_COOKIE } from "@/infrastructure/auth/auth-constants";
import {
  getSuperAdminSessionVersion,
  SessionRevocationStoreError,
} from "@/infrastructure/auth/seniors-session-versions";
import { verifySuperAdminToken } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";
import { SENIORS_PRODUCT_ADMIN_LOGIN } from "@/shared/lib/seniors-platform-urls";

/**
 * Super-admin sessions are verified against active account state and the
 * server-side `SeniorsSessionVersion` epoch. Fails closed on missing version
 * store or mismatched tokenVersion.
 */
async function resolveActiveSuperAdmin(): Promise<SuperAdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_SUPER_ADMIN_COOKIE)?.value;
  const session = token ? await verifySuperAdminToken(token) : null;
  if (!session) return null;
  if (typeof session.tv !== "number" || !Number.isFinite(session.tv)) {
    return null;
  }
  try {
    const [admin, currentVersion] = await Promise.all([
      getPrismaClient().platformSuperAdmin.findUnique({
        where: { id: session.userId },
        select: { isActive: true },
      }),
      getSuperAdminSessionVersion(session.userId),
    ]);
    if (!admin?.isActive) return null;
    if (session.tv !== currentVersion) return null;
    return session;
  } catch (error) {
    if (error instanceof SessionRevocationStoreError) return null;
    throw error;
  }
}

export async function requireSuperAdminApi(): Promise<SuperAdminSession | NextResponse> {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }
  const session = await resolveActiveSuperAdmin();
  if (!session) {
    return NextResponse.json({ error: "Super admin login required" }, { status: 401 });
  }
  return session;
}

export async function requireSuperAdminPage(): Promise<SuperAdminSession> {
  const session = await resolveActiveSuperAdmin();
  if (!session) redirect(SENIORS_PRODUCT_ADMIN_LOGIN);
  return session;
}
