import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import { previewRosterImport, runRosterImport } from "@/application/seniors/roster-import";
import { revalidateSeniorsDashboards } from "@/infrastructure/seniors/seniors-dashboard-cache";

type RouteContext = { params: Promise<{ slug: string }> };

const MAX_CSV_BYTES = 1_000_000;

/**
 * POST { mode: "preview" | "import", csv, sync? } (school admin only).
 * `sync: true` is the SIS sync mode: people who already have an account are
 * skipped (and existing parents get the new children linked), so the same SIS
 * export can be re-imported safely.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  let body: { mode?: string; csv?: string; sync?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const csv = typeof body.csv === "string" ? body.csv : "";
  if (!csv.trim()) return NextResponse.json({ error: "Paste or upload a CSV file." }, { status: 400 });
  if (csv.length > MAX_CSV_BYTES) {
    return NextResponse.json({ error: "The CSV is too large (max 1 MB)." }, { status: 413 });
  }

  try {
    if (body.mode === "import") {
      const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin;
      const result = await runRosterImport(auth.tenantId, csv, origin, body.sync === true);
      if (result.created > 0) revalidateSeniorsDashboards(auth.tenantId);
      return NextResponse.json({ ok: true, ...result });
    }
    const preview = await previewRosterImport(auth.tenantId, csv, body.sync === true);
    return NextResponse.json({ ok: true, ...preview });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Roster import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
