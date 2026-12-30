import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  computeDeletionDryRun,
  executeStudentDeletion,
} from "@/infrastructure/seniors/guardian-consent";
import {
  isApiError,
  requireParentApi,
  requireSchoolAdminApi,
} from "@/infrastructure/seniors/seniors-api-auth";
import { readSeniorsJsonObject } from "@/infrastructure/seniors/seniors-request";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  const requests = await getPrismaClient().seniorsDeletionRequest.findMany({
    where: { tenantId: auth.tenantId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ requests }, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * Deletion request workflow:
 * - parent: action = "request" (verified SeniorsParentChild link required)
 * - school-admin: action = "request" | "dry_run" | "set_legal_hold" | "approve" | "reject" | "execute"
 *   (legalHold blocks execution until explicitly lifted)
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const body = await readSeniorsJsonObject(request);
  const action = typeof body?.action === "string" ? body.action.trim() : "";

  if (!action) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  // Parent may only submit a deletion request for their own verified child.
  if (action === "request" && body?.requestedRole === "parent") {
    const auth = await requireParentApi(request, slug);
    if (isApiError(auth)) return auth;
    const childId = typeof body.childId === "string" ? body.childId.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (!childId) return NextResponse.json({ error: "childId is required" }, { status: 400 });

    const prisma = getPrismaClient();
    const link = await prisma.seniorsParentChild.findFirst({
      where: { tenantId: auth.tenantId, parentId: auth.session.userId, studentId: childId },
      select: { id: true },
    });
    if (!link) {
      return NextResponse.json({ error: "You can only request deletion for your linked child" }, { status: 403 });
    }
    const dryRun = await computeDeletionDryRun(auth.tenantId, childId);
    const created = await prisma.seniorsDeletionRequest.create({
      data: {
        tenantId: auth.tenantId,
        studentId: childId,
        requestedBy: auth.session.userId,
        requestedRole: "parent",
        status: "pending",
        reason,
        dryRunSummary: dryRun,
      },
    });
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "privacy.deletion.requested",
        userId: auth.session.userId,
        role: "parent",
        metadata: { requestId: created.id, studentId: childId },
      },
    });
    return NextResponse.json({ ok: true, request: created });
  }

  // All review/dry-run/legal-hold/execute actions require School Admin.
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;
  const prisma = getPrismaClient();

  if (action === "request") {
    const studentId = typeof body?.studentId === "string" ? body.studentId.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (!studentId) return NextResponse.json({ error: "studentId is required" }, { status: 400 });
    const dryRun = await computeDeletionDryRun(auth.tenantId, studentId);
    const created = await prisma.seniorsDeletionRequest.create({
      data: {
        tenantId: auth.tenantId,
        studentId,
        requestedBy: auth.session.userId,
        requestedRole: "school-admin",
        status: "pending",
        reason,
        dryRunSummary: dryRun,
      },
    });
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "privacy.deletion.requested",
        userId: auth.session.userId,
        role: "school-admin",
        metadata: { requestId: created.id, studentId },
      },
    });
    return NextResponse.json({ ok: true, request: created });
  }

  const requestId = typeof body?.requestId === "string" ? body.requestId.trim() : "";
  if (!requestId) return NextResponse.json({ error: "requestId is required" }, { status: 400 });

  const row = await prisma.seniorsDeletionRequest.findFirst({
    where: { id: requestId, tenantId: auth.tenantId },
  });
  if (!row) return NextResponse.json({ error: "Deletion request not found" }, { status: 404 });

  if (action === "dry_run") {
    const summary = await computeDeletionDryRun(auth.tenantId, row.studentId);
    await prisma.seniorsDeletionRequest.update({
      where: { id: row.id },
      data: { dryRunSummary: summary },
    });
    return NextResponse.json({ ok: true, dryRunSummary: summary });
  }

  if (action === "set_legal_hold") {
    const legalHold = body?.legalHold === true;
    const legalHoldReason =
      typeof body?.legalHoldReason === "string" ? body.legalHoldReason.trim().slice(0, 300) : "";
    const updated = await prisma.seniorsDeletionRequest.update({
      where: { id: row.id },
      data: { legalHold, legalHoldReason },
    });
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: legalHold ? "privacy.deletion.legal_hold_set" : "privacy.deletion.legal_hold_cleared",
        userId: auth.session.userId,
        role: "school-admin",
        metadata: { requestId: row.id, studentId: row.studentId },
      },
    });
    return NextResponse.json({ ok: true, request: updated });
  }

  if (action === "approve" || action === "reject") {
    if (row.status === "executed") {
      return NextResponse.json({ error: "Request already executed" }, { status: 409 });
    }
    const status = action === "approve" ? "approved" : "rejected";
    const updated = await prisma.seniorsDeletionRequest.update({
      where: { id: row.id },
      data: { status, reviewedBy: auth.session.userId, reviewedAt: new Date() },
    });
    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: `privacy.deletion.${status}`,
        userId: auth.session.userId,
        role: "school-admin",
        metadata: { requestId: row.id, studentId: row.studentId },
      },
    });
    return NextResponse.json({ ok: true, request: updated });
  }

  if (action === "execute") {
    if (row.legalHold) {
      return NextResponse.json(
        { error: "Deletion is blocked by an active legal hold." },
        { status: 409 },
      );
    }
    if (row.status !== "approved") {
      return NextResponse.json(
        { error: "Deletion request must be approved before execution." },
        { status: 409 },
      );
    }
    const executionSummary = await executeStudentDeletion(
      auth.tenantId,
      row.studentId,
      auth.session.userId,
      "school-admin",
    );
    const updated = await prisma.seniorsDeletionRequest.update({
      where: { id: row.id },
      data: {
        status: "executed",
        executionSummary,
        executedAt: new Date(),
      },
    });
    return NextResponse.json({ ok: true, request: updated, executionSummary });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
