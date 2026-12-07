import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  isApiError,
  requireSeniorsPortalApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { isR2Configured } from "@/infrastructure/storage/r2-config";
import {
  getObjectFromR2,
  parsePrivateStudentR2Token,
} from "@/infrastructure/storage/r2-storage";
import { getSeniorsMediaFromDb } from "@/infrastructure/storage/seniors-db-storage";

type RouteContext = { params: Promise<{ slug: string; id: string }> };

async function canAccessPrivateOwnerMedia(input: {
  tenantId: string;
  ownerId: string;
  viewerId: string;
  viewerRole: string;
}): Promise<boolean> {
  if (input.viewerRole === "school-admin") return true;
  if (input.viewerRole === "teacher") {
    const profile = await getPrismaClient().seniorsStudentProfile.findFirst({
      where: {
        tenantId: input.tenantId,
        studentId: input.ownerId,
        class: {
          tenantId: input.tenantId,
          teacherAssignments: {
            some: { tenantId: input.tenantId, teacherId: input.viewerId },
          },
        },
      },
      select: { id: true },
    });
    return Boolean(profile);
  }
  if (input.viewerRole === "student") {
    return input.viewerId === input.ownerId;
  }
  if (input.viewerRole === "parent") {
    const prisma = getPrismaClient();
    const link = await prisma.seniorsParentChild.findFirst({
      where: {
        tenantId: input.tenantId,
        parentId: input.viewerId,
        studentId: input.ownerId,
      },
      select: { id: true },
    });
    return Boolean(link);
  }
  return false;
}

function privateMediaHeaders(
  mimeType: string,
  byteLength: number,
  fileName?: string,
): Headers {
  const safeMime =
    mimeType === "application/pdf" ||
    mimeType === "image/jpeg" ||
    mimeType === "image/png" ||
    mimeType === "image/webp" ||
    mimeType === "image/gif"
      ? mimeType
      : "application/octet-stream";

  const headers = new Headers({
    "Content-Type": safeMime,
    "Content-Length": String(byteLength),
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
  });
  if (fileName) {
    const clean = fileName.replace(/[\r\n"]/g, "");
    const disp = safeMime.startsWith("image/") ? "inline" : "attachment";
    headers.set("Content-Disposition", `${disp}; filename="${clean}"`);
  }
  return headers;
}

/**
 * Authenticated tenant-isolated serve endpoint for private student uploads.
 * Enforces: active portal auth in `[slug]`, `asset.tenantId === auth.tenantId`,
 * ownership (student owner, teacher assigned to the class, school admin, or linked parent), and
 * `Cache-Control: private, no-store`.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug, id } = await context.params;
  const auth = await requireSeniorsPortalApi(request, slug);
  if (isApiError(auth)) return auth;

  const r2Token = parsePrivateStudentR2Token(slug, id);
  if (r2Token) {
    if (!isR2Configured()) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
    }
    const allowed = await canAccessPrivateOwnerMedia({
      tenantId: auth.tenantId,
      ownerId: r2Token.ownerId,
      viewerId: auth.session.userId,
      viewerRole: auth.session.role,
    });
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const asset = await getObjectFromR2(r2Token.key);
    if (!asset) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(asset.body), {
      status: 200,
      headers: privateMediaHeaders(asset.contentType, asset.body.length, r2Token.fileName),
    });
  }

  const asset = await getSeniorsMediaFromDb(id);
  if (!asset || asset.tenantId !== auth.tenantId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (asset.privateOwnerId !== null) {
    const allowed = await canAccessPrivateOwnerMedia({
      tenantId: auth.tenantId,
      ownerId: asset.privateOwnerId,
      viewerId: auth.session.userId,
      viewerRole: auth.session.role,
    });
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  return new NextResponse(new Uint8Array(asset.bytes), {
    status: 200,
    headers: privateMediaHeaders(asset.mimeType, asset.bytes.length, asset.fileName),
  });
}
