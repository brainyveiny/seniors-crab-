import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";

export const MAX_SCHEDULED_PDF_BYTES = 2 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
export const PRIVATE_SCHEDULED_HEADERS = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

export function validPdf(data: Uint8Array): boolean {
  return data.length >= 5 && data.length <= MAX_SCHEDULED_PDF_BYTES &&
    Buffer.from(data.subarray(0, 5)).toString("ascii") === "%PDF-";
}

/** Each immutable publication gets its own random content key and unique nonce.
 * Ciphertext is transferable; the key is sent only after server-side admission.
 * This is distribution confidentiality, not encryption against the database owner.
 */
export function sealScheduledPdf(data: Uint8Array) {
  if (!validPdf(data)) throw new Error("Invalid or oversized PDF");
  const id = randomUUID();
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(id, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  return { id, key, iv, ciphertext, sizeBytes: data.length };
}

/** Server-only re-encryption of a known note on explicit teacher-approved reuse. */
export function openScheduledPdf(record: { id: string; key: Uint8Array; iv: Uint8Array; ciphertext: Uint8Array }) {
  const decipher = createDecipheriv("aes-256-gcm", record.key, record.iv);
  decipher.setAAD(Buffer.from(record.id, "utf8"));
  decipher.setAuthTag(record.ciphertext.subarray(-16));
  return Buffer.concat([decipher.update(record.ciphertext.subarray(0, -16)), decipher.final()]);
}

export function scheduledWindow(record: { kind: string; releaseAt: Date; closeAt: Date | null; revokedAt: Date | null }, now = new Date()) {
  const at = now.getTime();
  if (record.revokedAt || (record.closeAt && at >= record.closeAt.getTime())) return "closed";
  if (at >= record.releaseAt.getTime()) return "released";
  const advance = record.kind === "note" ? 7 * DAY_MS : DAY_MS;
  return at >= record.releaseAt.getTime() - advance ? "prefetch" : "scheduled";
}
