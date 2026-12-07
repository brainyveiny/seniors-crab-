import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";

export async function GET(request: NextRequest) {
  const tenant = request.nextUrl.searchParams.get("tenant")?.trim();
  if (!tenant) {
    return NextResponse.json({ error: "tenant query is required" }, { status: 400 });
  }

  const headers = { "Cache-Control": "private, no-store" };
  try {
    const auth = await requireStudentApi(request, tenant);
    if (isApiError(auth)) {
      if (auth.status >= 500) return NextResponse.json({ session: null }, { headers, status: 503 });
      return NextResponse.json({ session: null }, { headers });
    }
    const { session } = auth;
    return NextResponse.json({ session: {
      studentId: session.userId, fullName: session.fullName, email: session.email, tenant: session.tenant,
    } }, { headers });
  } catch {
    return NextResponse.json({ session: null }, { headers, status: 503 });
  }
}
