import { listSuspendedUserIds } from "@/infrastructure/seniors/seniors-user-status";
import { getPrismaClient } from "@/infrastructure/database/prisma";

const ROSTER_PAGE_SIZE = 50;

export async function loadSchoolAdminStudentRoster(tenantId: string, requestedPage = 1) {
  const prisma = getPrismaClient();
  const where = { tenantId, userType: "student" };
  const [total, classes, suspended] = await Promise.all([
    prisma.platformUser.count({ where }),
    prisma.seniorsClass.findMany({
      where: { tenantId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, section: true },
    }),
    listSuspendedUserIds(tenantId),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / ROSTER_PAGE_SIZE));
  const page = Math.min(totalPages, Number.isSafeInteger(requestedPage) ? Math.max(1, requestedPage) : 1);
  const students = await prisma.platformUser.findMany({
    where,
    orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * ROSTER_PAGE_SIZE,
    take: ROSTER_PAGE_SIZE,
    select: {
      id: true, fullName: true, email: true, phone: true, lastLoginAt: true, passwordHash: true,
      seniorsStudentProfile: {
        select: {
          tenantId: true, rollNumber: true,
          class: { select: { id: true, tenantId: true, name: true, section: true } },
        },
      },
    },
  });
  return {
    students: students.map(({ seniorsStudentProfile: profile, lastLoginAt, passwordHash, ...account }) => {
      const sameSchool = profile?.tenantId === tenantId && profile.class.tenantId === tenantId;
      return {
        ...account,
        lastLoginAt: passwordHash ? lastLoginAt : null,
        suspended: suspended.has(account.id),
        rollNumber: sameSchool ? profile.rollNumber : "",
        classId: sameSchool ? profile.class.id : "",
        className: sameSchool ? profile.class.name : "Unassigned",
        sectionName: sameSchool ? profile.class.section : "",
      };
    }),
    classes,
    pagination: { page, pageSize: ROSTER_PAGE_SIZE, total, totalPages },
  };
}
