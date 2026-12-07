import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import { getPrismaClient } from "@/infrastructure/database/prisma";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const prisma = getPrismaClient();
  const grouped = await prisma.seniorsTopic.groupBy({
    by: ["contentStatus"], where: { tenantId: auth.tenantId }, _count: { _all: true },
  });

  return NextResponse.json({
    tenantId: auth.tenantId,
    topicCount: grouped.reduce((total, row) => total + row._count._all, 0),
    contentStatus: Object.fromEntries(grouped.map((row) => [row.contentStatus, row._count._all])),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
