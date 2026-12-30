import { createHash } from "node:crypto";
import { revalidateTag } from "next/cache";
import type { SuperAdminSession } from "@/domain/entities/super-admin";
import { seniorsTenantShellCacheTag } from "@/application/tenant/tenant-server";
import { hashPassword } from "@/infrastructure/auth/password";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { createSchoolUser } from "@/infrastructure/seniors/seniors-mutations";
import { normalizeHex } from "@/shared/lib/seniors-brand";

const PROFILE_FIELDS = [
  "contactName",
  "contactEmail",
  "contactPhone",
  "city",
  "state",
  "address",
  "internalNotes",
] as const;

export type SchoolProfileInput = Partial<Record<(typeof PROFILE_FIELDS)[number], string>>;

export type SchoolBrandingInput = {
  schoolName?: string;
  logoUrl?: string;
  primaryColor?: string;
  tagline?: string;
};

async function findSchool(tenantId: string) {
  const tenant = await getPrismaClient().tenant.findFirst({
    where: { id: tenantId, activeTemplateId: "seniors-platform" },
    select: { id: true, slug: true, platformName: true, status: true },
  });
  if (!tenant) throw new Error("School not found");
  return tenant;
}

export function revalidateSchoolShell(slug: string, tenantId: string) {
  revalidateTag(seniorsTenantShellCacheTag(slug), { expire: 0 });
  revalidateSeniorsDashboards(tenantId);
}

export async function updateSchoolProfile(tenantId: string, input: SchoolProfileInput) {
  const school = await findSchool(tenantId);
  const data: Record<string, string> = {};
  for (const key of PROFILE_FIELDS) {
    const value = input[key];
    if (typeof value === "string") data[key] = value.trim().slice(0, key === "internalNotes" ? 5000 : 300);
  }
  if (data.contactEmail && !/^\S+@\S+\.\S+$/.test(data.contactEmail)) {
    throw new Error("Contact email looks invalid");
  }
  await getPrismaClient().tenant.update({ where: { id: tenantId }, data });
  return school;
}

export async function updateSchoolBranding(tenantId: string, input: SchoolBrandingInput) {
  const school = await findSchool(tenantId);
  const prisma = getPrismaClient();

  const schoolName = input.schoolName?.trim();
  if (input.schoolName !== undefined && !schoolName) throw new Error("School name is required");

  let primaryColor: string | undefined;
  if (input.primaryColor !== undefined) {
    const hex = normalizeHex(input.primaryColor);
    if (!hex) throw new Error("Primary colour must be a hex value like #2563EB");
    primaryColor = hex;
  }

  const logoUrl = input.logoUrl?.trim();
  if (logoUrl && !/^(https?:\/\/|\/api\/)/.test(logoUrl)) {
    throw new Error("Logo must be an uploaded image or an https:// URL");
  }

  const update = {
    ...(schoolName !== undefined ? { schoolName: schoolName.slice(0, 120) } : {}),
    ...(logoUrl !== undefined ? { logoUrl } : {}),
    ...(primaryColor !== undefined ? { primaryColor } : {}),
    ...(input.tagline !== undefined ? { tagline: input.tagline.trim().slice(0, 160) } : {}),
  };

  await prisma.seniorsSchoolSettings.upsert({
    where: { tenantId },
    create: { tenantId, schoolName: school.platformName, ...update },
    update,
  });
  if (schoolName) {
    await prisma.tenant.update({ where: { id: tenantId }, data: { platformName: schoolName.slice(0, 120) } });
  }

  revalidateSchoolShell(school.slug, tenantId);
  return school;
}

export async function setSchoolStatus(tenantId: string, status: "active" | "suspended", reason = "") {
  const school = await findSchool(tenantId);
  await getPrismaClient().tenant.update({
    where: { id: tenantId },
    data: { status, suspendedReason: status === "suspended" ? reason.trim().slice(0, 300) : "" },
  });
  revalidateSchoolShell(school.slug, tenantId);
  return school;
}

/** Destructive helper for the separately guarded synthetic staging cleanup only. */
export async function deleteSchool(tenantId: string, confirmCode: string) {
  const school = await findSchool(tenantId);
  if (confirmCode.trim().toLowerCase() !== school.slug) {
    throw new Error("Type the school code exactly to confirm deletion");
  }
  const prisma = getPrismaClient();
  // Rows without a Tenant relation are not covered by onDelete: Cascade.
  await prisma.$transaction([
    prisma.seniorsGamificationEvent.deleteMany({ where: { tenantId } }),
    prisma.seniorsAssignmentSubmission.deleteMany({ where: { tenantId } }),
    prisma.seniorsQuizAttempt.deleteMany({ where: { tenantId } }),
    prisma.seniorsStudentProfile.deleteMany({ where: { tenantId } }),
    prisma.tenant.delete({ where: { id: tenantId } }),
  ]);
  revalidateTag(seniorsTenantShellCacheTag(school.slug), { expire: 0 });
  return school;
}

export async function createSchoolAdminAccount(
  tenantId: string,
  input: { fullName: string; email: string; password: string; phone?: string },
) {
  const school = await findSchool(tenantId);
  if (!input.fullName.trim() || !input.email.trim()) throw new Error("Name and email are required");
  if (input.password.trim().length < 6) throw new Error("Password must be at least 6 characters");
  const user = await createSchoolUser(tenantId, { ...input, userType: "school-admin" });
  return { school, user };
}

export async function updateSchoolAdminAccount(
  tenantId: string,
  userId: string,
  input: { fullName?: string; email?: string; phone?: string; password?: string },
) {
  const school = await findSchool(tenantId);
  const prisma = getPrismaClient();
  const admin = await prisma.platformUser.findFirst({
    where: { id: userId, tenantId, userType: "school-admin" },
  });
  if (!admin) throw new Error("School admin not found");

  const email = input.email?.trim().toLowerCase();
  if (email !== undefined) {
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Email looks invalid");
    const clash = await prisma.platformUser.findFirst({
      where: { tenantId, email, NOT: { id: userId } },
      select: { id: true },
    });
    if (clash) throw new Error("Another account in this school already uses that email");
  }
  if (input.password !== undefined && input.password.trim().length < 6) {
    throw new Error("Password must be at least 6 characters");
  }

  const nextPasswordHash =
    input.password !== undefined ? await hashPassword(input.password.trim()) : undefined;
  const shouldBump =
    nextPasswordHash !== undefined ||
    (email !== undefined && email !== admin.email.toLowerCase());

  const user = await prisma.$transaction(async (tx) => {
    const row = await tx.platformUser.update({
      where: { id: userId },
      data: {
        ...(input.fullName?.trim() ? { fullName: input.fullName.trim() } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
        ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      },
    });
    if (shouldBump) {
      const { bumpUserSessionVersion } = await import(
        "@/infrastructure/auth/seniors-session-versions"
      );
      await bumpUserSessionVersion(userId, tx);
    }
    return row;
  });
  return { school, user };
}

export async function deleteSchoolAdminAccount(tenantId: string, userId: string) {
  const school = await findSchool(tenantId);
  const { bumpUserSessionVersion } = await import("@/infrastructure/auth/seniors-session-versions");
  return getPrismaClient().$transaction(async (tx) => {
    const admins = await tx.platformUser.findMany({
      where: { tenantId, userType: "school-admin" },
      select: { id: true, email: true },
    });
    const target = admins.find((admin) => admin.id === userId);
    if (!target) throw new Error("School admin not found");
    if (admins.length <= 1) throw new Error("A school needs at least one admin. Add another admin first.");
    await bumpUserSessionVersion(userId, tx);
    await tx.platformUser.delete({ where: { id: userId } });
    return { school, email: target.email };
  }, { isolationLevel: "Serializable" });
}

export class BroadcastInputError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Exact, explicit recipients only; an audit receipt and all deliveries commit together. */
export async function broadcastAnnouncement(actor: SuperAdminSession, input: Record<string, unknown>) {
  if (typeof input.title !== "string" || typeof input.body !== "string") {
    throw new BroadcastInputError("Title and message are required");
  }
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || title.length > 200 || !body || body.length > 10000) {
    throw new BroadcastInputError("Enter a title (up to 200 characters) and message (up to 10,000 characters)");
  }
  if (!Array.isArray(input.schools) || !input.schools.length || input.schools.length > 1000 ||
      !input.schools.every((id): id is string => typeof id === "string" && id.length > 0 &&
        id.length <= 120 && id === id.trim())) {
    throw new BroadcastInputError("Select explicit schools for this broadcast");
  }
  if (!Array.isArray(input.audienceRoles) || !input.audienceRoles.length ||
      !input.audienceRoles.every((role): role is string =>
        role === "student" || role === "teacher" || role === "parent")) {
    throw new BroadcastInputError("Select a valid audience");
  }
  if (typeof input.requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) {
    throw new BroadcastInputError("A valid broadcast request ID is required");
  }

  const tenantIds = [...new Set<string>(input.schools)].sort();
  const roles = [...new Set<string>(input.audienceRoles)].sort();
  const digest = createHash("sha256").update(JSON.stringify({ tenantIds, roles, title, body })).digest("hex");
  // Scope receipt identifiers to the requesting operator. The primary key is a unique
  // database constraint, so racing retries cannot both commit announcements.
  const receiptId = "broadcast_" + createHash("sha256")
    .update(JSON.stringify([actor.userId, input.requestId.toLowerCase()])).digest("hex");
  const prisma = getPrismaClient();
  async function readReceipt() {
    const receipt = await prisma.platformAuditLog.findUnique({
      where: { id: receiptId },
      select: { actorId: true, action: true, metadata: true },
    });
    if (!receipt) return false;
    const meta = receipt.metadata as { requestDigest?: string } | null;
    if (receipt.actorId !== actor.userId || receipt.action !== "broadcast.send" || meta?.requestDigest !== digest) {
      throw new BroadcastInputError("This request ID was used for a different broadcast", 409);
    }
    return true;
  }

  let replayed = await readReceipt();
  if (!replayed) {
    try {
      await prisma.$transaction(async (tx) => {
        const schools = await tx.tenant.findMany({
          where: {
            id: { in: tenantIds },
            status: "active",
            activeTemplateId: "seniors-platform",
            seniorsSchoolSettings: { isNot: null },
          },
          select: { id: true },
        });
        if (schools.length !== tenantIds.length) {
          throw new BroadcastInputError("One or more selected schools are unavailable. Refresh the list and try again");
        }
        await tx.platformAuditLog.create({
          data: {
            id: receiptId, actorId: actor.userId, actorEmail: actor.email,
            action: "broadcast.send", summary: title,
            metadata: { title, body, schoolCount: tenantIds.length, audienceRoles: roles, tenantIds, requestDigest: digest },
          },
        });
        const created = await tx.seniorsAnnouncement.createMany({
          data: schools.map((school) => ({
            tenantId: school.id, title, body, icon: "megaphone",
            source: "school", createdByName: "Seniors Team",
            audienceType: roles.length === 3 ? "all" : "roles",
            audienceRoles: roles,
          })),
        });
        if (created.count !== tenantIds.length) throw new Error("Incomplete broadcast");
      });
    } catch (error) {
      if ((error as { code?: string })?.code !== "P2002" || !(await readReceipt())) throw error;
      replayed = true;
    }
  }

  for (const tenantId of tenantIds) revalidateSeniorsDashboards(tenantId);
  return { schoolCount: tenantIds.length, roles, replayed };
}
