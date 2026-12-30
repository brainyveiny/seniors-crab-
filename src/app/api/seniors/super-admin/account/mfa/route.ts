import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { getPrismaClient } from "@/infrastructure/database/prisma";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  const admin = await getPrismaClient().platformSuperAdmin.findUnique({
    where: { id: auth.userId },
    select: {
      mfaEnabled: true,
      mfaEnrolledAt: true,
      mfaPendingEncrypted: true,
      mfaRecoveryCodeHashes: true,
    },
  });
  if (!admin) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  return NextResponse.json({
    mfaEnabled: admin.mfaEnabled,
    mfaEnrolledAt: admin.mfaEnrolledAt?.toISOString() ?? null,
    recoveryCodesRemaining: admin.mfaRecoveryCodeHashes.length,
    hasPendingEnrollment: Boolean(admin.mfaPendingEncrypted),
  });
}
