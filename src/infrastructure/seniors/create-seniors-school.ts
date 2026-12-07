import type { Prisma } from "@prisma/client";
import { hashPassword } from "@/infrastructure/auth/password";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { resolveSchoolBrandHex } from "@/shared/lib/seniors-brand";
import { isValidSchoolSlug } from "@/shared/lib/seniors-platform-urls";

export class CreateSchoolError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "CreateSchoolError";
    this.statusCode = statusCode;
  }
}

export function slugifySchoolCode(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export async function createSeniorsSchool(input: {
  schoolName: string;
  schoolCode?: string;
  adminName: string;
  adminEmail: string;
  adminPassword?: string;
  adminPasswordHash?: string;
  phone?: string;
  primaryColor?: string;
  city?: string;
  contactPhone?: string;
}, client?: Prisma.TransactionClient) {
  const schoolName = input.schoolName.trim();
  const adminEmail = input.adminEmail.trim().toLowerCase();
  const adminPassword = input.adminPassword?.trim() ?? "";
  const prehashed = input.adminPasswordHash?.trim() ?? "";
  const adminName = input.adminName.trim() || "School Admin";
  const providedCode = input.schoolCode?.trim().toLowerCase() ?? "";
  const schoolCode = providedCode || slugifySchoolCode(schoolName);

  if (!schoolName || !adminEmail || (!adminPassword && !prehashed) || !schoolCode) {
    throw new CreateSchoolError(
      "schoolName, schoolCode, adminEmail and password are required",
      400,
    );
  }
  if (!isValidSchoolSlug(schoolCode)) {
    throw new CreateSchoolError(
      "School code must be 2–40 lowercase letters, numbers, or hyphens and cannot be a reserved name.",
      400,
    );
  }

  const passwordHash = prehashed || (await hashPassword(adminPassword));

  const prisma = client ?? getPrismaClient();
  const existing = await prisma.tenant.findUnique({ where: { slug: schoolCode } });
  if (existing) {
    throw new CreateSchoolError("School code already taken. Try a different code.", 409);
  }

  try {
    const create = async (tx: Prisma.TransactionClient) => {
      const tenant = await tx.tenant.create({
        data: {
          slug: schoolCode,
          platformName: schoolName,
          ownerName: adminName,
          activeTemplateId: "seniors-platform",
          initialized: true,
          isPublished: true,
          contactName: adminName,
          contactEmail: adminEmail,
          contactPhone: input.contactPhone?.trim() ?? input.phone?.trim() ?? "",
          city: input.city?.trim() ?? "",
        },
      });

      await tx.seniorsSchoolSettings.create({
        data: {
          tenantId: tenant.id,
          schoolName,
          primaryColor: resolveSchoolBrandHex(input.primaryColor),
        },
      });

      const year = new Date().getFullYear();
      await tx.seniorsAcademicYear.create({
        data: {
          tenantId: tenant.id,
          label: `${year}-${String(year + 1).slice(-2)}`,
          isActive: true,
        },
      });

      await tx.seniorsClass.create({
        data: {
          tenantId: tenant.id,
          name: "Class 10",
          section: "A",
        },
      });

      const adminId = `sca_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
      const admin = await tx.platformUser.create({
        data: {
          id: adminId,
          tenantId: tenant.id,
          fullName: adminName,
          email: adminEmail,
          passwordHash,
          phone: input.phone?.trim() ?? "",
          userType: "school-admin",
          source: "self-signup",
          emailVerified: true,
          joinedAt: new Date(),
        },
      });

      return {
        tenantId: tenant.id,
        slug: tenant.slug,
        schoolName,
        admin,
      };
    };
    return client ? await create(client) : await getPrismaClient().$transaction(create);
  } catch (error) {
    if (error instanceof CreateSchoolError) throw error;
    const code = (error as { code?: string })?.code;
    if (code === "P2002") {
      throw new CreateSchoolError("School code already taken. Try a different code.", 409);
    }
    throw error;
  }
}
