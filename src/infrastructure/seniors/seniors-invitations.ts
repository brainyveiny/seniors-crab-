import { createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { Prisma } from "@prisma/client";
import { getUserSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { getAuthSigningKey } from "@/infrastructure/auth/auth-constants";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { SENIORS_ACTIVATE_PATH } from "@/shared/lib/seniors-provisioning";

/**
 * Single-use, expiring activation links for school-provisioned accounts
 * (Deliverable C: "/seniors/activate?token=...").
 *
 * Tokens are signed (HS256, getAuthSigningKey) and bound to a fingerprint of the
 * account's current password hash, last login and session version. When the account is
 * activated (password set / first login) the fingerprint changes and the link
 * stops working - no extra DB table is required.
 */
const PURPOSE = "seniors-activate";
export const SENIORS_INVITE_TTL_DAYS = 7;
export type InvitableRole = "student" | "teacher" | "parent";

function fingerprint(user: { passwordHash: string | null; lastLoginAt: Date | null }) {
  return createHash("sha256")
    .update(`${user.passwordHash ?? ""}|${user.lastLoginAt?.toISOString() ?? ""}`)
    .digest("base64url")
    .slice(0, 22);
}

export async function createSeniorsActivationLink(
  tenantId: string,
  userId: string,
  origin: string,
  tx?: Prisma.TransactionClient,
) {
  const prisma = tx ?? getPrismaClient();
  const user = await prisma.platformUser.findFirst({
    where: { id: userId, tenantId, userType: { in: ["student", "teacher", "parent"] } },
    select: {
      id: true,
      fullName: true,
      email: true,
      userType: true,
      passwordHash: true,
      lastLoginAt: true,
      tenant: { select: { slug: true } },
    },
  });
  if (!user) throw new Error("User not found in this school");
  if (user.lastLoginAt && user.passwordHash) {
    throw new Error("This account is already active. Use credential reset to issue a replacement link.");
  }
  const version = await getUserSessionVersion(user.id, tx);

  const expiresAt = new Date(Date.now() + SENIORS_INVITE_TTL_DAYS * 24 * 3600 * 1000);
  const token = await new SignJWT({
    purpose: PURPOSE,
    uid: user.id,
    tid: tenantId,
    fp: fingerprint(user),
    ver: version,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(getAuthSigningKey());

  const base = new URL(origin).origin;
  return {
    userId: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.userType as InvitableRole,
    url: `${base}${SENIORS_ACTIVATE_PATH}?token=${encodeURIComponent(token)}`,
    expiresAt: expiresAt.toISOString(),
  };
}

export type ResolvedActivation = {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: InvitableRole;
  };
  tenant: { id: string; slug: string; schoolName: string };
  prevPasswordHash: string | null;
  prevLastLoginAt: Date | null;
  sessionVersion: number;
};

function safeFpEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Validate a token; returns null when invalid, expired or already used. */
export async function resolveSeniorsActivationToken(
  token: string,
): Promise<ResolvedActivation | null> {
  if (!token) return null;
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(token, getAuthSigningKey()));
  } catch {
    return null;
  }
  if (
    payload.purpose !== PURPOSE ||
    typeof payload.uid !== "string" ||
    typeof payload.tid !== "string" ||
    typeof payload.fp !== "string" ||
    typeof payload.ver !== "number" || !Number.isSafeInteger(payload.ver)
  ) {
    return null;
  }

  const prisma = getPrismaClient();
  const user = await prisma.platformUser.findFirst({
    where: {
      id: payload.uid,
      tenantId: payload.tid,
      userType: { in: ["student", "teacher", "parent"] },
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      userType: true,
      passwordHash: true,
      lastLoginAt: true,
      tenant: { select: { id: true, slug: true, status: true, platformName: true } },
    },
  });
  if (!user || user.tenant.status === "suspended") return null;
  if (await getUserSessionVersion(user.id) !== payload.ver) return null;
  if (!safeFpEqual(fingerprint(user), payload.fp)) return null; // already used / superseded

  const settings = await prisma.seniorsSchoolSettings.findUnique({
    where: { tenantId: user.tenant.id },
    select: { schoolName: true },
  });

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.userType as InvitableRole,
    },
    tenant: {
      id: user.tenant.id,
      slug: user.tenant.slug,
      schoolName: settings?.schoolName || user.tenant.platformName || user.tenant.slug,
    },
    prevPasswordHash: user.passwordHash,
    prevLastLoginAt: user.lastLoginAt,
    sessionVersion: payload.ver,
  };
}
