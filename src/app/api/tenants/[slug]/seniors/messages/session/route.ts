import { NextResponse, type NextRequest } from "next/server";
import { matrixSession } from "@/infrastructure/seniors/seniors-matrix-transport";
export const dynamic="force-dynamic";
export async function POST(req:NextRequest,ctx:{params:Promise<{slug:string}>}){
  const slug = (await ctx.params).slug;
  const role = req.nextUrl.searchParams.get("role") || "";
  // Release flags stay the primary boundary so disabled-flag tests make zero DB/auth calls.
  if (
    process.env.SENIORS_MESSAGES_POLICY_ENABLED === "1" &&
    process.env.SENIORS_MATRIX_GATEWAY_ENABLED === "1" &&
    process.env.SENIORS_MESSAGES_RELEASE_APPROVED === "1" &&
    role === "student"
  ) {
    const { isApiError, requireStudentApi } = await import("@/infrastructure/seniors/seniors-api-auth");
    const auth = await requireStudentApi(req, slug);
    if (isApiError(auth)) return auth;
    const { requireGuardianConsent } = await import("@/infrastructure/seniors/guardian-consent");
    if (!(await requireGuardianConsent(auth.tenantId, auth.session.userId, "messaging"))) {
      return NextResponse.json(
        { error: "Guardian consent required for student messaging", consentRequired: "messaging" },
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  }
  return matrixSession(req, slug, role);
}
