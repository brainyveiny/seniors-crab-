export interface SchoolSetupCounts {
  activeAcademicYears: number;
  classes: number;
  subjects: number;
  teacherAssignments: number;
  students: number;
  linkedStudents: number;
  parents: number;
  timetableSlots: number;
  exams: number;
  draftResults: number;
  publishedResults: number;
  studentsWithCoreConsent: number;
}

export interface SchoolSetupStep {
  order: number;
  key:
    | "academic_year"
    | "classes"
    | "subjects"
    | "teacher_assignments"
    | "roster_import"
    | "timetable"
    | "exams"
    | "results_published"
    | "guardian_consent"
    | "reports_exports";
  title: string;
  labelKn: string;
  description: string;
  href: string;
  complete: boolean;
  countLabel: string;
  warning: string | null;
}

export interface SchoolSetupChecklist {
  steps: SchoolSetupStep[];
  completedCount: number;
  totalCount: number;
  percentComplete: number;
  nextStep: SchoolSetupStep | null;
  readyForParents: boolean;
  incompleteWarnings: string[];
}

export function buildSchoolSetupChecklist(counts: SchoolSetupCounts): SchoolSetupChecklist {
  const missingParentLinks = Math.max(0, counts.students - counts.linkedStudents);
  const missingCoreConsent = Math.max(0, counts.students - counts.studentsWithCoreConsent);

  const steps: SchoolSetupStep[] = [
    {
      order: 1,
      key: "academic_year",
      title: "Academic year",
      labelKn: "ಶೈಕ್ಷಣಿಕ ವರ್ಷ",
      description: "Set one active academic year so classes, homework, and exams stay organized.",
      href: "school-admin/curriculum",
      complete: counts.activeAcademicYears > 0,
      countLabel: `${counts.activeAcademicYears} active`,
      warning:
        counts.activeAcademicYears === 0
          ? "No active academic year yet. Create one before adding classes."
          : null,
    },
    {
      order: 2,
      key: "classes",
      title: "Classes & sections",
      labelKn: "ತರಗತಿಗಳು ಮತ್ತು ವಿಭಾಗಗಳು",
      description: "Create classes and sections (for example, Class 10 A, Class 10 B).",
      href: "school-admin/curriculum",
      complete: counts.classes > 0,
      countLabel: `${counts.classes} class(es)`,
      warning: counts.classes === 0 ? "No classes created yet." : null,
    },
    {
      order: 3,
      key: "subjects",
      title: "Subjects",
      labelKn: "ವಿಷಯಗಳು",
      description: "Add the subjects taught in each class.",
      href: "school-admin/curriculum",
      complete: counts.subjects > 0,
      countLabel: `${counts.subjects} subject(s)`,
      warning: counts.subjects === 0 ? "No subjects added to classes yet." : null,
    },
    {
      order: 4,
      key: "teacher_assignments",
      title: "Teacher assignments",
      labelKn: "ಶಿಕ್ಷಕರ ನಿಯೋಜನೆ",
      description: "Assign teachers to specific class and subject pairs (unassigned teachers see empty views).",
      href: "school-admin/roster-import",
      complete: counts.teacherAssignments > 0,
      countLabel: `${counts.teacherAssignments} assignment(s)`,
      warning:
        counts.teacherAssignments === 0
          ? "No teachers assigned to classes/subjects yet."
          : null,
    },
    {
      order: 5,
      key: "roster_import",
      title: "Student & guardian CSV import",
      labelKn: "ವಿದ್ಯಾರ್ಥಿ ಮತ್ತು ಪೋಷಕರ CSV ಆಮದು",
      description:
        "Preview and import teachers, students, and parents with per-row validation, duplicate skip, and parent-child linking.",
      href: "school-admin/roster-import",
      complete: counts.students > 0 && missingParentLinks === 0,
      countLabel: `${counts.students} student(s) · ${counts.linkedStudents} linked`,
      warning:
        counts.students === 0
          ? "No students imported yet."
          : missingParentLinks > 0
            ? `${missingParentLinks} student(s) have no linked parent/guardian account yet.`
            : null,
    },
    {
      order: 6,
      key: "timetable",
      title: "Timetable",
      labelKn: "ವೇಳಾಪಟ್ಟಿ",
      description: "Configure weekly period timings for each class.",
      href: "school-admin/timetable",
      complete: counts.timetableSlots > 0,
      countLabel: `${counts.timetableSlots} slot(s)`,
      warning: counts.timetableSlots === 0 ? "No timetable periods configured yet." : null,
    },
    {
      order: 7,
      key: "exams",
      title: "Assessment & exam setup",
      labelKn: "ಪರೀಕ್ಷೆಗಳ ಸಂರಚನೆ",
      description: "Schedule exams with target class, date, and max marks.",
      href: "school-admin/exam-results",
      complete: counts.exams > 0,
      countLabel: `${counts.exams} exam(s)`,
      warning: counts.exams === 0 ? "No exams created yet." : null,
    },
    {
      order: 8,
      key: "results_published",
      title: "Review, approve & publish results",
      labelKn: "ಫಲಿತಾಂಶ ಪರಿಶೀಲನೆ ಮತ್ತು ಪ್ರಕಟಣೆ",
      description: "Review draft marks entered by teachers, approve & publish (or unpublish if needed).",
      href: "school-admin/exam-results",
      complete: counts.publishedResults > 0 && counts.draftResults === 0,
      countLabel: `${counts.publishedResults} published · ${counts.draftResults} draft`,
      warning:
        counts.draftResults > 0
          ? `${counts.draftResults} draft result row(s) waiting for review/publish.`
          : counts.publishedResults === 0
            ? "No exam results published yet."
            : null,
    },
    {
      order: 9,
      key: "guardian_consent",
      title: "Guardian consent coverage",
      labelKn: "ಪೋಷಕರ ಸಮ್ಮತಿ ವ್ಯಾಪ್ತಿ",
      description:
        "Verify core academic consent from linked guardians (or record signed paper forms with evidence reference).",
      href: "school-admin/consent",
      complete: counts.students > 0 && missingCoreConsent === 0,
      countLabel: `${counts.studentsWithCoreConsent}/${counts.students} covered`,
      warning:
        counts.students === 0
          ? "Add students before tracking guardian consent."
          : missingCoreConsent > 0
            ? `${missingCoreConsent} student(s) missing active core_academic guardian consent.`
            : null,
    },
    {
      order: 10,
      key: "reports_exports",
      title: "Reports & exports",
      labelKn: "ವರದಿಗಳು ಮತ್ತು ರಫ್ತು",
      description: "Check academic health metrics and export consent coverage CSV or student data JSON when requested.",
      href: "school-admin/health",
      complete:
        counts.students > 0 &&
        counts.publishedResults > 0 &&
        missingCoreConsent === 0,
      countLabel: "Ready for CSV / JSON / Print",
      warning:
        counts.students === 0 || counts.publishedResults === 0 || missingCoreConsent > 0
          ? "Complete earlier setup steps for full school reports and exports."
          : null,
    },
  ];

  const completedCount = steps.filter((s) => s.complete).length;
  const totalCount = steps.length;
  const percentComplete = Math.round((completedCount / totalCount) * 100);
  const nextStep = steps.find((s) => !s.complete) ?? null;
  const incompleteWarnings = steps.map((s) => s.warning).filter((w): w is string => Boolean(w));
  const readyForParents =
    counts.activeAcademicYears > 0 &&
    counts.classes > 0 &&
    counts.subjects > 0 &&
    counts.teacherAssignments > 0 &&
    counts.students > 0 &&
    missingParentLinks === 0 &&
    missingCoreConsent === 0;

  return {
    steps,
    completedCount,
    totalCount,
    percentComplete,
    nextStep,
    readyForParents,
    incompleteWarnings,
  };
}
