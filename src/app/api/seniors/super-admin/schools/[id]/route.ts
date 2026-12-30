import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSeniorsSchoolDetail } from "@/application/seniors/seniors-product-admin";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { requireSuperAdminStepUp } from "@/infrastructure/auth/super-admin-mfa-db";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import {
  setSchoolStatus,
  updateSchoolBranding,
  updateSchoolProfile,
  type SchoolBrandingInput,
  type SchoolProfileInput,
} from "@/infrastructure/seniors/seniors-platform-mutations";

type RouteContext = { params: Promise<{ id: string }> };

function errorResponse(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  const status = message === "School not found" ? 404 : 400;
  return NextResponse.json({ error: message }, { status });
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  const school = await getSeniorsSchoolDetail(id);
  if (!school) return NextResponse.json({ error: "School not found" }, { status: 404 });
  return NextResponse.json({ school });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;

  try {
    const body = (await request.json()) as {
      profile?: SchoolProfileInput;
      branding?: SchoolBrandingInput;
      status?: string;
      suspendedReason?: string;
      mfaCode?: string;
    };

    if (body.status === "suspended") {
      const mfaCode =
        typeof body.mfaCode === "string"
          ? body.mfaCode
          : request.headers.get("x-mfa-code") ?? undefined;
      const stepUpError = await requireSuperAdminStepUp(auth, mfaCode, {
        action: "school.suspend",
        tenantId: id,
        allowRecovery: false,
      });
      if (stepUpError) return stepUpError;
    }

    if (body.profile) {
      const school = await updateSchoolProfile(id, body.profile);
      await logPlatformAction(auth, "school.update", {
        tenantId: id,
        tenantSlug: school.slug,
        summary: `Updated profile of ${school.platformName}`,
      });
    }

    if (body.branding) {
      const school = await updateSchoolBranding(id, body.branding);
      await logPlatformAction(auth, "school.branding", {
        tenantId: id,
        tenantSlug: school.slug,
        summary: `Updated branding of ${body.branding.schoolName?.trim() || school.platformName}`,
        metadata: { ...body.branding },
      });
    }

    if (body.status === "active" || body.status === "suspended") {
      const school = await setSchoolStatus(id, body.status, body.suspendedReason ?? "");
      await logPlatformAction(auth, body.status === "suspended" ? "school.suspend" : "school.activate", {
        tenantId: id,
        tenantSlug: school.slug,
        summary:
          body.status === "suspended"
            ? `Suspended ${school.platformName}${body.suspendedReason ? `: ${body.suspendedReason}` : ""}`
            : `Re-activated ${school.platformName}`,
      });
    }

    const school = await getSeniorsSchoolDetail(id);
    return NextResponse.json({ ok: true, school });
  } catch (error) {
    return errorResponse(error, "Failed to update school");
  }
}

export async function DELETE(_request: NextRequest, _context: RouteContext) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  // There is no verified school offboarding/export/backup approval workflow yet.
  // A typed slug is not approval to irreversibly destroy real academic records.
  return NextResponse.json({
    error: "Permanent deletion is unavailable until school offboarding and recoverable backup approval are implemented. Suspend access instead.",
  }, { status: 409 });
}
