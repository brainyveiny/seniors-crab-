import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { hashPassword, verifyPassword } from "@/infrastructure/auth/password";
import { bumpSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { setSuperAdminSessionCookie } from "@/infrastructure/auth/super-admin-session";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  const limited = await enforceDistributedRateLimit([{
    key: "super-admin-password:" + auth.userId, maxRequests: 5, windowMs: 10 * 60 * 1000,
  }]);
  if (limited) return limited;
  const body = await readSeniorsJsonObject(request);
  if (!body || typeof body.currentPassword !== "string" || typeof body.newPassword !== "string") {
    return NextResponse.json({ error: "Both passwords are required" }, { status: 400 });
  }
  const currentPassword = body.currentPassword;
  const newPassword = body.newPassword.trim();
  if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72 || Buffer.byteLength(currentPassword, "utf8") > 72) {
    return NextResponse.json({ error: "Use a new password of at least 8 characters and at most 72 bytes." }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const admin = await prisma.platformSuperAdmin.findUnique({ where: { id: auth.userId } });
  if (!admin || !(await verifyPassword(currentPassword, admin.passwordHash))) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
  }

  const nextHash = await hashPassword(newPassword);
  const newTv = await prisma.$transaction(async (tx) => {
    const updated = await tx.platformSuperAdmin.updateMany({
      where: { id: admin.id, isActive: true, passwordHash: admin.passwordHash },
      data: { passwordHash: nextHash },
    });
    if (updated.count !== 1) return null;
    return bumpSuperAdminSessionVersion(admin.id, tx);
  });
  if (newTv === null) return NextResponse.json({ error: "Account changed. Sign in again." }, { status: 409 });
  await logPlatformAction(auth, "super-admin.password", { summary: "Changed own password" });

  const response = NextResponse.json({ ok: true });
  await setSuperAdminSessionCookie(response, {
    userId: auth.userId,
    role: "super-admin",
    email: auth.email,
    fullName: auth.fullName,
    tv: newTv,
  });
  return response;
}
