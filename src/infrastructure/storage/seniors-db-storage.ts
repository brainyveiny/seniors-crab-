import { getPrismaClient } from "@/infrastructure/database/prisma";

const PRIVATE_STUDENT_PREFIX = "private-student:";

function extensionFor(fileName: string, mimeType: string): string {
  const fromName = fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (fromName && fromName.length <= 5) return fromName;
  const fromMime: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  return fromMime[mimeType] || "bin";
}

export function encodePrivateStudentFileName(ownerStudentId: string, fileName: string): string {
  const safeOwner = ownerStudentId.replace(/[^a-zA-Z0-9_-]/g, "");
  const cleanName = fileName.replace(/[\r\n"]/g, "").slice(0, 150) || "file";
  return `${PRIVATE_STUDENT_PREFIX}${safeOwner}:${cleanName}`;
}

export function parsePrivateStudentFileName(
  storedName: string,
): { ownerId: string; displayName: string } | null {
  if (!storedName.startsWith(PRIVATE_STUDENT_PREFIX)) return null;
  const rest = storedName.slice(PRIVATE_STUDENT_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep <= 0) return { ownerId: "", displayName: "attachment" };
  return {
    ownerId: rest.slice(0, sep),
    displayName: rest.slice(sep + 1) || "attachment",
  };
}

export async function uploadSeniorsMediaToDb(input: {
  tenantId: string;
  tenantSlug?: string;
  fileName: string;
  mimeType: string;
  body: Buffer;
  privateOwnerId?: string;
}): Promise<{ id: string; url: string }> {
  const prisma = getPrismaClient();
  const storedFileName = input.privateOwnerId
    ? encodePrivateStudentFileName(input.privateOwnerId, input.fileName)
    : input.fileName.slice(0, 200);

  const row = await prisma.seniorsMediaFile.create({
    data: {
      tenantId: input.tenantId,
      fileName: storedFileName,
      mimeType: input.mimeType || "application/octet-stream",
      bytes: new Uint8Array(input.body),
      sizeBytes: input.body.length,
    },
    select: { id: true },
  });

  const ext = extensionFor(input.fileName, input.mimeType);
  if (input.privateOwnerId && input.tenantSlug) {
    return {
      id: row.id,
      url: `/api/tenants/${encodeURIComponent(input.tenantSlug)}/seniors/media/${row.id}.${ext}`,
    };
  }
  return {
    id: row.id,
    // Extension in path so PDF viewers / isPdfUrl detect the type.
    url: `/api/public/seniors-media/${row.id}.${ext}`,
  };
}

export async function getSeniorsMediaFromDb(idOrWithExt: string): Promise<{
  id: string;
  tenantId: string;
  mimeType: string;
  fileName: string;
  bytes: Buffer;
  privateOwnerId: string | null;
} | null> {
  const raw = idOrWithExt?.trim() ?? "";
  if (!raw) return null;
  const id = raw.replace(/\.[a-z0-9]{1,5}$/i, "");
  if (!id) return null;

  const prisma = getPrismaClient();
  const row = await prisma.seniorsMediaFile.findUnique({
    where: { id },
    select: { id: true, tenantId: true, mimeType: true, fileName: true, bytes: true },
  });
  if (!row) return null;
  const parsedPrivate = parsePrivateStudentFileName(row.fileName);
  return {
    id: row.id,
    tenantId: row.tenantId,
    mimeType: row.mimeType,
    fileName: parsedPrivate ? parsedPrivate.displayName : row.fileName,
    bytes: Buffer.from(row.bytes),
    privateOwnerId: parsedPrivate ? parsedPrivate.ownerId : null,
  };
}
