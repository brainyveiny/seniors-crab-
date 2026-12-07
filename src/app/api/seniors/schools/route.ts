import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";
import {
  CreateSchoolError,
  createSeniorsSchool,
} from "@/infrastructure/seniors/create-seniors-school";

export async function POST(request: Request) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;

  try {
    const body = (await request.json()) as {
      schoolName?: string;
      schoolCode?: string;
      adminName?: string;
      adminEmail?: string;
      adminPassword?: string;
      primaryColor?: string;
      city?: string;
      contactPhone?: string;
    };

    const adminPassword = body.adminPassword?.trim() ?? "";
    if (adminPassword.length < 8) {
      return NextResponse.json(
        { error: "Admin password must be at least 8 characters." },
        { status: 400 },
      );
    }

    const created = await createSeniorsSchool({
      schoolName: body.schoolName ?? "",
      schoolCode: body.schoolCode,
      adminName: body.adminName ?? "School Admin",
      adminEmail: body.adminEmail ?? "",
      adminPassword,
      primaryColor: body.primaryColor,
      city: body.city,
      contactPhone: body.contactPhone,
    });

    await logPlatformAction(auth, "school.create", {
      tenantId: created.tenantId,
      tenantSlug: created.slug,
      summary: `Created school ${created.schoolName} (${created.slug})`,
    });

    return NextResponse.json({
      ok: true,
      school: {
        id: created.tenantId,
        slug: created.slug,
        name: created.schoolName,
        adminEmail: created.admin.email,
      },
    });
  } catch (error) {
    if (error instanceof CreateSchoolError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("[seniors/schools POST]", error);
    return NextResponse.json({ error: "Failed to create school" }, { status: 500 });
  }
}
