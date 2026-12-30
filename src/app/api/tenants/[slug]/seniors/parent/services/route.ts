import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireParentApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  CATALOG_TYPES,
  ParentServiceError,
  submitCatalogSelection,
  submitLeaveRequest,
  submitTransportUpdateRequest,
  type CatalogType,
  type SelectionLine,
} from "@/infrastructure/seniors/seniors-parent-services";

type RouteContext = { params: Promise<{ slug: string }> };

function textField(value: unknown, label: string, max: number, optional = false): string {
  if (optional && (value === undefined || value === null)) return "";
  if (typeof value !== "string") throw new ParentServiceError(`Invalid ${label}`, 400);
  const trimmed = value.trim();
  if ((!optional && !trimmed) || trimmed.length > max) {
    throw new ParentServiceError(`Invalid ${label}`, 400);
  }
  return trimmed;
}

function calendarDate(value: unknown): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ParentServiceError("Invalid leave dates", 400);
  }
  const parsed = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ParentServiceError("Invalid leave dates", 400);
  }
  return parsed;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireParentApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid JSON object");
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const action = textField(body.action, "action", 64);
    const childId = textField(body.childId, "childId", 256);

    if (action === "apply_leave") {
      const fromDate = calendarDate(body.fromDate);
      const toDate = calendarDate(body.toDate);
      const reason = textField(body.reason, "reason", 1000);
      const row = await submitLeaveRequest({
        tenantId: auth.tenantId,
        parentId: auth.session.userId,
        studentId: childId,
        fromDate,
        toDate,
        reason,
      });
      return NextResponse.json({ ok: true, id: row.id });
    }

    if (action === "transport_update") {
      const row = await submitTransportUpdateRequest({
        tenantId: auth.tenantId,
        parentId: auth.session.userId,
        studentId: childId,
        routeId: textField(body.routeId, "routeId", 256, true) || undefined,
        stopName: textField(body.stopName, "stopName", 200),
        note: textField(body.note, "note", 1000, true),
      });
      return NextResponse.json({ ok: true, id: row.id });
    }

    if (action === "catalog_selection") {
      const catalogType = textField(body.catalogType, "catalogType", 64) as CatalogType;
      if (!Object.values(CATALOG_TYPES).includes(catalogType)) {
        return NextResponse.json({ error: "Invalid catalog type" }, { status: 400 });
      }
      const row = await submitCatalogSelection({
        tenantId: auth.tenantId,
        parentId: auth.session.userId,
        studentId: childId,
        catalogId: textField(body.catalogId, "catalogId", 256),
        type: catalogType,
        selections: Array.isArray(body.selections) ? body.selections as SelectionLine[] : [],
      });
      return NextResponse.json({ ok: true, id: row.id });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    if (error instanceof ParentServiceError && error.statusCode >= 400 && error.statusCode < 500) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "Could not submit request. Please try again." }, { status: 500 });
  }
}
