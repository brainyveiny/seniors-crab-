/**
 * Teacher observations: short qualitative notes (strength / gap / note) a
 * teacher writes about a student. Scoping rules (server-enforced):
 *  - a teacher can only write for, list, or delete notes about students who
 *    are in a class the teacher is assigned to (SeniorsTeacherAssignment);
 *  - a teacher can only delete their own notes;
 *  - parents read notes only for students linked to them (SeniorsParentChild).
 * Every query is filtered by tenantId.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  FeatureNotSetUpError,
  orFallbackIfMissing,
  withOptionalTable,
} from "@/infrastructure/seniors/seniors-optional-table";

export const OBSERVATION_KINDS = ["strength", "gap", "note"] as const;
export type ObservationKind = (typeof OBSERVATION_KINDS)[number];
export const OBSERVATION_MAX_LENGTH = 1200;

const TABLE = ["SeniorsTeacherObservation"];
const FEATURE = "Teacher observations";

export type ObservationDto = {
  id: string;
  studentId: string;
  teacherId: string;
  teacherName: string;
  subjectName: string;
  kind: ObservationKind;
  body: string;
  createdAt: string;
};

export class ObservationInputError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "ObservationInputError";
  }
}

export function isObservationKind(value: unknown): value is ObservationKind {
  return typeof value === "string" && (OBSERVATION_KINDS as readonly string[]).includes(value);
}

function toDto(row: {
  id: string;
  studentId: string;
  teacherId: string;
  teacherName: string;
  subjectName: string;
  kind: string;
  body: string;
  createdAt: Date;
}): ObservationDto {
  return {
    id: row.id,
    studentId: row.studentId,
    teacherId: row.teacherId,
    teacherName: row.teacherName,
    subjectName: row.subjectName,
    kind: isObservationKind(row.kind) ? row.kind : "note",
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  };
}

export type TeacherObservationRoster = {
  classes: { id: string; label: string; subjects: string[] }[];
  students: { id: string; name: string; classId: string; rollNumber: string }[];
};

/** Classes, subjects and students a teacher may write observations for. */
export async function loadTeacherObservationRoster(
  tenantId: string,
  teacherId: string,
): Promise<TeacherObservationRoster> {
  const prisma = getPrismaClient();
  const assignments = await prisma.seniorsTeacherAssignment.findMany({
    where: { tenantId, teacherId },
    include: { class: true, subject: { select: { name: true } } },
  });
  const classMap = new Map<string, { id: string; label: string; subjects: Set<string>; sort: number }>();
  for (const a of assignments) {
    const entry =
      classMap.get(a.classId) ??
      {
        id: a.classId,
        label: [a.class.name, a.class.section].filter(Boolean).join(" "),
        subjects: new Set<string>(),
        sort: a.class.sortOrder,
      };
    entry.subjects.add(a.subject.name);
    classMap.set(a.classId, entry);
  }
  const classIds = [...classMap.keys()];
  const profiles = classIds.length
    ? await prisma.seniorsStudentProfile.findMany({
        where: { tenantId, classId: { in: classIds } },
        include: { student: { select: { fullName: true } } },
      })
    : [];
  return {
    classes: [...classMap.values()]
      .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label))
      .map((c) => ({ id: c.id, label: c.label, subjects: [...c.subjects].sort() })),
    students: profiles
      .map((p) => ({
        id: p.studentId,
        name: p.student.fullName,
        classId: p.classId,
        rollNumber: p.rollNumber,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

async function teacherCanSeeStudent(tenantId: string, teacherId: string, studentId: string) {
  const prisma = getPrismaClient();
  const profile = await prisma.seniorsStudentProfile.findFirst({
    where: { tenantId, studentId },
    select: { classId: true },
  });
  if (!profile) return null;
  const assignment = await prisma.seniorsTeacherAssignment.findFirst({
    where: { tenantId, teacherId, classId: profile.classId },
    select: { id: true },
  });
  return assignment ? profile.classId : null;
}

/** Observations written about students in the teacher's classes (newest first). */
export async function listTeacherObservations(
  tenantId: string,
  teacherId: string,
  studentIds: string[],
): Promise<ObservationDto[]> {
  if (studentIds.length === 0) return [];
  return withOptionalTable(FEATURE, TABLE, async () => {
    const rows = await getPrismaClient().seniorsTeacherObservation.findMany({
      where: { tenantId, studentId: { in: studentIds } },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return rows.map(toDto);
  });
}

export async function createTeacherObservation(
  tenantId: string,
  teacher: { id: string; name: string },
  input: { studentId?: unknown; kind?: unknown; body?: unknown; subjectName?: unknown },
): Promise<ObservationDto> {
  const studentId = typeof input.studentId === "string" ? input.studentId.trim() : "";
  const body = typeof input.body === "string" ? input.body.trim() : "";
  const subjectName = typeof input.subjectName === "string" ? input.subjectName.trim().slice(0, 80) : "";
  const kind: ObservationKind = isObservationKind(input.kind) ? input.kind : "note";
  if (!studentId) throw new ObservationInputError("Choose a student.");
  if (!body) throw new ObservationInputError("Write a short observation.");
  if (body.length > OBSERVATION_MAX_LENGTH) {
    throw new ObservationInputError(`Keep observations under ${OBSERVATION_MAX_LENGTH} characters.`);
  }
  const classId = await teacherCanSeeStudent(tenantId, teacher.id, studentId);
  if (!classId) {
    throw new ObservationInputError("You can only write observations for students in your classes.", 403);
  }
  return withOptionalTable(FEATURE, TABLE, async () => {
    const row = await getPrismaClient().seniorsTeacherObservation.create({
      data: {
        tenantId,
        teacherId: teacher.id,
        teacherName: teacher.name,
        studentId,
        classId,
        subjectName,
        kind,
        body,
      },
    });
    return toDto(row);
  });
}

export async function deleteTeacherObservation(
  tenantId: string,
  teacherId: string,
  observationId: string,
): Promise<void> {
  await withOptionalTable(FEATURE, TABLE, async () => {
    const result = await getPrismaClient().seniorsTeacherObservation.deleteMany({
      where: { id: observationId, tenantId, teacherId },
    });
    if (result.count === 0) {
      throw new ObservationInputError("Observation not found or not yours.", 404);
    }
  });
}

/**
 * Observations for one child, for a parent. The parent-child link is checked
 * here as well as by the caller, so this can never return another family's
 * notes. Returns [] when the migration has not been applied yet.
 */
export async function listObservationsForParent(
  tenantId: string,
  parentId: string,
  studentId: string,
  limit = 12,
): Promise<ObservationDto[]> {
  const prisma = getPrismaClient();
  const link = await prisma.seniorsParentChild.findFirst({
    where: { tenantId, parentId, studentId },
    select: { id: true },
  });
  if (!link) return [];
  return orFallbackIfMissing(TABLE, [] as ObservationDto[], async () => {
    const rows = await prisma.seniorsTeacherObservation.findMany({
      where: { tenantId, studentId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map(toDto);
  });
}

export { FeatureNotSetUpError };
