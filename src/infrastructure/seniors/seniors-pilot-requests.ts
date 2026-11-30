import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  FeatureNotSetUpError,
  orFallbackIfMissing,
  withOptionalTable,
} from "@/infrastructure/seniors/seniors-optional-table";
import type { PilotRequestInput, PilotRequestStatus } from "@/shared/lib/pilot-request";

const TABLE = ["SeniorsPilotRequest"];
const FEATURE = "School pilot requests";

export type PilotRequestRow = PilotRequestInput & {
  id: string;
  status: string;
  adminNotes: string;
  source: string;
  createdAt: string;
  updatedAt: string;
};

function toRow(r: {
  id: string;
  schoolName: string;
  contactName: string;
  contactRole: string;
  email: string;
  phone: string;
  city: string;
  board: string;
  studentCount: string;
  message: string;
  status: string;
  adminNotes: string;
  source: string;
  createdAt: Date;
  updatedAt: Date;
}): PilotRequestRow {
  return { ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() };
}

export { FeatureNotSetUpError };

export async function createPilotRequest(input: PilotRequestInput, source: string) {
  const prisma = getPrismaClient();
  return withOptionalTable(FEATURE, TABLE, async () => {
    // Collapse obvious duplicates: same email + school within the last day updates the message.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existing = await prisma.seniorsPilotRequest.findFirst({
      where: { email: input.email, schoolName: input.schoolName, createdAt: { gte: since } },
      select: { id: true },
    });
    if (existing) {
      await prisma.seniorsPilotRequest.update({
        where: { id: existing.id },
        data: { ...input, source: source.slice(0, 200) },
      });
      return { id: existing.id, duplicate: true };
    }
    const row = await prisma.seniorsPilotRequest.create({
      data: { ...input, source: source.slice(0, 200) },
      select: { id: true },
    });
    return { id: row.id, duplicate: false };
  });
}

/** Super admin list; empty (with `setUp: false`) before the migration is applied. */
export async function listPilotRequests(): Promise<{ setUp: boolean; requests: PilotRequestRow[] }> {
  const prisma = getPrismaClient();
  const notSetUp: { setUp: boolean; requests: PilotRequestRow[] } = { setUp: false, requests: [] };
  return orFallbackIfMissing(TABLE, notSetUp, async () => {
    const rows = await prisma.seniorsPilotRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return { setUp: true, requests: rows.map(toRow) };
  });
}

export async function countNewPilotRequests(): Promise<number> {
  const prisma = getPrismaClient();
  return orFallbackIfMissing(TABLE, 0, () =>
    prisma.seniorsPilotRequest.count({ where: { status: "new" } }),
  );
}

export async function updatePilotRequest(
  id: string,
  patch: { status?: PilotRequestStatus; adminNotes?: string },
) {
  const prisma = getPrismaClient();
  return withOptionalTable(FEATURE, TABLE, async () => {
    const row = await prisma.seniorsPilotRequest.update({
      where: { id },
      data: {
        ...(patch.status ? { status: patch.status } : {}),
        ...(typeof patch.adminNotes === "string"
          ? { adminNotes: patch.adminNotes.trim().slice(0, 2000) }
          : {}),
      },
    });
    return toRow(row);
  });
}
