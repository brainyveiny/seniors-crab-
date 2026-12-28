import { createHash } from "node:crypto";
import { jwtVerify } from "jose";
import { getAuthSigningKey } from "./auth-constants";
import { verifyAdminToken, type AuthSession } from "./edge-jwt";
import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";

// Hash the signed header and claims, not the signature encoding: alternate
// base64url encodings of the same signature must not bypass revocation.
function tokenDigest(token: string) {
  return createHash("sha256").update(token.split(".").slice(0, 2).join(".")).digest("hex");
}

export async function verifyActiveStudentToken(token: string): Promise<AuthSession | null> {
  const session = await verifyAdminToken(token);
  if (!session || session.role !== "student" || !isDatabaseConfigured()) return null;
  try {
    const revoked = await getPrismaClient().seniorsRevokedStudentSession.findUnique({
      where: { tokenDigest: tokenDigest(token) },
      select: { tokenDigest: true },
    });
    return revoked ? null : session;
  } catch {
    // Missing schema or database outage must not admit private student data.
    return null;
  }
}

export async function revokeStudentToken(token: string): Promise<void> {
  let expiresAt: Date;
  try {
    const { payload } = await jwtVerify(token, getAuthSigningKey());
    if (payload.role !== "student" || typeof payload.exp !== "number") return;
    expiresAt = new Date(payload.exp * 1000);
  } catch {
    // Already invalid or expired: there is nothing left to revoke.
    return;
  }
  const prisma = getPrismaClient();
  const digest = tokenDigest(token);
  await prisma.$transaction([
    prisma.seniorsRevokedStudentSession.upsert({
      where: { tokenDigest: digest },
      create: { tokenDigest: digest, expiresAt },
      update: {},
    }),
    prisma.seniorsRevokedStudentSession.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    }),
  ]);
}
