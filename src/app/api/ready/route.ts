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
      // Cold remote pools can take over one second to acquire a connection.
      // Give acquisition more of the existing three-second budget without
      // giving the trivial SELECT more time or weakening the outer deadline.
      getPrismaClient().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1`;
      }, { maxWait: 2200, timeout: 1000 }),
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
