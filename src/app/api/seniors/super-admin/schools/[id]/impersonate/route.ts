import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { requireSuperAdminStepUp } from "@/infrastructure/auth/super-admin-mfa-db";
import { setAdminSessionCookie } from "@/infrastructure/auth/session";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { isUserSuspended } from "@/infrastructure/seniors/seniors-user-status";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import { setSeniorsSchoolCookie } from "@/infrastructure/auth/seniors-auth-session";
import { seniorsTenantPortalPath } from "@/shared/lib/seniors-platform-urls";

type RouteContext = { params: Promise<{ id: string }> };

/** Opens the school-admin panel as one of the school's admins (session carries impersonatedBy). */
export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  const limited = await enforceDistributedRateLimit([{
    key: "admin-impersonation:" + auth.userId, maxRequests: 10, windowMs: 10 * 60 * 1000,
  }]);
  if (limited) return limited;
  const body = await readSeniorsJsonObject(request);
  if (!body || (body.adminId !== undefined && (typeof body.adminId !== "string" || !body.adminId.trim()))) {
    return NextResponse.json({ error: "Invalid school admin selection" }, { status: 400 });
  }

  const prisma = getPrismaClient();
  const tenant = await prisma.tenant.findFirst({
    where: { id, activeTemplateId: "seniors-platform" },
    select: { id: true, slug: true, platformName: true, status: true },
  });
  if (!tenant) return NextResponse.json({ error: "School not found" }, { status: 404 });
  if (tenant.status === "suspended") {
    return NextResponse.json(
      { error: "This school is suspended. Re-activate it before opening its panel." },
      { status: 409 },
    );
  }

  const mfaCode =
    typeof body.mfaCode === "string"
      ? body.mfaCode
      : request.headers.get("x-mfa-code") ?? undefined;
  const stepUpError = await requireSuperAdminStepUp(auth, mfaCode, {
    action: "school.impersonate",
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    allowRecovery: false,
  });
  if (stepUpError) return stepUpError;

  const admin = await prisma.platformUser.findFirst({
    where: {
      tenantId: tenant.id,
      userType: "school-admin",
      ...(body.adminId ? { id: body.adminId } : {}),
    },
    orderBy: { joinedAt: "asc" },
  });
  if (!admin) {
    return NextResponse.json({ error: "This school has no admin account yet" }, { status: 404 });
  }

  if (await isUserSuspended(tenant.id, admin.id)) {
    return NextResponse.json({ error: "This account is suspended" }, { status: 403 });
  }

  const response = NextResponse.json({
    ok: true,
    redirectTo: seniorsTenantPortalPath(tenant.slug, "school-admin"),
  });
  await setAdminSessionCookie(response, {
    userId: admin.id,
    tenant: tenant.slug,
    role: "school-admin",
    email: admin.email,
    fullName: admin.fullName,
    impersonatedBy: auth.userId,
    impersonatedTv: auth.tv,
  });
  setSeniorsSchoolCookie(response, tenant.slug);

  await logPlatformAction(auth, "school.impersonate", {
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    summary: `Opened ${tenant.platformName} admin panel as ${admin.email}`,
  });
  return response;
}
