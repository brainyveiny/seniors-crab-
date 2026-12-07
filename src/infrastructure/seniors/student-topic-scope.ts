import type { Prisma } from "@prisma/client";

/** The student must belong to the class that owns the topic, in this school. */
export function studentTopicScope(tenantId: string, studentId: string): Prisma.SeniorsTopicWhereInput {
  return {
    tenantId,
    academicYear: { tenantId, isActive: true, isArchived: false },
    chapter: {
      tenantId,
      subject: {
        tenantId,
        class: { tenantId, students: { some: { tenantId, studentId } } },
      },
    },
  };
}
