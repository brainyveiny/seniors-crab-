import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { revalidateTag } from "next/cache";
import { seniorsDashboardsTag } from "@/infrastructure/seniors/seniors-dashboard-cache";
import { sanitizeHrefUrl } from "@/shared/lib/html-sanitize";

export class ParentServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ParentServiceError";
    this.statusCode = statusCode;
  }
}

function validateSafeOptionalLink(raw: string | undefined, label: string): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return "";
  const safe = sanitizeHrefUrl(trimmed);
  if (!safe) {
    throw new ParentServiceError(`${label} must be a valid http(s) or relative URL`, 400);
  }
  return safe;
}

export const CATALOG_TYPES = {
  hobby_club: "hobby_club",
  books_stationery: "books_stationery",
  language_elective: "language_elective",
  uniform: "uniform",
} as const;

export type CatalogType = (typeof CATALOG_TYPES)[keyof typeof CATALOG_TYPES];

export type CatalogItem = {
  id: string;
  name: string;
  description?: string;
  price: number;
  sizes?: string[];
  maxSlots?: number;
};

export type SelectionLine = {
  itemId: string;
  name: string;
  qty: number;
  size?: string;
  price: number;
};

function parseItems(raw: unknown): CatalogItem[] {
  if (!Array.isArray(raw)) return [];
  const items: CatalogItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = String(row.id ?? "").trim();
    const name = String(row.name ?? "").trim();
    if (!id || !name) continue;
    items.push({
      id,
      name,
      description: String(row.description ?? "").trim() || undefined,
      price: Number(row.price) || 0,
      sizes: Array.isArray(row.sizes)
        ? row.sizes.map((s) => String(s).trim()).filter(Boolean)
        : undefined,
      maxSlots: row.maxSlots != null ? Number(row.maxSlots) : undefined,
    });
  }
  return items;
}

function parseSelections(raw: unknown): SelectionLine[] {
  if (!Array.isArray(raw)) return [];
  const lines: SelectionLine[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const itemId = String(row.itemId ?? "");
    const name = String(row.name ?? "");
    if (!itemId || !name) continue;
    lines.push({
      itemId,
      name,
      qty: Math.max(1, Number(row.qty) || 1),
      size: row.size ? String(row.size) : undefined,
      price: Number(row.price) || 0,
    });
  }
  return lines;
}

function bumpCache(tenantId: string) {
  revalidateTag(seniorsDashboardsTag(tenantId), { expire: 0 });
}

export async function assertParentChild(
  tenantId: string,
  parentId: string,
  studentId: string,
  tx: Prisma.TransactionClient,
) {
  // The link is both the authority and the serialization point for this
  // guardian/child. A concurrent unlink or identical submission must wait.
  const links = await tx.$queryRaw<{ id: string }[]>`
    SELECT link."id"
    FROM "SeniorsParentChild" AS link
    JOIN "PlatformUser" AS parent
      ON parent."id" = link."parentId" AND parent."tenantId" = link."tenantId" AND parent."userType" = 'parent'
    JOIN "PlatformUser" AS student
      ON student."id" = link."studentId" AND student."tenantId" = link."tenantId" AND student."userType" = 'student'
    WHERE link."tenantId" = ${tenantId} AND link."parentId" = ${parentId} AND link."studentId" = ${studentId}
    FOR UPDATE OF link
  `;
  if (links.length !== 1) throw new ParentServiceError("Child not linked to your account", 403);
}

export async function loadParentLeaveData(
  tenantId: string,
  parentId: string,
  studentId: string,
) {
  const prisma = getPrismaClient();
  const requests = await prisma.seniorsLeaveRequest.findMany({
    where: { tenantId, studentId, parentId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return requests.map((r) => ({
    id: r.id,
    fromDate: r.fromDate,
    toDate: r.toDate,
    reason: r.reason,
    status: r.status,
    adminNote: r.adminNote,
    reviewedAt: r.reviewedAt,
    createdAt: r.createdAt,
  }));
}

export async function submitLeaveRequest(input: {
  tenantId: string;
  parentId: string;
  studentId: string;
  fromDate: Date;
  toDate: Date;
  reason: string;
}) {
  if (Number.isNaN(input.fromDate.getTime()) || Number.isNaN(input.toDate.getTime())) {
    throw new ParentServiceError("Invalid leave dates", 400);
  }
  if (input.toDate < input.fromDate) {
    throw new ParentServiceError("End date must be after start date", 400);
  }
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000) {
    throw new ParentServiceError("Reason must contain 1–1000 characters", 400);
  }

  // Lock the guardian link before reading duplicates. At ReadCommitted, a
  // waiting transaction then sees the previous committed request.
  const prisma = getPrismaClient();
  const row = await prisma.$transaction(async (tx) => {
    await assertParentChild(input.tenantId, input.parentId, input.studentId, tx);
    const data = {
      tenantId: input.tenantId,
      parentId: input.parentId,
      studentId: input.studentId,
      fromDate: input.fromDate,
      toDate: input.toDate,
      reason,
      status: "pending",
    };
    return (await tx.seniorsLeaveRequest.findFirst({ where: data })) ??
      (await tx.seniorsLeaveRequest.create({ data }));
  }, { isolationLevel: "ReadCommitted" });
  bumpCache(input.tenantId);
  return row;
}

export async function loadParentFeesData(tenantId: string, studentId: string) {
  const prisma = getPrismaClient();
  const fees = await prisma.seniorsFeeRecord.findMany({
    where: { tenantId, studentId },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }],
  });
  const dueTotal = fees
    .filter((f) => f.status === "due")
    .reduce((sum, f) => sum + f.amount, 0);
  return {
    dueTotal,
    fees: fees.map((f) => ({
      id: f.id,
      title: f.title,
      category: f.category,
      amount: f.amount,
      dueDate: f.dueDate,
      status: f.status,
      paidAt: f.paidAt,
      receiptNo: f.receiptNo,
      paymentLink: f.paymentLink,
      isOptional: f.isOptional,
    })),
  };
}

export async function loadParentTransportData(tenantId: string, studentId: string, parentId: string) {
  const prisma = getPrismaClient();
  const [assignment, routes, updateRequests] = await Promise.all([
    prisma.seniorsStudentTransport.findFirst({
      where: { tenantId, studentId },
      include: { route: true },
    }),
    prisma.seniorsTransportRoute.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.seniorsTransportUpdateRequest.findMany({
      where: { tenantId, studentId, parentId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const stops = assignment?.route?.stops;
  const routeStops = Array.isArray(stops)
    ? stops.map((s) => {
        const row = s as Record<string, unknown>;
        return {
          name: String(row.name ?? ""),
          time: String(row.time ?? ""),
        };
      })
    : [];

  return {
    assignment: assignment
      ? {
          routeId: assignment.routeId,
          routeName: assignment.route.name,
          vehicleNo: assignment.route.vehicleNo,
          driverName: assignment.route.driverName,
          driverPhone: assignment.route.driverPhone,
          stopName: assignment.stopName,
          pickupTime: assignment.pickupTime,
          feePaymentLink: assignment.route.feePaymentLink,
          stops: routeStops,
        }
      : null,
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      feePaymentLink: r.feePaymentLink,
    })),
    updateRequests: updateRequests.map((r) => ({
      id: r.id,
      stopName: r.stopName,
      note: r.note,
      status: r.status,
      adminNote: r.adminNote,
      createdAt: r.createdAt,
    })),
  };
}

export async function submitTransportUpdateRequest(input: {
  tenantId: string;
  parentId: string;
  studentId: string;
  routeId?: string;
  stopName: string;
  note?: string;
}) {
  const stopName = input.stopName.trim();
  const note = input.note?.trim() ?? "";
  if (!stopName || stopName.length > 200) {
    throw new ParentServiceError("Stop name must contain 1–200 characters", 400);
  }
  if (note.length > 1000) throw new ParentServiceError("Note is too long", 400);

  const routeId = input.routeId?.trim() || null;
  const prisma = getPrismaClient();
  const row = await prisma.$transaction(async (tx) => {
    await assertParentChild(input.tenantId, input.parentId, input.studentId, tx);
    if (routeId) {
      const route = await tx.seniorsTransportRoute.findFirst({
        where: { id: routeId, tenantId: input.tenantId, isActive: true },
        select: { id: true },
      });
      if (!route) throw new ParentServiceError("Selected transport route not found", 404);
    }
    const data = {
      tenantId: input.tenantId,
      parentId: input.parentId,
      studentId: input.studentId,
      routeId,
      stopName,
      note,
      status: "pending",
    };
    return (await tx.seniorsTransportUpdateRequest.findFirst({ where: data })) ??
      (await tx.seniorsTransportUpdateRequest.create({ data }));
  }, { isolationLevel: "ReadCommitted" });
  bumpCache(input.tenantId);
  return row;
}

export async function loadParentCatalogData(
  tenantId: string,
  type: CatalogType,
  studentId: string,
  parentId: string,
) {
  const prisma = getPrismaClient();
  const [catalogs, selections] = await Promise.all([
    prisma.seniorsServiceCatalog.findMany({
      where: { tenantId, type, isOpen: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.seniorsServiceSelection.findMany({
      where: { tenantId, studentId, parentId, type },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { catalog: { select: { title: true, academicYear: true } } },
    }),
  ]);

  return {
    catalogs: catalogs.map((c) => ({
      id: c.id,
      type: c.type,
      academicYear: c.academicYear,
      title: c.title,
      description: c.description,
      items: parseItems(c.items),
      isOpen: c.isOpen,
    })),
    selections: selections.map((s) => ({
      id: s.id,
      catalogTitle: s.catalog.title,
      academicYear: s.catalog.academicYear,
      selections: parseSelections(s.selections),
      totalAmount: s.totalAmount,
      status: s.status,
      adminNote: s.adminNote,
      createdAt: s.createdAt,
    })),
  };
}

export async function submitCatalogSelection(input: {
  tenantId: string;
  parentId: string;
  studentId: string;
  catalogId: string;
  type: CatalogType;
  selections: SelectionLine[];
}) {
  const prisma = getPrismaClient();
  const row = await prisma.$transaction(async (tx) => {
    await assertParentChild(input.tenantId, input.parentId, input.studentId, tx);
    const catalog = await tx.seniorsServiceCatalog.findFirst({
      where: { id: input.catalogId, tenantId: input.tenantId, type: input.type, isOpen: true },
    });
    if (!catalog) throw new ParentServiceError("Catalog not found or closed", 404);

    const items = parseItems(catalog.items);
    const itemById = new Map(items.map((item) => [item.id, item]));
    if (!Array.isArray(input.selections) || input.selections.length === 0 || input.selections.length > 100) {
      throw new ParentServiceError("Select between 1 and 100 valid items", 400);
    }

    const sanitizedLines: SelectionLine[] = [];
    const seen = new Set<string>();
    for (const rawLine of input.selections) {
      if (!rawLine || typeof rawLine !== "object" || typeof rawLine.itemId !== "string") {
        throw new ParentServiceError("Invalid selection item", 400);
      }
      const itemId = rawLine.itemId.trim();
      const item = itemById.get(itemId);
      if (!item) throw new ParentServiceError("Unknown catalog item", 400);
      if (seen.has(itemId)) throw new ParentServiceError("Select each item only once", 400);
      seen.add(itemId);
      const qty = rawLine.qty;
      if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
        throw new ParentServiceError("Item quantity must be an integer between 1 and 50", 400);
      }
      if (rawLine.size !== undefined && typeof rawLine.size !== "string") {
        throw new ParentServiceError("Invalid size", 400);
      }
      const size = rawLine.size?.trim() || undefined;
      if (item.sizes?.length ? !size || !item.sizes.includes(size) : Boolean(size)) {
        throw new ParentServiceError("Select a valid size for the item", 400);
      }
      const unitPrice = Number.isFinite(item.price) && item.price >= 0 ? item.price : 0;
      sanitizedLines.push({
        itemId: item.id,
        name: item.name,
        qty,
        ...(size ? { size } : {}),
        price: unitPrice,
      });
    }
    // Catalog order is canonical so reordered retry payloads match.
    sanitizedLines.sort((a, b) => a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0);
    const totalAmount = sanitizedLines.reduce((sum, line) => sum + line.price * line.qty, 0);
    const data = {
      tenantId: input.tenantId,
      parentId: input.parentId,
      studentId: input.studentId,
      catalogId: catalog.id,
      type: input.type,
      selections: sanitizedLines,
      totalAmount,
      status: "submitted",
    };
    const existing = await tx.seniorsServiceSelection.findFirst({
      where: {
        tenantId: input.tenantId,
        parentId: input.parentId,
        studentId: input.studentId,
        catalogId: catalog.id,
        type: input.type,
        selections: { equals: sanitizedLines },
        status: "submitted",
      },
    });
    return existing ?? (await tx.seniorsServiceSelection.create({ data }));
  }, { isolationLevel: "ReadCommitted" });
  bumpCache(input.tenantId);
  return row;
}

export async function loadSchoolAdminParentServices(tenantId: string) {
  const prisma = getPrismaClient();
  const [
    leaveRequests,
    transportUpdates,
    fees,
    routes,
    catalogs,
    selections,
    students,
  ] = await Promise.all([
    prisma.seniorsLeaveRequest.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.seniorsTransportUpdateRequest.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.seniorsFeeRecord.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.seniorsTransportRoute.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
    }),
    prisma.seniorsServiceCatalog.findMany({
      where: { tenantId },
      orderBy: [{ type: "asc" }, { updatedAt: "desc" }],
    }),
    prisma.seniorsServiceSelection.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { catalog: { select: { title: true } } },
    }),
    prisma.platformUser.findMany({
      where: { tenantId, userType: "student" },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const studentMap = new Map(students.map((s) => [s.id, s.fullName]));

  return {
    leaveRequests: leaveRequests.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      studentName: studentMap.get(r.studentId) ?? "Student",
      fromDate: r.fromDate,
      toDate: r.toDate,
      reason: r.reason,
      status: r.status,
      adminNote: r.adminNote,
      createdAt: r.createdAt,
    })),
    transportUpdates: transportUpdates.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      studentName: studentMap.get(r.studentId) ?? "Student",
      stopName: r.stopName,
      note: r.note,
      status: r.status,
      adminNote: r.adminNote,
      createdAt: r.createdAt,
    })),
    fees: fees.map((f) => ({
      id: f.id,
      studentId: f.studentId,
      studentName: studentMap.get(f.studentId) ?? "Student",
      title: f.title,
      category: f.category,
      amount: f.amount,
      status: f.status,
      isOptional: f.isOptional,
      paymentLink: f.paymentLink,
      dueDate: f.dueDate,
      createdAt: f.createdAt,
    })),
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      vehicleNo: r.vehicleNo,
      driverName: r.driverName,
      driverPhone: r.driverPhone,
      stops: r.stops,
      feePaymentLink: r.feePaymentLink,
      isActive: r.isActive,
    })),
    catalogs: catalogs.map((c) => ({
      id: c.id,
      type: c.type,
      academicYear: c.academicYear,
      title: c.title,
      description: c.description,
      items: parseItems(c.items),
      isOpen: c.isOpen,
    })),
    selections: selections.map((s) => ({
      id: s.id,
      studentId: s.studentId,
      studentName: studentMap.get(s.studentId) ?? "Student",
      type: s.type,
      catalogTitle: s.catalog.title,
      selections: parseSelections(s.selections),
      totalAmount: s.totalAmount,
      status: s.status,
      adminNote: s.adminNote,
      createdAt: s.createdAt,
    })),
    students,
  };
}

export async function reviewLeaveRequest(
  tenantId: string,
  id: string,
  status: "approved" | "rejected",
  adminNote: string,
  reviewedById: string,
) {
  const prisma = getPrismaClient();
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.seniorsLeaveRequest.updateMany({
      where: { id, tenantId },
      data: { status, adminNote, reviewedById, reviewedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new ParentServiceError("Leave request not found", 404);
    }
    return tx.seniorsLeaveRequest.findFirstOrThrow({ where: { id, tenantId } });
  });
  bumpCache(tenantId);
  return row;
}

export async function reviewTransportUpdate(
  tenantId: string,
  id: string,
  status: "approved" | "rejected",
  adminNote: string,
) {
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const request = await tx.seniorsTransportUpdateRequest.findFirst({
      where: { id, tenantId },
    });
    if (!request) throw new ParentServiceError("Request not found", 404);

    const updated = await tx.seniorsTransportUpdateRequest.updateMany({
      where: { id, tenantId },
      data: { status, adminNote, reviewedAt: new Date() },
    });
    if (updated.count === 0) throw new ParentServiceError("Request not found", 404);

    if (status === "approved") {
      let routeId: string | null = null;
      if (request.routeId) {
        const ownedRoute = await tx.seniorsTransportRoute.findFirst({
          where: { id: request.routeId, tenantId },
          select: { id: true },
        });
        routeId = ownedRoute?.id ?? null;
      }
      if (!routeId) {
        const fallback = await tx.seniorsTransportRoute.findFirst({
          where: { tenantId, isActive: true },
          orderBy: { name: "asc" },
          select: { id: true },
        });
        routeId = fallback?.id ?? null;
      }
      if (routeId) {
        const studentOk = await tx.platformUser.findFirst({
          where: { id: request.studentId, tenantId, userType: "student" },
          select: { id: true },
        });
        if (!studentOk) {
          throw new ParentServiceError("Student not found in school", 404);
        }
        const existingTransport = await tx.seniorsStudentTransport.findFirst({
          where: { studentId: request.studentId, tenantId },
          select: { id: true },
        });
        if (existingTransport) {
          await tx.seniorsStudentTransport.updateMany({
            where: { id: existingTransport.id, tenantId },
            data: { routeId, stopName: request.stopName },
          });
        } else {
          await tx.seniorsStudentTransport.create({
            data: {
              tenantId,
              studentId: request.studentId,
              routeId,
              stopName: request.stopName,
            },
          });
        }
      }
    }
  });

  bumpCache(tenantId);
}

export async function upsertFeeRecord(
  tenantId: string,
  input: {
    id?: string;
    studentId: string;
    title: string;
    category: string;
    amount: number;
    dueDate?: Date | null;
    isOptional?: boolean;
    paymentLink?: string;
    status?: string;
    receiptNo?: string;
  },
) {
  if (!Number.isFinite(input.amount) || input.amount < 0) {
    throw new ParentServiceError("Fee amount must be a non-negative number", 400);
  }
  const paymentLink = validateSafeOptionalLink(input.paymentLink, "Payment link");
  const prisma = getPrismaClient();

  if (input.id) {
    const row = await prisma.$transaction(async (tx) => {
      const updated = await tx.seniorsFeeRecord.updateMany({
        where: { id: input.id!, tenantId },
        data: {
          title: input.title,
          category: input.category,
          amount: input.amount,
          dueDate: input.dueDate,
          isOptional: input.isOptional ?? false,
          paymentLink,
          status: input.status ?? "due",
          receiptNo: input.receiptNo ?? "",
          paidAt: input.status === "paid" ? new Date() : null,
        },
      });
      if (updated.count === 0) {
        throw new ParentServiceError("Fee record not found", 404);
      }
      return tx.seniorsFeeRecord.findFirstOrThrow({ where: { id: input.id!, tenantId } });
    });
    bumpCache(tenantId);
    return row;
  }

  const student = await prisma.platformUser.findFirst({
    where: { id: input.studentId, tenantId, userType: "student" },
    select: { id: true },
  });
  if (!student) {
    throw new ParentServiceError("Student not found in this school", 404);
  }

  const row = await prisma.seniorsFeeRecord.create({
    data: {
      tenantId,
      studentId: input.studentId,
      title: input.title,
      category: input.category,
      amount: input.amount,
      dueDate: input.dueDate,
      isOptional: input.isOptional ?? false,
      paymentLink,
      status: input.status ?? "due",
      receiptNo: input.receiptNo ?? "",
    },
  });
  bumpCache(tenantId);
  return row;
}

export async function upsertTransportRoute(
  tenantId: string,
  input: {
    id?: string;
    name: string;
    vehicleNo?: string;
    driverName?: string;
    driverPhone?: string;
    stops?: { name: string; time?: string }[];
    feePaymentLink?: string;
    isActive?: boolean;
  },
) {
  const feePaymentLink = validateSafeOptionalLink(
    input.feePaymentLink,
    "Transport payment link",
  );
  const prisma = getPrismaClient();
  const data = {
    name: input.name.trim(),
    vehicleNo: input.vehicleNo?.trim() ?? "",
    driverName: input.driverName?.trim() ?? "",
    driverPhone: input.driverPhone?.trim() ?? "",
    stops: input.stops ?? [],
    feePaymentLink,
    isActive: input.isActive ?? true,
  };
  if (input.id) {
    const row = await prisma.$transaction(async (tx) => {
      const updated = await tx.seniorsTransportRoute.updateMany({
        where: { id: input.id!, tenantId },
        data,
      });
      if (updated.count === 0) {
        throw new ParentServiceError("Transport route not found", 404);
      }
      return tx.seniorsTransportRoute.findFirstOrThrow({ where: { id: input.id!, tenantId } });
    });
    bumpCache(tenantId);
    return row;
  }
  const row = await prisma.seniorsTransportRoute.create({ data: { tenantId, ...data } });
  bumpCache(tenantId);
  return row;
}

export async function upsertServiceCatalog(
  tenantId: string,
  input: {
    id?: string;
    type: CatalogType;
    academicYear?: string;
    title: string;
    description?: string;
    items?: CatalogItem[];
    isOpen?: boolean;
  },
) {
  const prisma = getPrismaClient();
  const sanitizedItems = (input.items ?? []).map((item) => ({
    ...item,
    id: String(item.id ?? "").trim(),
    name: String(item.name ?? "").trim(),
    price: Number.isFinite(Number(item.price)) && Number(item.price) >= 0 ? Number(item.price) : 0,
  }));
  const data = {
    type: input.type,
    academicYear: input.academicYear?.trim() ?? "",
    title: input.title.trim(),
    description: input.description?.trim() ?? "",
    items: sanitizedItems,
    isOpen: input.isOpen ?? true,
  };
  if (input.id) {
    const row = await prisma.$transaction(async (tx) => {
      const updated = await tx.seniorsServiceCatalog.updateMany({
        where: { id: input.id!, tenantId },
        data,
      });
      if (updated.count === 0) {
        throw new ParentServiceError("Service catalog not found", 404);
      }
      return tx.seniorsServiceCatalog.findFirstOrThrow({ where: { id: input.id!, tenantId } });
    });
    bumpCache(tenantId);
    return row;
  }
  const row = await prisma.seniorsServiceCatalog.create({ data: { tenantId, ...data } });
  bumpCache(tenantId);
  return row;
}

export async function reviewServiceSelection(
  tenantId: string,
  id: string,
  status: "confirmed" | "cancelled",
  adminNote: string,
) {
  const prisma = getPrismaClient();
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.seniorsServiceSelection.updateMany({
      where: { id, tenantId },
      data: { status, adminNote },
    });
    if (updated.count === 0) {
      throw new ParentServiceError("Service order not found", 404);
    }
    return tx.seniorsServiceSelection.findFirstOrThrow({ where: { id, tenantId } });
  });
  bumpCache(tenantId);
  return row;
}

export async function countPendingParentServiceRequests(tenantId: string) {
  const prisma = getPrismaClient();
  const [leave, transport, orders] = await Promise.all([
    prisma.seniorsLeaveRequest.count({ where: { tenantId, status: "pending" } }),
    prisma.seniorsTransportUpdateRequest.count({ where: { tenantId, status: "pending" } }),
    prisma.seniorsServiceSelection.count({ where: { tenantId, status: "submitted" } }),
  ]);
  return leave + transport + orders;
}
