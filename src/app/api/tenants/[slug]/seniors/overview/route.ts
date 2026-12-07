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
  const topics = await prisma.seniorsTopic.findMany({
    where: { tenantId: auth.tenantId },
    select: { contentStatus: true },
  });

  return NextResponse.json({
    tenantId: auth.tenantId,
    topicCount: topics.length,
    contentStatus: topics.reduce(
      (acc, t) => {
        acc[t.contentStatus] = (acc[t.contentStatus] ?? 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    ),
  });
}
