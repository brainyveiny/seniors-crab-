export type ExamResultStatus = "draft" | "published";

export const STRUCTURED_EXAM_REMARKS = [
  "Strong concept clarity",
  "Consistent effort",
  "Practice numericals",
  "Needs revision",
  "Absent — retest needed",
] as const;

export function computeExamGrade(marksObtained: number, maxMarks: number, isAbsent = false): string {
  if (isAbsent) return "AB";
  if (!Number.isFinite(marksObtained) || !Number.isFinite(maxMarks) || maxMarks <= 0) {
    return "";
  }
  const pct = (marksObtained / maxMarks) * 100;
  if (pct >= 91) return "A1";
  if (pct >= 81) return "A2";
  if (pct >= 71) return "B1";
  if (pct >= 61) return "B2";
  if (pct >= 51) return "C1";
  if (pct >= 41) return "C2";
  if (pct >= 33) return "D";
  return "E";
}

export function roundPercent(obtained: number, max: number): number {
  if (!Number.isFinite(obtained) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.round((obtained / max) * 1000) / 10;
}

export function validateExamResultEntry(raw: unknown):
  | {
      ok: true;
      studentId: string;
      marksObtained: number;
      maxMarks: number;
      isAbsent: boolean;
      grade: string;
      remarks: string;
      expectedVersion?: number;
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid entry" };
  }
  const entry = raw as Record<string, unknown>;
  const studentId = typeof entry.studentId === "string" ? entry.studentId.trim() : "";
  if (!studentId) return { ok: false, error: "studentId is required" };

  const isAbsent = entry.isAbsent === true;
  const maxMarks = Number(entry.maxMarks);
  if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) {
    return { ok: false, error: "maxMarks must be a number between 1 and 1000" };
  }

  let marksObtained = 0;
  if (!isAbsent) {
    marksObtained = Number(entry.marksObtained);
    if (!Number.isFinite(marksObtained) || marksObtained < 0 || marksObtained > maxMarks) {
      return {
        ok: false,
        error: `Marks must be between 0 and ${maxMarks}`,
      };
    }
  }

  const remarksRaw = typeof entry.remarks === "string" ? entry.remarks.trim() : "";
  if (remarksRaw.length > 500) {
    return { ok: false, error: "Remarks must be 500 characters or fewer" };
  }

  const rawGrade = typeof entry.grade === "string" ? entry.grade.trim().slice(0, 8) : "";
  const grade = isAbsent ? "AB" : rawGrade || computeExamGrade(marksObtained, maxMarks, false);

  let expectedVersion: number | undefined;
  if (entry.expectedVersion !== undefined && entry.expectedVersion !== null) {
    const v = Number(entry.expectedVersion);
    if (!Number.isInteger(v) || v < 1) {
      return { ok: false, error: "expectedVersion must be a positive integer" };
    }
    expectedVersion = v;
  }

  return {
    ok: true,
    studentId,
    marksObtained: isAbsent ? 0 : Math.round(marksObtained * 100) / 100,
    maxMarks: Math.round(maxMarks * 100) / 100,
    isAbsent,
    grade,
    remarks: remarksRaw,
    expectedVersion,
  };
}

export interface ExamClassSummary {
  enteredCount: number;
  presentCount: number;
  absentCount: number;
  draftCount: number;
  publishedCount: number;
  averagePresent: number | null;
  highest: number | null;
  lowest: number | null;
}

/** Class-level summary excluding absent students from averages so AB is never treated as 0. */
export function summarizeExamClass(
  rows: Array<{ marksObtained: number; isAbsent?: boolean; status?: string }>,
): ExamClassSummary {
  const presentScores: number[] = [];
  let absentCount = 0;
  let draftCount = 0;
  let publishedCount = 0;

  for (const r of rows) {
    if (r.status === "published") publishedCount += 1;
    else if (r.status === "draft") draftCount += 1;

    if (r.isAbsent) {
      absentCount += 1;
    } else if (Number.isFinite(r.marksObtained)) {
      presentScores.push(r.marksObtained);
    }
  }

  const sum = presentScores.reduce((acc, v) => acc + v, 0);
  return {
    enteredCount: rows.length,
    presentCount: presentScores.length,
    absentCount,
    draftCount,
    publishedCount,
    averagePresent: presentScores.length > 0 ? Math.round((sum / presentScores.length) * 10) / 10 : null,
    highest: presentScores.length > 0 ? Math.max(...presentScores) : null,
    lowest: presentScores.length > 0 ? Math.min(...presentScores) : null,
  };
}

export interface AttendanceSummary {
  totalDays: number;
  present: number;
  absent: number;
  late: number;
  holiday: number;
  percentage: number;
}

export function summarizeAttendance(
  records: Array<{ status: string }>,
): AttendanceSummary {
  let present = 0;
  let absent = 0;
  let late = 0;
  let holiday = 0;
  for (const r of records) {
    if (r.status === "present") present += 1;
    else if (r.status === "absent") absent += 1;
    else if (r.status === "late") late += 1;
    else if (r.status === "holiday") holiday += 1;
  }
  const workingDays = present + absent + late;
  return {
    totalDays: workingDays,
    present,
    absent,
    late,
    holiday,
    percentage: workingDays > 0 ? roundPercent(present + late, workingDays) : 0,
  };
}
