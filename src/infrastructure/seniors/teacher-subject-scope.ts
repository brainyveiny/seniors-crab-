import type { Prisma } from "@prisma/client";

export type TeacherSubjectPair = { classId: string; subjectId: string; subjectName: string };

export function teacherTopicWhere(tenantId: string, pairs: TeacherSubjectPair[]): Prisma.SeniorsTopicWhereInput {
  return { tenantId, chapter: { tenantId, subject: { tenantId, class: { tenantId },
    OR: pairs.map(({ classId, subjectId }) => ({ id: subjectId, classId })),
  } } };
}

// School-wide and ambiguously scoped legacy homework is not visible to a class teacher.
export function teacherHomeworkWhere(tenantId: string, pairs: TeacherSubjectPair[]): Prisma.SeniorsAssignmentWhereInput {
  return { tenantId, OR: pairs.map((pair) => {
    const topic = teacherTopicWhere(tenantId, [pair]);
    return { targetClassId: pair.classId, targetClass: { tenantId }, OR: [
      { topicLinks: { some: { topic }, every: { topic } } },
      { subjectName: { equals: pair.subjectName, mode: "insensitive" }, topicLinks: { none: {} } },
    ] };
  }) };
}

export function resolveTeacherHomeworkPair(
  pairs: TeacherSubjectPair[], input: { classId?: string | null; subjectName?: string; topicSubjectIds: string[] },
): TeacherSubjectPair | null {
  const name = input.subjectName?.trim().toLowerCase();
  const candidates = pairs.filter((pair) => (!input.classId || pair.classId === input.classId) &&
    (input.topicSubjectIds.length > 0 ? input.topicSubjectIds.every((id) => id === pair.subjectId) :
      name ? name === pair.subjectName.toLowerCase() : true));
  return candidates.length === 1 ? candidates[0] : null;
}
