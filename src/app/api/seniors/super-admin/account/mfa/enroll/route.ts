import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import {
  buildOtpauthUri,
  encryptMfaSecret,
  generateTotpSecret,
} from "@/infrastructure/auth/super-admin-mfa";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { renderQrSvg } from "@/shared/lib/qr-svg";

export async function POST() {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  const limited = await enforceDistributedRateLimit([
    { key: `super-admin-mfa-enroll:${auth.userId}`, maxRequests: 10, windowMs: 10 * 60 * 1000 },
  ]);
  if (limited) return limited;

  const prisma = getPrismaClient();
  const existing = await prisma.platformSuperAdmin.findUnique({
    where: { id: auth.userId },
    select: { id: true, email: true, mfaEnabled: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }
  if (existing.mfaEnabled) {
    return NextResponse.json(
      { error: "MFA is already enabled. Disable it first to re-enroll." },
      { status: 409 },
    );
  }

  const secret = generateTotpSecret();
  const encrypted = encryptMfaSecret(secret);
  await prisma.platformSuperAdmin.update({
    where: { id: existing.id },
    data: { mfaPendingEncrypted: encrypted },
  });

  const otpauthUri = buildOtpauthUri({ secret, email: existing.email });
  const qrSvg = renderQrSvg(otpauthUri, { size: 192, margin: 4 });

  return NextResponse.json({
    ok: true,
    secret,
    otpauthUri,
    qrSvg,
  });
}
