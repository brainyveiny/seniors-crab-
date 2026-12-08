/**
 * What a staff member may preview in the AI doubt solver (permission matrix:
 * "Query AI Doubt Solver" -> PREVIEW for school admins and teachers).
 * - School admin: every class in the school.
 * - Teacher: classes they are assigned to; topic picking limited to their
 *   assigned subjects. Unassigned teachers have no preview scope.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getActiveAcademicYearId } from "@/infrastructure/seniors/seniors-repository";

import type { DoubtPreviewRole, DoubtPreviewScope } from "@/shared/lib/doubt-preview";

export { doubtPreviewScopeError } from "@/shared/lib/doubt-preview";
export type { DoubtPreviewRole, DoubtPreviewScope } from "@/shared/lib/doubt-preview";

export async function loadDoubtPreviewScope(
  tenantId: string,
  actor: { id: string; role: DoubtPreviewRole },
): Promise<DoubtPreviewScope> {
  const prisma = getPrismaClient();
  let classFilter: string[] | null = null;
  let subjectsPerClass: Map<string, Set<string>> | null = null;
  if (actor.role === "teacher") {
    const assignments = await prisma.seniorsTeacherAssignment.findMany({
      where: { tenantId, teacherId: actor.id, class: { tenantId }, subject: { tenantId } },
      select: { classId: true, subjectId: true },
    });
    if (assignments.length === 0) return { classes: [] };
    subjectsPerClass = new Map();
    for (const { classId, subjectId } of assignments) {
      const subjects = subjectsPerClass.get(classId) ?? new Set<string>();
      subjects.add(subjectId);
      subjectsPerClass.set(classId, subjects);
    }
    classFilter = [...subjectsPerClass.keys()];
  }

  const academicYearId = await getActiveAcademicYearId(tenantId);
  const classes = await prisma.seniorsClass.findMany({
    where: { tenantId, ...(classFilter ? { id: { in: classFilter } } : {}) },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { section: "asc" }],
    include: {
      subjects: {
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          chapters: {
            orderBy: [{ sortOrder: "asc" }, { number: "asc" }],
            include: {
              topics: {
                where: academicYearId ? { academicYearId } : { id: "__none__" },
                orderBy: { sortOrder: "asc" },
                select: { id: true, title: true, publishedAt: true },
              },
            },
          },
        },
      },
    },
  });

  return {
    classes: classes.map((c) => ({
      id: c.id,
      label: [c.name, c.section].filter(Boolean).join(" "),
      subjects: c.subjects
        .filter((s) => !subjectsPerClass || subjectsPerClass.get(c.id)?.has(s.id))
        .map((s) => ({
          id: s.id,
          name: s.name,
          topics: s.chapters.flatMap((ch) =>
            ch.topics.map((t) => ({
              id: t.id,
              title: t.title,
              chapterName: ch.name,
              published: Boolean(t.publishedAt),
            })),
          ),
        })),
    })),
  };
}
