/**
 * School admin CSV roster import: preview (validate every row against this
 * school) and import (create teachers, then students, then parents linked to
 * their children). No passwords are set: each new account gets a single-use
 * activation link.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  createSchoolUser,
  setTeacherAssignments,
} from "@/infrastructure/seniors/seniors-mutations";
import { createSeniorsActivationLink } from "@/infrastructure/seniors/seniors-invitations";
import { parseRosterCsv, type RosterContext, type RosterRow } from "@/shared/lib/roster-csv";

async function loadRosterContext(tenantId: string, skipExisting = false): Promise<RosterContext> {
  const prisma = getPrismaClient();
  const [classes, users] = await Promise.all([
    prisma.seniorsClass.findMany({
      where: { tenantId },
      include: { subjects: { select: { id: true, name: true } } },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.platformUser.findMany({
      where: { tenantId },
      select: { id: true, email: true, fullName: true, userType: true },
    }),
  ]);
  return {
    classes: classes.map((c) => ({
      id: c.id,
      label: [c.name, c.section].filter(Boolean).join(" "),
      subjects: c.subjects,
    })),
    existingEmails: new Set(users.map((u) => u.email.toLowerCase())),
    existingStudents: users
      .filter((u) => u.userType === "student")
      .map((u) => ({ id: u.id, email: u.email, fullName: u.fullName })),
    existingParents: users
      .filter((u) => u.userType === "parent")
      .map((u) => ({ id: u.id, email: u.email.toLowerCase() })),
    skipExisting,
  };
}

export type RosterPreviewRow = Pick<
  RosterRow,
  "line" | "role" | "fullName" | "email" | "phone" | "classLabel" | "rollNumber" | "parentOf" | "errors" | "skipped"
> & { assignments: string[]; linkExistingParent: boolean };

function toPreview(r: RosterRow): RosterPreviewRow {
  return {
    line: r.line,
    role: r.role,
    fullName: r.fullName,
    email: r.email,
    phone: r.phone,
    classLabel: r.classLabel,
    rollNumber: r.rollNumber,
    parentOf: r.parentOf,
    errors: r.errors,
    skipped: r.skipped,
    linkExistingParent: Boolean(r.existingParentId),
    assignments: r.assignments.map((a) => a.label),
  };
}

export async function previewRosterImport(tenantId: string, csv: string, skipExisting = false) {
  const parsed = parseRosterCsv(csv, await loadRosterContext(tenantId, skipExisting));
  return {
    headerErrors: parsed.headerErrors,
    valid: parsed.valid,
    invalid: parsed.invalid,
    skipped: parsed.skipped,
    rows: parsed.rows.map(toPreview),
  };
}

export type RosterImportResult = {
  line: number;
  role: string;
  fullName: string;
  email: string;
  ok: boolean;
  error?: string;
  inviteUrl?: string;
  note?: string;
};

/** Imports only the valid rows; invalid rows are reported and skipped. */
export async function runRosterImport(
  tenantId: string,
  csv: string,
  origin: string,
  skipExisting = false,
) {
  const parsed = parseRosterCsv(csv, await loadRosterContext(tenantId, skipExisting));
  if (parsed.headerErrors.length) {
    return { headerErrors: parsed.headerErrors, created: 0, linked: 0, skipped: 0, failed: 0, results: [] };
  }
  const order = { teacher: 0, student: 1, parent: 2, "": 3 } as const;
  const valid = parsed.rows
    .filter((r) => r.errors.length === 0 && !r.skipped)
    .sort((a, b) => order[a.role] - order[b.role] || a.line - b.line);
  const createdStudentIds = new Map<string, string>();
  const results: RosterImportResult[] = [];

  for (const r of valid) {
    const base = { line: r.line, role: r.role, fullName: r.fullName, email: r.email };
    try {
      const childStudentIds =
        r.role === "parent"
          ? [
              ...r.childStudentIds,
              ...r.childEmailsInFile
                .map((e) => createdStudentIds.get(e))
                .filter((id): id is string => Boolean(id)),
            ]
          : undefined;
      if (r.role === "parent" && (!childStudentIds || childStudentIds.length === 0)) {
        throw new Error("None of this parent's students could be created.");
      }
      if (r.existingParentId && childStudentIds) {
        const prisma = getPrismaClient();
        const current = await prisma.seniorsParentChild.findMany({
          where: { tenantId, parentId: r.existingParentId },
          select: { studentId: true },
        });
        const missing = childStudentIds.filter((id) => !current.some((c) => c.studentId === id));
        if (missing.length) {
          await prisma.seniorsParentChild.createMany({
            data: missing.map((studentId) => ({ tenantId, parentId: r.existingParentId!, studentId })),
            skipDuplicates: true,
          });
        }
        results.push({
          ...base,
          ok: true,
          note: missing.length
            ? `Existing parent: linked ${missing.length} more child${missing.length === 1 ? "" : "ren"}.`
            : "Existing parent: already linked.",
        });
        continue;
      }
      const user = await createSchoolUser(tenantId, {
        fullName: r.fullName,
        email: r.email,
        userType: r.role as "student" | "teacher" | "parent",
        phone: r.phone,
        classId: r.classId ?? undefined,
        rollNumber: r.rollNumber,
        childStudentIds,
      });
      if (r.role === "student") createdStudentIds.set(r.email, user.id);
      if (r.role === "teacher" && r.assignments.length) {
        await setTeacherAssignments(
          tenantId,
          user.id,
          r.assignments.map(({ classId, subjectId }) => ({ classId, subjectId })),
        );
      }
      const invite = await createSeniorsActivationLink(tenantId, user.id, origin);
      results.push({ ...base, ok: true, inviteUrl: invite.url });
    } catch (error) {
      results.push({ ...base, ok: false, error: error instanceof Error ? error.message : "Failed" });
    }
  }

  for (const r of parsed.rows.filter((row) => row.skipped)) {
    results.push({
      line: r.line,
      role: r.role,
      fullName: r.fullName,
      email: r.email,
      ok: false,
      error: `Skipped: ${r.skipped}`,
    });
  }
  for (const r of parsed.rows.filter((row) => row.errors.length > 0)) {
    results.push({
      line: r.line,
      role: r.role,
      fullName: r.fullName,
      email: r.email,
      ok: false,
      error: `Skipped: ${r.errors.join(" ")}`,
    });
  }
  results.sort((a, b) => a.line - b.line);
  const ok = results.filter((r) => r.ok);
  const created = ok.filter((r) => r.inviteUrl).length;
  return {
    headerErrors: [],
    created,
    linked: ok.length - created,
    skipped: parsed.invalid + parsed.skipped,
    failed: results.length - ok.length - parsed.invalid - parsed.skipped,
    results,
  };
}
