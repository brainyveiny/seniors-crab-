/**
 * School-admin curriculum controls (audit "Academic Twin controls"):
 * read the Class → Subject → Chapter → Topic tree with teacher assignments and
 * exam schedules, and manage chapters/topics. Additive only: the teacher-facing
 * curriculum API (/api/tenants/[slug]/seniors/topics) is unchanged and topic
 * creation reuses its `createCurriculumTopic` mutation.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { getActiveAcademicYearId } from "@/infrastructure/seniors/seniors-repository";
import { createCurriculumTopic } from "@/infrastructure/seniors/seniors-mutations";

export type CurriculumAdminData = {
  section: "curriculum";
  academicYearSet: boolean;
  classes: {
    id: string;
    name: string;
    section: string;
    board: string;
    upcomingExams: { id: string; title: string; subjectName: string; examAt: string; schoolWide: boolean }[];
    subjects: {
      id: string;
      name: string;
      teachers: { id: string; name: string }[];
      chapters: {
        id: string;
        number: number;
        name: string;
        topics: {
          id: string;
          slug: string;
          number: string;
          title: string;
          contentStatus: string;
          published: boolean;
          contentCount: number;
        }[];
      }[];
    }[];
  }[];
};

export async function loadCurriculumAdminData(
  tenantId: string,
): Promise<Omit<CurriculumAdminData, "section">> {
  const prisma = getPrismaClient();
  const yearId = await getActiveAcademicYearId(tenantId);
  const now = new Date();
  const [classes, assignments, exams] = await Promise.all([
    prisma.seniorsClass.findMany({
      where: { tenantId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        subjects: {
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          include: {
            chapters: {
              orderBy: [{ sortOrder: "asc" }, { number: "asc" }],
              include: {
                topics: {
                  where: yearId ? { academicYearId: yearId } : undefined,
                  orderBy: { sortOrder: "asc" },
                  select: {
                    id: true,
                    slug: true,
                    number: true,
                    title: true,
                    contentStatus: true,
                    publishedAt: true,
                    _count: { select: { contents: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.seniorsTeacherAssignment.findMany({
      where: { tenantId },
      select: { subjectId: true, teacher: { select: { id: true, fullName: true } } },
    }),
    prisma.seniorsExam.findMany({
      where: { tenantId, examAt: { gte: now } },
      orderBy: { examAt: "asc" },
      take: 200,
      select: { id: true, title: true, subjectName: true, examAt: true, targetClassId: true },
    }),
  ]);

  const teachersBySubject = new Map<string, { id: string; name: string }[]>();
  for (const a of assignments) {
    const list = teachersBySubject.get(a.subjectId) ?? [];
    if (!list.some((t) => t.id === a.teacher.id)) {
      list.push({ id: a.teacher.id, name: a.teacher.fullName });
    }
    teachersBySubject.set(a.subjectId, list);
  }

  return {
    academicYearSet: Boolean(yearId),
    classes: classes.map((c) => ({
      id: c.id,
      name: c.name,
      section: c.section,
      board: c.board,
      upcomingExams: exams
        .filter((e) => !e.targetClassId || e.targetClassId === c.id)
        .slice(0, 5)
        .map((e) => ({
          id: e.id,
          title: e.title,
          subjectName: e.subjectName,
          examAt: e.examAt.toISOString(),
          schoolWide: !e.targetClassId,
        })),
      subjects: c.subjects.map((s) => ({
        id: s.id,
        name: s.name,
        teachers: teachersBySubject.get(s.id) ?? [],
        chapters: s.chapters.map((ch) => ({
          id: ch.id,
          number: ch.number,
          name: ch.name,
          topics: ch.topics.map((t) => ({
            id: t.id,
            slug: t.slug,
            number: t.number,
            title: t.title,
            contentStatus: t.contentStatus,
            published: Boolean(t.publishedAt),
            contentCount: t._count.contents,
          })),
        })),
      })),
    })),
  };
}

async function requireSubject(tenantId: string, subjectId: string) {
  const subject = await getPrismaClient().seniorsSubject.findFirst({
    where: { id: subjectId, tenantId },
    select: { id: true },
  });
  if (!subject) throw new CurriculumAdminError("Subject not found", 404);
  return subject;
}

async function requireChapter(tenantId: string, chapterId: string) {
  const chapter = await getPrismaClient().seniorsChapter.findFirst({
    where: { id: chapterId, tenantId },
    select: { id: true, subjectId: true },
  });
  if (!chapter) throw new CurriculumAdminError("Chapter not found", 404);
  return chapter;
}

async function requireTopic(tenantId: string, topicId: string) {
  const topic = await getPrismaClient().seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
    select: { id: true },
  });
  if (!topic) throw new CurriculumAdminError("Topic not found", 404);
  return topic;
}

export class CurriculumAdminError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type CurriculumAdminAction =
  | { action: "create-chapter"; subjectId: string; name: string; number?: number }
  | { action: "update-chapter"; chapterId: string; name?: string; number?: number }
  | { action: "delete-chapter"; chapterId: string }
  | { action: "create-topic"; chapterId: string; title: string; number?: string }
  | { action: "update-topic"; topicId: string; title?: string; number?: string }
  | { action: "delete-topic"; topicId: string };

export async function runCurriculumAdminAction(tenantId: string, input: CurriculumAdminAction) {
  const prisma = getPrismaClient();
  switch (input.action) {
    case "create-chapter": {
      const name = input.name?.trim();
      if (!name) throw new CurriculumAdminError("Chapter name is required");
      await requireSubject(tenantId, input.subjectId);
      const count = await prisma.seniorsChapter.count({
        where: { tenantId, subjectId: input.subjectId },
      });
      const number = Number.isFinite(input.number) ? Number(input.number) : count + 1;
      const chapter = await prisma.seniorsChapter.create({
        data: { tenantId, subjectId: input.subjectId, name, number, sortOrder: number },
      });
      return { chapter: { id: chapter.id, number: chapter.number, name: chapter.name, topics: [] } };
    }
    case "update-chapter": {
      await requireChapter(tenantId, input.chapterId);
      const name = input.name?.trim();
      const chapter = await prisma.seniorsChapter.update({
        where: { id: input.chapterId },
        data: {
          ...(name ? { name } : {}),
          ...(Number.isFinite(input.number)
            ? { number: Number(input.number), sortOrder: Number(input.number) }
            : {}),
        },
      });
      return { chapter: { id: chapter.id, number: chapter.number, name: chapter.name } };
    }
    case "delete-chapter": {
      await requireChapter(tenantId, input.chapterId);
      await prisma.seniorsChapter.delete({ where: { id: input.chapterId } });
      return {};
    }
    case "create-topic": {
      const title = input.title?.trim();
      if (!title) throw new CurriculumAdminError("Topic title is required");
      const chapter = await requireChapter(tenantId, input.chapterId);
      const topic = await createCurriculumTopic(tenantId, {
        subjectId: chapter.subjectId,
        chapterId: chapter.id,
        title,
        number: input.number,
      });
      return {
        topic: {
          id: topic.id,
          slug: topic.slug,
          number: topic.number,
          title: topic.title,
          contentStatus: topic.contentStatus,
          published: false,
          contentCount: 0,
        },
      };
    }
    case "update-topic": {
      await requireTopic(tenantId, input.topicId);
      const title = input.title?.trim();
      const topic = await prisma.seniorsTopic.update({
        where: { id: input.topicId },
        data: {
          ...(title ? { title } : {}),
          ...(typeof input.number === "string" ? { number: input.number.trim() } : {}),
        },
      });
      return { topic: { id: topic.id, title: topic.title, number: topic.number } };
    }
    case "delete-topic": {
      await requireTopic(tenantId, input.topicId);
      await prisma.seniorsTopic.delete({ where: { id: input.topicId } });
      return {};
    }
    default:
      throw new CurriculumAdminError("Unknown action");
  }
}
