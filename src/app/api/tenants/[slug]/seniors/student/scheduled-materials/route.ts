import { NextRequest, NextResponse } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { PRIVATE_SCHEDULED_HEADERS, scheduledWindow } from "@/infrastructure/seniors/scheduled-material-crypto";

type Context = { params: Promise<{ slug: string }> };
const metadata = { id: true, kind: true, title: true, releaseAt: true, closeAt: true, revokedAt: true, sizeBytes: true } as const;
function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: PRIVATE_SCHEDULED_HEADERS }); }
export async function GET(request: NextRequest, context: Context) {
  if (process.env.SENIORS_ENABLE_SCHEDULED_MATERIALS !== "true") return json({ error: "Not available" }, 404);
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;
  const { requireGuardianConsent } = await import("@/infrastructure/seniors/guardian-consent");
  if (!(await requireGuardianConsent(auth.tenantId, auth.session.userId, "scheduled_materials"))) {
    return json({ error: "Guardian consent required for scheduled materials", consentRequired: "scheduled_materials" }, 403);
  }
  const id = request.nextUrl.searchParams.get("id")?.trim();
  const topicId = request.nextUrl.searchParams.get("topicId")?.trim();
  const action = request.nextUrl.searchParams.get("action") ?? "list";
  if (!topicId || !["list", "pack", "unlock"].includes(action) || (action !== "list" && !id)) return json({ error: "Invalid material request" }, 400);
  try {
    const prisma = getPrismaClient();
    const profile = await prisma.seniorsStudentProfile.findFirst({
      where: { tenantId: auth.tenantId, studentId: auth.session.userId, class: { tenantId: auth.tenantId } }, select: { classId: true },
    });
    if (!profile?.classId) return json({ error: "Material not found" }, 404);
    const where = {
      topicId, revokedAt: null,
      topic: { tenantId: auth.tenantId, academicYear: { tenantId: auth.tenantId, isActive: true, isArchived: false },
        chapter: { tenantId: auth.tenantId, subject: { tenantId: auth.tenantId, classId: profile.classId, class: { tenantId: auth.tenantId, students: { some: { tenantId: auth.tenantId, studentId: auth.session.userId } } } } } },
    };
    const now = new Date();
    if (action === "list") {
      const rows = await prisma.seniorsScheduledMaterial.findMany({
        where: { ...where, OR: [{ closeAt: null }, { closeAt: { gt: now } }] },
        orderBy: { releaseAt: "asc" }, take: 30, select: metadata,
      });
      return json({ serverTime: now.toISOString(), materials: rows.map((row) => ({ ...row, state: scheduledWindow(row, now) })) });
    }
    const limited = await enforceDistributedRateLimit([{ key: `scheduled-material-student:${action}:${auth.tenantId}:${auth.session.userId}`, maxRequests: action === "pack" ? 10 : 60, windowMs: 60000 }], "Too many material requests");
    if (limited) return limited;
    // No secret-bearing projection until admission against fresh server time.
    const record = await prisma.seniorsScheduledMaterial.findFirst({ where: { ...where, id }, select: metadata });
    if (!record) return json({ error: "Material not found" }, 404);
    const state = scheduledWindow(record, new Date());
    if (state === "closed") return json({ error: "Material no longer available" }, 410);
    if (state === "scheduled" || (action === "unlock" && state !== "released")) return json({ error: "Not released yet" }, 403);
    // Repeat authorization + release/revocation conditions on the actual secret/ciphertext query.
    const current = new Date();
    const admitted = { ...where, id, OR: [{ closeAt: null }, { closeAt: { gt: current } }],
      ...(action === "unlock" ? { releaseAt: { lte: current } } : { releaseAt: { lte: new Date(current.getTime() + (record.kind === "note" ? 7 : 1) * 86400000) } }) };
    if (action === "pack") {
      const pack = await prisma.seniorsScheduledMaterial.findFirst({ where: admitted, select: { id: true, iv: true, ciphertext: true } });
      return pack ? json({ id: pack.id, iv: Buffer.from(pack.iv).toString("base64"), ciphertext: Buffer.from(pack.ciphertext).toString("base64") }) : json({ error: "Material not available" }, 404);
    }
    const unlocked = await prisma.seniorsScheduledMaterial.findFirst({ where: admitted, select: { id: true, key: true, fileName: true } });
    return unlocked ? json({ id: unlocked.id, key: Buffer.from(unlocked.key).toString("base64"), fileName: unlocked.fileName }) : json({ error: "Material not available" }, 404);
  } catch { return json({ error: "Unable to load scheduled material" }, 503); }
}
