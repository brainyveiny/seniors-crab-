export type SeniorsContentStatus = "complete" | "in_progress" | "missing";

export type SeniorsContentType =
  | "notes"
  | "worksheet"
  | "practice_question"
  | "model_answer"
  | "revision_note"
  | "previous_paper";

export type SeniorsUserRole =
  | "student"
  | "parent"
  | "teacher"
  | "school-admin";

export type ContinueLearningType =
  | "overdue-homework"
  | "exam-revision"
  | "resume-topic"
  | "next-topic";

export interface ContinueLearningCard {
  type: ContinueLearningType;
  title: string;
  subtitle: string;
  meta: string;
  ctaLabel: string;
  href: string;
}

export interface SeniorsQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  diagramUrl?: string;
}

export type AssignmentCorrectionMark = { kind: "pen" | "tick" | "cross" | "comment"; points: [number, number][]; text?: string };
export type AssignmentCorrectionPage = { attachmentIndex: number; marks: AssignmentCorrectionMark[] };

export interface SeniorsHomeworkItem {
  id: string;
  title: string;
  subjectName: string;
  chapterName: string;
  dueAt: Date;
  questionCount: number;
  maxMarks?: number | null;
  status: "overdue" | "due_today" | "due_soon" | "pending";
  submissionStatus?: "pending" | "submitted" | "graded";
  answerText?: string;
  score?: number | null;
  feedback?: string;
  gradedAt?: Date | string | null;
  hasDraft?: boolean;
  attachmentUrls?: string[];
}

export type SeniorsExamStatus = "scheduled" | "postponed" | "cancelled";
export type SeniorsDerivedExamStatus = SeniorsExamStatus | "completed";

export function deriveExamStatus(exam: {
  examAt: Date | string;
  status?: string | null;
}): SeniorsDerivedExamStatus {
  const explicit = (exam.status ?? "scheduled").toLowerCase();
  if (explicit === "cancelled") return "cancelled";
  if (explicit === "postponed") return "postponed";
  const date = new Date(exam.examAt);
  if (!Number.isNaN(date.getTime()) && date.getTime() < Date.now()) {
    return "completed";
  }
  return "scheduled";
}

export interface SeniorsExamItem {
  id: string;
  title: string;
  subjectName: string;
  examAt: Date;
  daysLeft: number;
  durationMinutes?: number | null;
  totalMarks?: number | null;
  passingMarks?: number | null;
  instructions?: string | null;
  status?: SeniorsExamStatus;
  topicIds?: string[];
}

export type StudentSyllabusTopicPrepStatus =
  | "not_started"
  | "in_progress"
  | "quiz_attempted"
  | "needs_review";

export interface StudentExamBriefTopic {
  id: string;
  slug: string;
  number: string;
  title: string;
  chapterName: string;
  chapterNumber?: number;
  subjectName: string;
  progressPercent: number;
  hasQuiz: boolean;
  lastQuizPercent: number | null;
  prepStatus: StudentSyllabusTopicPrepStatus;
  prepStatusLabel: string;
}

export interface StudentExamBriefChapterGroup {
  chapterId: string;
  chapterName: string;
  chapterNumber?: number;
  topics: StudentExamBriefTopic[];
}

export interface StudentExamBriefSubjectGroup {
  subjectId: string;
  subjectName: string;
  chapters: StudentExamBriefChapterGroup[];
}

export interface StudentExamBriefData {
  id: string;
  title: string;
  subjectName: string;
  examAt: Date | string;
  daysLeft: number;
  className?: string | null;
  durationMinutes?: number | null;
  totalMarks?: number | null;
  passingMarks?: number | null;
  instructions?: string | null;
  status: SeniorsDerivedExamStatus;
  explicitStatus: SeniorsExamStatus;
  summary: {
    totalTopics: number;
    notStartedCount: number;
    inProgressCount: number;
    quizAttemptedCount: number;
    needsReviewCount: number;
  };
  syllabusGroups: StudentExamBriefSubjectGroup[];
}

export interface StudentPracticeTopic {
  id: string;
  slug: string;
  title: string;
  number: string;
  subjectName: string;
  chapterName: string;
  progressPercent: number;
  hasQuiz: boolean;
  lastQuizPercent: number | null;
  reason: string;
  suggested: boolean;
  category?: "weak" | "needs_practice" | "continue_learning";
}

export interface SeniorsTopicSummary {
  id: string;
  slug: string;
  number: string;
  title: string;
  contentStatus: SeniorsContentStatus;
  progressPercent: number;
  hasNotes: boolean;
  isStarred?: boolean;
  lastVisitedAt?: string | null;
}

export interface SeniorsChapterSummary {
  id: string;
  number: number;
  name: string;
  topicCount: number;
  completedCount: number;
  topics: SeniorsTopicSummary[];
}

export interface SeniorsSubjectSummary {
  id: string;
  name: string;
  chapters: SeniorsChapterSummary[];
}

export interface SeniorsTimetablePeriod {
  id: string;
  dayOfWeek: number;
  periodIndex: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string;
  room: string;
  isBreak: boolean;
  note?: string;
  liveUrl?: string;
  isLiveActive?: boolean;
  recordingUrl?: string;
}

export interface SeniorsStudentTimetableData {
  className: string;
  /** Official class timetable set by the school */
  schoolPeriods: SeniorsTimetablePeriod[];
  /** Student's own custom timetable */
  personalPeriods: SeniorsTimetablePeriod[];
  /** @deprecated use schoolPeriods -kept for older cached payloads */
  periods?: SeniorsTimetablePeriod[];
  subjectOptions: string[];
  todayDayOfWeek: number;
}

/** Home cards never need private submission bodies or attachments. */
export type SeniorsHomeHomeworkItem = Pick<SeniorsHomeworkItem,
  "id" | "title" | "subjectName" | "chapterName" | "dueAt" | "questionCount" | "status" | "score" | "feedback"
>;

export interface SeniorsStudentHomeEssentialsData {
  studentName: string;
  className: string;
  schoolName: string;
  continueLearning: ContinueLearningCard;
  homeworkDue: SeniorsHomeHomeworkItem[];
  homeworkReturned: SeniorsHomeHomeworkItem[];
  upcomingExams: SeniorsExamItem[];
  progressSummary: {
    percent: number;
    topicsCompleted: number;
    topicsTotal: number;
    testAverage: number;
  };
}

export interface SeniorsStudentHomeDetailsData {
  announcements: { id: string; title: string; body: string; publishedAt: Date }[];
  teacherUpdates: {
    id: string;
    title: string;
    body: string;
    teacherName: string;
    publishedAt: Date;
  }[];
  timetable: SeniorsStudentTimetableData;
}

export interface SeniorsStudentDashboardData
  extends SeniorsStudentHomeEssentialsData,
    SeniorsStudentHomeDetailsData {}

export interface SeniorsSearchResult {
  type: "subject" | "chapter" | "topic" | "content" | "announcement";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

// ─────────────────────────────────────────────────────────────
// Previous Papers Library Types
// ─────────────────────────────────────────────────────────────

export type PreviousPaperFormat =
  | "pdf"
  | "html"
  | "markdown"
  | "text"
  | "document"
  | "unavailable";

export interface StudentPreviousPaperItem {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterName: string;
  chapterNumber?: number;
  topicId: string;
  topicTitle: string;
  topicNumber?: string;
  topicSlug: string;
  format: PreviousPaperFormat;
  formatLabel: string;
  fileUrl?: string;
  hasContent: boolean;
  publishedAt?: Date | string | null;
}

export interface StudentPreviousPaperDetail extends StudentPreviousPaperItem {
  body: string;
  bodyFormat: string;
  uploadedByName?: string;
}

export interface StudentPreviousPapersData {
  papers: StudentPreviousPaperItem[];
  subjects: { id: string; name: string }[];
  chapters: { id: string; name: string; number?: number; subjectId: string }[];
  totalCount: number;
}

export function detectPaperFormat(
  fileUrl?: string | null,
  body?: string | null,
  bodyFormat?: string | null,
): {
  format: PreviousPaperFormat;
  formatLabel: string;
} {
  const trimmedUrl = fileUrl?.trim() ?? "";
  const trimmedBody = body?.trim() ?? "";

  if (trimmedUrl) {
    const lower = trimmedUrl.toLowerCase();
    if (lower.endsWith(".pdf") || lower.includes(".pdf?") || lower.includes("application/pdf")) {
      return { format: "pdf", formatLabel: "PDF Document" };
    }
    if (/\.(jpg|jpeg|png|webp|gif|svg)(\?.*)?$/i.test(trimmedUrl)) {
      return { format: "document", formatLabel: "Image scan" };
    }
    if (lower.startsWith("http://") || lower.startsWith("https://")) {
      return { format: "document", formatLabel: "Document URL" };
    }
  }

  if (trimmedBody) {
    const looksHtml = /<[a-z][\s\S]*>/i.test(trimmedBody);
    if (bodyFormat === "markdown" || (!looksHtml && /^[#*-]\s+/m.test(trimmedBody))) {
      return { format: "markdown", formatLabel: "Markdown" };
    }
    if (bodyFormat === "html" || looksHtml) {
      return { format: "html", formatLabel: "Formatted Paper" };
    }
    return { format: "text", formatLabel: "Text Paper" };
  }

  return { format: "unavailable", formatLabel: "Content unavailable" };
}

