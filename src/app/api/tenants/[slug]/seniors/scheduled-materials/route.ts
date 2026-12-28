import { NextRequest, NextResponse } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getFreshTeacherAssignmentScope, isApiError, requireTeacherApi } from "@/infrastructure/seniors/seniors-api-auth";
import { teacherTopicWhere } from "@/infrastructure/seniors/teacher-subject-scope";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import { MAX_SCHEDULED_PDF_BYTES, PRIVATE_SCHEDULED_HEADERS, openScheduledPdf, sealScheduledPdf, validPdf } from "@/infrastructure/seniors/scheduled-material-crypto";

type Context = { params: Promise<{ slug: string }> };
const metadataSelect = { id: true, topicId: true, kind: true, title: true, releaseAt: true, closeAt: true, revokedAt: true, sizeBytes: true } as const;
function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: PRIVATE_SCHEDULED_HEADERS }); }
function enabled() { return process.env.SENIORS_ENABLE_SCHEDULED_MATERIALS === "true"; }

class TooLarge extends Error {}
async function readForm(request: Request): Promise<FormData | null> {
  const max = MAX_SCHEDULED_PDF_BYTES + 64 * 1024;
  const type = request.headers.get("content-type") ?? "";
  if (!request.body || !/^multipart\/form-data\s*;/i.test(type)) return null;
  if (Number(request.headers.get("content-length")) > max) throw new TooLarge();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > max) {
        void reader.cancel().catch(() => {});
        throw new TooLarge();
      }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  try { return await new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { "Content-Type": type } }).formData(); }
  catch { return null; }
}
function field(form: FormData, key: string) { const value = form.get(key); return typeof value === "string" ? value.trim() : ""; }
function dateField(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  return date;
}

export async function GET(request: NextRequest, context: Context) {
  if (!enabled()) return json({ error: "Not available" }, 404);
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  try {
    const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
    const rows = await getPrismaClient().seniorsScheduledMaterial.findMany({
      where: { topic: teacherTopicWhere(auth.tenantId, scope.pairs) },
      orderBy: { createdAt: "desc" }, take: 100, select: { ...metadataSelect, createdById: true, topic: { select: { title: true, academicYear: { select: { label: true } } } } },
    });
    return json({ materials: rows.map(({ createdById, ...row }) => ({ ...row, canManage: createdById === auth.session.userId })) });
  } catch { return json({ error: "Unable to list materials" }, 503); }
}

export async function POST(request: NextRequest, context: Context) {
  if (!enabled()) return json({ error: "Not available" }, 404);
  const { slug } = await context.params;
  const auth = await requireTeacherApi(request, slug);
  if (isApiError(auth)) return auth;
  const limited = await enforceDistributedRateLimit([
    { key: `scheduled-material-teacher:${auth.tenantId}:${auth.session.userId}`, maxRequests: 20, windowMs: 86400000 },
    { key: `scheduled-material-school:${auth.tenantId}`, maxRequests: 100, windowMs: 86400000 },
  ], "Daily scheduled-material limit reached");
  if (limited) return limited;
  try {
    const form = await readForm(request);
    if (!form) return json({ error: "Upload a PDF using multipart form" }, 400);
    const prisma = getPrismaClient();
    const scope = await getFreshTeacherAssignmentScope(auth.tenantId, auth.session.userId);
    const allowedTopic = teacherTopicWhere(auth.tenantId, scope.pairs);
    if (field(form, "action") === "withdraw") {
      const result = await prisma.seniorsScheduledMaterial.updateMany({
        where: { id: field(form, "id"), createdById: auth.session.userId, revokedAt: null, topic: allowedTopic },
        data: { revokedAt: new Date() },
      });
      return result.count === 1 ? json({ ok: true }) : json({ error: "Material not found" }, 404);
    }
    const topicId = field(form, "topicId");
    const kind = field(form, "kind");
    const title = field(form, "title");
    const releaseAt = dateField(field(form, "releaseAt"));
    const closeStr = field(form, "closeAt");
    const closeAt = closeStr ? dateField(closeStr) : null;
    if (!topicId || !title || title.length > 160 || (kind !== "note" && kind !== "question_paper") ||
        !releaseAt || releaseAt.getTime() < Date.now() || (closeStr && !closeAt) ||
        (closeAt && closeAt <= releaseAt) || (kind === "question_paper" && !closeAt)) {
      return json({ error: "Provide topic, title, a future UTC release and valid close time (required for papers)" }, 400);
    }
    const target = await prisma.seniorsTopic.findFirst({
      where: { ...allowedTopic, id: topicId, academicYear: { tenantId: auth.tenantId, isActive: true, isArchived: false } },
      select: { id: true },
    });
    if (!target) return json({ error: "Active assigned topic not found" }, 404);
    const sourceId = field(form, "reuseNoteId");
    let pdf: Uint8Array;
    if (sourceId) {
      if (kind !== "note") return json({ error: "Only notes can be reused" }, 400);
      const source = await prisma.seniorsScheduledMaterial.findFirst({
        where: { id: sourceId, kind: "note", revokedAt: null, createdById: auth.session.userId, topic: allowedTopic },
      });
      if (!source) return json({ error: "Reusable note not found" }, 404);
      pdf = openScheduledPdf(source);
    } else {
      const file = form.get("file");
      if (!(file instanceof File) || file.size > MAX_SCHEDULED_PDF_BYTES) return json({ error: "PDF required (2 MiB maximum)" }, 400);
      pdf = new Uint8Array(await file.arrayBuffer());
    }
    if (!validPdf(pdf)) return json({ error: "Invalid PDF" }, 400);
    const sealed = sealScheduledPdf(pdf);
    const created = await prisma.seniorsScheduledMaterial.create({
      data: { ...sealed, topicId: target.id, kind, title, fileName: kind === "note" ? "lesson-note.pdf" : "question-paper.pdf", releaseAt, closeAt, createdById: auth.session.userId },
      select: metadataSelect,
    });
    return json({ material: created }, 201);
  } catch (error) {
    if (error instanceof TooLarge) return json({ error: "PDF exceeds upload limit" }, 413);
    return json({ error: "Unable to schedule material" }, 503);
  }
}
