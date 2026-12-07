import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireSchoolAdminApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  ParentServiceError,
  reviewLeaveRequest,
  reviewServiceSelection,
  reviewTransportUpdate,
  upsertFeeRecord,
  upsertServiceCatalog,
  upsertTransportRoute,
  type CatalogType,
} from "@/infrastructure/seniors/seniors-parent-services";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireSchoolAdminApi(request, slug);
  if (isApiError(auth)) return auth;

  try {
    const body = await request.json();
    const action = String(body.action ?? "").trim();

    if (action === "review_leave") {
      await reviewLeaveRequest(
        auth.tenantId,
        String(body.id),
        body.status === "approved" ? "approved" : "rejected",
        String(body.adminNote ?? ""),
        auth.session.userId,
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "review_transport") {
      await reviewTransportUpdate(
        auth.tenantId,
        String(body.id),
        body.status === "approved" ? "approved" : "rejected",
        String(body.adminNote ?? ""),
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "review_order") {
      await reviewServiceSelection(
        auth.tenantId,
        String(body.id),
        body.status === "confirmed" ? "confirmed" : "cancelled",
        String(body.adminNote ?? ""),
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "create_fee") {
      const title = String(body.title ?? "").trim();
      if (!title) {
        return NextResponse.json({ error: "Fee title is required" }, { status: 400 });
      }
      const rawAmount = Number(body.amount);
      if (!Number.isFinite(rawAmount) || rawAmount < 0) {
        return NextResponse.json({ error: "Fee amount must be >= 0" }, { status: 400 });
      }
      const row = await upsertFeeRecord(auth.tenantId, {
        id: body.id ? String(body.id) : undefined,
        studentId: String(body.studentId ?? ""),
        title,
        category: String(body.category ?? "tuition"),
        amount: rawAmount,
        isOptional: Boolean(body.isOptional),
        paymentLink: String(body.paymentLink ?? ""),
        status: "due",
      });
      return NextResponse.json({ ok: true, id: row.id, fee: row });
    }

    if (action === "create_route") {
      const row = await upsertTransportRoute(auth.tenantId, {
        id: body.id ? String(body.id) : undefined,
        name: String(body.name ?? ""),
        vehicleNo: String(body.vehicleNo ?? ""),
        driverName: String(body.driverName ?? ""),
        driverPhone: String(body.driverPhone ?? ""),
        stops: Array.isArray(body.stops) ? body.stops : [],
        feePaymentLink: String(body.feePaymentLink ?? ""),
      });
      return NextResponse.json({ ok: true, id: row.id });
    }

    if (action === "create_catalog") {
      const row = await upsertServiceCatalog(auth.tenantId, {
        id: body.id ? String(body.id) : undefined,
        type: String(body.type) as CatalogType,
        title: String(body.title ?? ""),
        academicYear: String(body.academicYear ?? ""),
        description: String(body.description ?? ""),
        items: Array.isArray(body.items) ? body.items : [],
        isOpen: true,
      });
      return NextResponse.json({ ok: true, id: row.id });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    const status = error instanceof ParentServiceError ? error.statusCode : 500;
    const message = error instanceof Error ? error.message : "Request failed";
    return NextResponse.json({ error: message }, { status });
  }
}
