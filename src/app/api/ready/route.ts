import { getPrismaClient } from "@/infrastructure/database/prisma";

// /api/health is liveness. This lightweight probe checks DB readiness without
// returning credentials, error details, schema names or school information.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      getPrismaClient().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1`;
      }, { maxWait: 1000, timeout: 2000 }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Readiness timeout")), 3000);
      }),
    ]);
    return Response.json({ status: "ready" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
