import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { listSuperAdmins } from "@/application/seniors/seniors-product-admin";
import { requireSuperAdminApi } from "@/infrastructure/auth/super-admin-guard";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { bumpSuperAdminSessionVersion } from "@/infrastructure/auth/seniors-session-versions";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";
import { logPlatformAction } from "@/infrastructure/seniors/platform-audit";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireSuperAdminApi();
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;

  const body = await readSeniorsJsonObject(request);
  if (!body || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "isActive is required" }, { status: 400 });
  }
  if (id === auth.userId && !body.isActive) {
    return NextResponse.json({ error: "You cannot deactivate your own account" }, { status: 400 });
  }

  const isActive = body.isActive;
  const prisma = getPrismaClient();
  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.platformSuperAdmin.findUnique({ where: { id }, select: { email: true, isActive: true } });
    if (!target) return { kind: "missing" as const };
    if (isActive === target.isActive) return { kind: "ok" as const, email: target.email };
    if (!isActive && (await tx.platformSuperAdmin.count({ where: { isActive: true } })) <= 1) {
      return { kind: "last" as const };
    }
    await tx.platformSuperAdmin.update({ where: { id }, data: { isActive } });
    await bumpSuperAdminSessionVersion(id, tx);
    return { kind: "ok" as const, email: target.email };
  }, { isolationLevel: "Serializable" });
  if (result.kind === "missing") return NextResponse.json({ error: "Super admin not found" }, { status: 404 });
  if (result.kind === "last") return NextResponse.json({ error: "At least one active super admin is required" }, { status: 400 });
  await logPlatformAction(auth, "super-admin.update", {
    summary: `${body.isActive ? "Activated" : "Deactivated"} super admin ${result.email}`,
  });
  return NextResponse.json({ ok: true, admins: await listSuperAdmins() });
}
