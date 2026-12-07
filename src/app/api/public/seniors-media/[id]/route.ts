import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAllowedAcademyImageMime } from "@/shared/lib/academy-image-limits";
import { getSeniorsMediaFromDb } from "@/infrastructure/storage/seniors-db-storage";

type RouteContext = { params: Promise<{ id: string }> };

/** Public file serve for Seniors DB-backed curriculum/school uploads ONLY.
 * Private student uploads are strictly blocked (404) and served only via
 * authenticated `/api/tenants/[slug]/seniors/media/[id]`.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const asset = await getSeniorsMediaFromDb(id);
  if (!asset || asset.privateOwnerId !== null) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (asset.mimeType !== "application/pdf" && !isAllowedAcademyImageMime(asset.mimeType)) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 415, headers: { "Cache-Control": "no-store" } });
  }
  const safeMime = asset.mimeType;

  const headers = new Headers({
    "Content-Type": safeMime,
    "Content-Length": String(asset.bytes.length),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  if (asset.fileName) {
    headers.set(
      "Content-Disposition",
      `inline; filename="${asset.fileName.replace(/[\r\n"]/g, "")}"`,
    );
  }

  return new NextResponse(new Uint8Array(asset.bytes), { status: 200, headers });
}
