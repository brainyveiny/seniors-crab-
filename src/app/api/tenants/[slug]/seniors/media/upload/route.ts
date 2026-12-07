import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireSchoolAdminApi,
  requireStudentApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { isR2Configured } from "@/infrastructure/storage/r2-config";
import { isFirebaseStorageConfigured } from "@/infrastructure/storage/firebase-storage";
import { storeSeniorsUpload } from "@/infrastructure/storage/seniors-upload";
import { isAllowedAcademyImageMime } from "@/shared/lib/academy-image-limits";

type RouteContext = { params: Promise<{ slug: string }> };

const FILE_MAX_BYTES = 4 * 1024 * 1024;
// Allow multipart headers while staying below the default hosted request limit.
const REQUEST_MAX_BYTES = FILE_MAX_BYTES + 128 * 1024;
class UploadTooLargeError extends Error {}

async function readBoundedUpload(request: Request): Promise<FormData | null> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(type) || !request.body) return null;
  if (Number(request.headers.get("content-length")) > REQUEST_MAX_BYTES) throw new UploadTooLargeError();
  const stream = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const item = await stream.read();
      if (item.done) break;
      total += item.value.byteLength;
      if (total > REQUEST_MAX_BYTES) {
        void stream.cancel().catch(() => {});
        throw new UploadTooLargeError();
      }
      chunks.push(item.value);
    }
  } finally {
    stream.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return await new Response(bytes, { headers: { "Content-Type": type } }).formData();
  } catch {
    return null;
  }
}

function isPdf(file: File) {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

/** Magic-byte verification prevents disguised HTML/SVG polyglots. */
function verifyUploadMagicBytes(buf: Buffer, expectPdf: boolean, declaredMime: string): boolean {
  if (expectPdf) {
    return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (declaredMime === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (declaredMime === "image/jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (declaredMime === "image/gif") {
    const hdr = buf.subarray(0, 6).toString("ascii");
    return hdr === "GIF87a" || hdr === "GIF89a";
  }
  if (declaredMime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export async function GET(request: NextRequest, context: RouteContext) {
  // H-6: Require teacher or admin auth — do not expose storage config to unauthenticated callers
  const { slug } = await context.params;
  const teacherAuth = await requireTeacherApi(request, slug);
  const adminAuth = isApiError(teacherAuth)
    ? await requireSchoolAdminApi(request, slug)
    : null;
  if (isApiError(teacherAuth) && (!adminAuth || isApiError(adminAuth))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    r2: isR2Configured(),
    firebase: isFirebaseStorageConfigured(),
    db: true,
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const teacherAuth = await requireTeacherApi(request, slug);
  const adminAuth = isApiError(teacherAuth)
    ? await requireSchoolAdminApi(request, slug)
    : null;
  const studentAuth =
    isApiError(teacherAuth) && adminAuth && isApiError(adminAuth)
      ? await requireStudentApi(request, slug)
      : null;
  const activeAuth = !isApiError(teacherAuth)
    ? teacherAuth
    : adminAuth && !isApiError(adminAuth)
      ? adminAuth
      : studentAuth && !isApiError(studentAuth)
        ? studentAuth
        : null;
  if (!activeAuth) {
    if (isApiError(teacherAuth)) return teacherAuth;
    if (adminAuth && isApiError(adminAuth)) return adminAuth;
    if (studentAuth && isApiError(studentAuth)) return studentAuth;
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (activeAuth.session.role === "student") {
    const limited = await enforceDistributedRateLimit(
      [
        {
          key: `student-upload:${activeAuth.tenantId}:${activeAuth.session.userId}`,
          maxRequests: 30,
          windowMs: 60 * 60 * 1000,
        },
      ],
      "Too many file uploads. Please wait before uploading again.",
    );
    if (limited) return limited;
  }

  try {
    const formData = await readBoundedUpload(request);
    const file = formData?.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File required" }, { status: 400 });
    }

    const pdf = isPdf(file);
    if (!pdf && !isAllowedAcademyImageMime(file.type)) {
      return NextResponse.json(
        { error: "Use JPG, PNG, WebP, GIF, or PDF only." },
        { status: 400 },
      );
    }

    if (file.size > FILE_MAX_BYTES) {
      return NextResponse.json({ error: "File must be 4 MB or smaller." }, { status: 413 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "Empty file" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const contentType = pdf ? "application/pdf" : file.type;
    if (!verifyUploadMagicBytes(buffer, pdf, contentType)) {
      return NextResponse.json(
        { error: "File content does not match the allowed image or PDF format." },
        { status: 400 },
      );
    }

    const uploaded = await storeSeniorsUpload({
      tenantSlug: slug,
      tenantId: activeAuth.tenantId,
      fileName: file.name,
      contentType,
      body: buffer,
      privateOwnerId:
        activeAuth.session.role === "student" ? activeAuth.session.userId : undefined,
    });

    return NextResponse.json({ ok: true, ...uploaded, mimeType: contentType });
  } catch (error) {
    if (error instanceof UploadTooLargeError) {
      return NextResponse.json({ error: "File must be 4 MB or smaller." }, { status: 413 });
    }
    const message = error instanceof Error ? error.message : "Upload failed";
    console.error("[seniors-media-upload]", message);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
