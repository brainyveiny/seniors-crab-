/**
 * CSV roster import (school admin): parsing + per-row validation. Pure (no
 * imports) so it is unit-tested in scripts/test-seniors-logic.mjs.
 *
 * Columns (header row required, any order, case-insensitive):
 *   role        student | teacher | parent
 *   fullName    (or "name")
 *   email
 *   phone       optional
 *   class       students: e.g. "Class 8 A" or "8 A"
 *   rollNumber  students, optional
 *   parentOf    parents: student emails (or full names) separated by ";"
 *   teaches     teachers, optional: "Class 8 A: Science; Class 9 A: Mathematics"
 *
 * SIS exports (one row per student) are also accepted: without a role column
 * every row is a student; "grade" + "section" columns form the class;
 * guardianName / guardianEmail / guardianPhone create a linked parent row.
 * Header aliases cover common SIS names (Student Name, Admission No, ...).
 */
export type RosterRole = "student" | "teacher" | "parent";

export const ROSTER_CSV_TEMPLATE = [
  "role,fullName,email,phone,class,rollNumber,parentOf,teaches",
  "teacher,Neha Kapoor,neha.kapoor@school.edu,9876500001,,,,Class 8 A: Science; Class 9 A: Science",
  "student,Aarav Shah,aarav.shah@school.edu,,Class 8 A,8A-031,,",
  "parent,Rohan Shah,rohan.shah@example.com,9876500002,,,aarav.shah@school.edu,",
].join("\n");

export type RosterClassRef = {
  id: string;
  label: string;
  subjects: { id: string; name: string }[];
};

export type RosterContext = {
  classes: RosterClassRef[];
  /** Existing parent accounts (lower-case email): re-runs link instead of failing. */
  existingParents?: { id: string; email: string }[];
  /** SIS sync re-runs: rows whose email already exists are skipped, not errors. */
  skipExisting?: boolean;
  /** Every email already used in this school (lower-case). */
  existingEmails: Set<string>;
  existingStudents: { id: string; email: string; fullName: string }[];
};

export type RosterRow = {
  line: number;
  role: RosterRole | "";
  fullName: string;
  email: string;
  phone: string;
  classLabel: string;
  rollNumber: string;
  parentOf: string[];
  teaches: string[];
  classId: string | null;
  /** Existing student ids (parents). */
  childStudentIds: string[];
  /** Student emails from the same file (parents), created first. */
  childEmailsInFile: string[];
  assignments: { classId: string; subjectId: string; label: string }[];
  /** Parent row whose email is an existing parent: link the children only. */
  existingParentId: string | null;
  /** Reason this row is skipped (already exists during an SIS sync). */
  skipped: string | null;
  errors: string[];
};

export type RosterParseResult = {
  rows: RosterRow[];
  headerErrors: string[];
  valid: number;
  invalid: number;
  skipped: number;
};

export const ROSTER_MAX_ROWS = 1000;

/** RFC 4180-style CSV parsing (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function normalizeClassLabel(label: string) {
  return label
    .toLowerCase()
    .replace(/\b(class|grade|std|standard)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

const HEADER_ALIASES: Record<string, keyof typeof COLUMN_KEYS> = {
  role: "role",
  type: "role",
  usertype: "role",
  fullname: "fullName",
  name: "fullName",
  studentname: "fullName",
  email: "email",
  emailaddress: "email",
  studentemail: "email",
  phone: "phone",
  mobile: "phone",
  studentphone: "phone",
  class: "class",
  classname: "class",
  classsection: "class",
  grade: "grade",
  standard: "grade",
  std: "grade",
  section: "section",
  division: "section",
  rollnumber: "rollNumber",
  roll: "rollNumber",
  rollno: "rollNumber",
  admissionno: "rollNumber",
  admissionnumber: "rollNumber",
  enrollmentno: "rollNumber",
  guardianname: "guardianName",
  parentname: "guardianName",
  fathername: "guardianName",
  guardianemail: "guardianEmail",
  parentemail: "guardianEmail",
  fatheremail: "guardianEmail",
  guardianphone: "guardianPhone",
  parentphone: "guardianPhone",
  fatherphone: "guardianPhone",
  guardianmobile: "guardianPhone",
  parentof: "parentOf",
  children: "parentOf",
  child: "parentOf",
  students: "parentOf",
  teaches: "teaches",
  assignments: "teaches",
  subjects: "teaches",
};
const COLUMN_KEYS = {
  role: true,
  fullName: true,
  email: true,
  phone: true,
  class: true,
  rollNumber: true,
  parentOf: true,
  teaches: true,
  grade: true,
  section: true,
  guardianName: true,
  guardianEmail: true,
  guardianPhone: true,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function splitList(value: string) {
  return value
    .split(/[;|]/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function parseRosterCsv(text: string, ctx: RosterContext): RosterParseResult {
  const table = parseCsv(text);
  const headerErrors: string[] = [];
  if (table.length === 0) {
    return { rows: [], headerErrors: ["The file is empty."], valid: 0, invalid: 0, skipped: 0 };
  }
  const header = table[0].map((h) => HEADER_ALIASES[h.toLowerCase().replace(/[^a-z]/g, "")] ?? null);
  // SIS export without a role column: every row is a student.
  const sisStudents = !header.includes("role") && (header.includes("class") || header.includes("grade"));
  for (const required of ["role", "fullName", "email"] as const) {
    if (required === "role" && sisStudents) continue;
    if (!header.includes(required)) headerErrors.push(`Missing required column "${required}".`);
  }
  const body = table.slice(1);
  if (body.length === 0) headerErrors.push("The file has no data rows.");
  if (body.length > ROSTER_MAX_ROWS) headerErrors.push(`Import at most ${ROSTER_MAX_ROWS} rows at a time.`);
  if (headerErrors.length) return { rows: [], headerErrors, valid: 0, invalid: 0, skipped: 0 };

  const classByKey = new Map(ctx.classes.map((c) => [normalizeClassLabel(c.label), c]));
  const studentByEmail = new Map(ctx.existingStudents.map((s) => [s.email.toLowerCase(), s]));
  const studentsByName = new Map<string, { id: string }[]>();
  for (const s of ctx.existingStudents) {
    const k = s.fullName.trim().toLowerCase();
    studentsByName.set(k, [...(studentsByName.get(k) ?? []), s]);
  }

  const get = (cells: string[], key: keyof typeof COLUMN_KEYS) => {
    const idx = header.indexOf(key);
    return idx >= 0 ? (cells[idx] ?? "").trim() : "";
  };

  const blank = (line: number) => ({
    classId: null,
    childStudentIds: [] as string[],
    childEmailsInFile: [] as string[],
    assignments: [] as RosterRow["assignments"],
    existingParentId: null,
    skipped: null,
  });
  const rows: RosterRow[] = [];
  const guardianRows = new Map<string, RosterRow>();
  body.forEach((cells, i) => {
    const line = i + 2;
    const roleRaw = (get(cells, "role") || (sisStudents ? "student" : "")).toLowerCase();
    const role = (["student", "teacher", "parent"].includes(roleRaw) ? roleRaw : "") as RosterRole | "";
    const classLabel =
      get(cells, "class") || [get(cells, "grade"), get(cells, "section")].filter(Boolean).join(" ");
    const email = get(cells, "email").toLowerCase();
    rows.push({
      ...blank(line),
      line,
      role,
      fullName: get(cells, "fullName").replace(/\s+/g, " "),
      email,
      phone: get(cells, "phone"),
      classLabel,
      rollNumber: get(cells, "rollNumber"),
      parentOf: splitList(get(cells, "parentOf")),
      teaches: splitList(get(cells, "teaches")),
      errors: roleRaw && !role ? [`Unknown role "${roleRaw}". Use student, teacher or parent.`] : !roleRaw ? ["Role is required."] : [],
    });
    // Guardian columns on a student row create (or extend) a linked parent row.
    const guardianEmail = get(cells, "guardianEmail").toLowerCase();
    if (role === "student" && guardianEmail && email) {
      const existing = guardianRows.get(guardianEmail);
      if (existing) {
        if (!existing.parentOf.includes(email)) existing.parentOf.push(email);
      } else {
        const g: RosterRow = {
          ...blank(line),
          line,
          role: "parent",
          fullName: get(cells, "guardianName").replace(/\s+/g, " "),
          email: guardianEmail,
          phone: get(cells, "guardianPhone"),
          classLabel: "",
          rollNumber: "",
          parentOf: [email],
          teaches: [],
          errors: [],
        };
        guardianRows.set(guardianEmail, g);
        rows.push(g);
      }
    }
  });

  const existingParentByEmail = new Map(
    (ctx.existingParents ?? []).map((p) => [p.email.toLowerCase(), p.id]),
  );
  const emailCount = new Map<string, number>();
  for (const r of rows) if (r.email) emailCount.set(r.email, (emailCount.get(r.email) ?? 0) + 1);
  const fileStudentEmails = new Set(rows.filter((r) => r.role === "student" && r.email).map((r) => r.email));

  for (const r of rows) {
    if (r.fullName.length < 2) r.errors.push("Full name is required.");
    if (!r.email) r.errors.push("Email is required.");
    else if (!EMAIL_RE.test(r.email)) r.errors.push(`"${r.email}" is not a valid email.`);
    else if (ctx.existingEmails.has(r.email)) {
      const parentId = r.role === "parent" ? existingParentByEmail.get(r.email) : undefined;
      if (parentId) r.existingParentId = parentId;
      else if (ctx.skipExisting) r.skipped = "Already has an account in this school.";
      else r.errors.push("This email already has an account in this school.");
    }
    else if ((emailCount.get(r.email) ?? 0) > 1) r.errors.push("This email appears more than once in the file.");
    if (r.phone && !/^[+\d][\d\s-]{6,17}$/.test(r.phone)) r.errors.push("Phone number looks invalid.");

    if (r.role === "student") {
      if (!r.classLabel) r.errors.push("Class is required for students.");
      else {
        const cls = classByKey.get(normalizeClassLabel(r.classLabel));
        if (cls) r.classId = cls.id;
        else r.errors.push(`Class "${r.classLabel}" was not found. Create it under Classes first.`);
      }
    }

    if (r.role === "parent") {
      if (r.parentOf.length === 0) r.errors.push("parentOf is required: the email of at least one student.");
      for (const token of r.parentOf) {
        const t = token.toLowerCase();
        const byEmail = studentByEmail.get(t);
        if (byEmail) {
          r.childStudentIds.push(byEmail.id);
          continue;
        }
        if (fileStudentEmails.has(t)) {
          r.childEmailsInFile.push(t);
          continue;
        }
        const byName = studentsByName.get(t) ?? [];
        if (byName.length === 1) r.childStudentIds.push(byName[0].id);
        else if (byName.length > 1) r.errors.push(`"${token}" matches several students. Use the student's email.`);
        else r.errors.push(`Student "${token}" was not found in this school or in the file.`);
      }
      r.childStudentIds = [...new Set(r.childStudentIds)];
      r.childEmailsInFile = [...new Set(r.childEmailsInFile)];
    }

    if (r.role === "teacher") {
      for (const item of r.teaches) {
        const [classPart, subjectPart] = item.split(":").map((p) => p?.trim() ?? "");
        const cls = classByKey.get(normalizeClassLabel(classPart));
        if (!cls || !subjectPart) {
          r.errors.push(`Could not read assignment "${item}". Use "Class 8 A: Science".`);
          continue;
        }
        const subject = cls.subjects.find((s) => s.name.toLowerCase() === subjectPart.toLowerCase());
        if (!subject) {
          r.errors.push(`Subject "${subjectPart}" is not set up for ${cls.label}.`);
          continue;
        }
        r.assignments.push({ classId: cls.id, subjectId: subject.id, label: `${cls.label}: ${subject.name}` });
      }
    }
  }

  // A parent linked only to file students whose rows are invalid cannot be linked.
  const invalidStudentEmails = new Set(
    rows.filter((r) => r.role === "student" && r.errors.length > 0).map((r) => r.email),
  );
  for (const r of rows) {
    if (r.role !== "parent") continue;
    const broken = r.childEmailsInFile.filter((e) => invalidStudentEmails.has(e));
    if (broken.length) r.errors.push(`Fix the student row for ${broken.join(", ")} first.`);
  }

  // Skipped rows never block or count as errors.
  for (const r of rows) if (r.skipped) r.errors = [];
  const skipped = rows.filter((r) => r.skipped).length;
  const invalid = rows.filter((r) => r.errors.length > 0).length;
  return { rows, headerErrors, valid: rows.length - invalid - skipped, invalid, skipped };
}
