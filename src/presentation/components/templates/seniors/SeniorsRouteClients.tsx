"use client";

import Link from "next/link";
import type { StudentProgressReport } from "@/domain/seniors/student-progress";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import type {
  SeniorsStudentDashboardData,
  SeniorsStudentHomeDetailsData,
  SeniorsStudentHomeEssentialsData,
} from "@/domain/seniors/types";
import { useSeniorsCachedJson } from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import type {
  SeniorsSubjectSummary,
  SeniorsHomeworkItem,
  SeniorsExamItem,
  StudentPracticeTopic,
} from "@/domain/seniors/types";
import {
  StudentLearnPage,
  type StudentLearnMeta,
} from "@/presentation/components/templates/seniors/student/StudentLearnPage";
import {
  StudentTopicPage,
  type TopicPageData,
} from "@/presentation/components/templates/seniors/student/StudentTopicPage";
import { StudentHomePage } from "@/presentation/components/templates/seniors/student/StudentHomePage";
import { StudentExamPrepPage } from "@/presentation/components/templates/seniors/student/StudentExamPrepPage";
import { StudentSchoolPage } from "@/presentation/components/templates/seniors/student/StudentSchoolPage";
import { StudentProgressPage } from "@/presentation/components/templates/seniors/student/StudentProgressPage";
import { SeniorsCard, SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { formatDate } from "@/shared/lib/format-date";

function hasEmbeddedHomeDetails(
  data: SeniorsStudentHomeEssentialsData | SeniorsStudentDashboardData | null,
): data is SeniorsStudentDashboardData {
  return Boolean(data && "timetable" in data && "announcements" in data);
}

export function StudentHomeClient({
  data,
  renderedAt,
}: {
  data: SeniorsStudentHomeEssentialsData | SeniorsStudentDashboardData | null;
  renderedAt: number;
}) {
  const ctx = useSeniorsSite();
  const embedded = hasEmbeddedHomeDetails(data) ? data : null;
  const detailsUrl =
    data && !embedded && ctx.tenant
      ? `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/student/page?view=home-details`
      : null;
  const { data: fetchedDetails, loading: detailsLoading, error: detailsError } =
    useSeniorsCachedJson<SeniorsStudentHomeDetailsData>(detailsUrl);

  if (!data) {
    return (
      <SeniorsEmptyState
        title="School not configured yet"
        description="Your school administrator is setting up content. Please check back soon."
      />
    );
  }
  const details = embedded ?? fetchedDetails ?? null;
  return (
    <StudentHomePage
      ctx={ctx}
      data={data}
      renderedAt={renderedAt}
      details={details}
      detailsLoading={!embedded && detailsLoading && !fetchedDetails}
      detailsUnavailable={Boolean(!embedded && detailsError && !fetchedDetails)}
    />
  );
}

export function StudentLearnClient({
  subjects,
  student,
}: {
  subjects: SeniorsSubjectSummary[];
  student: StudentLearnMeta;
}) {
  const ctx = useSeniorsSite();
  return <StudentLearnPage ctx={ctx} subjects={subjects} student={student} />;
}

export function StudentTopicClient({ topic }: { topic: TopicPageData }) {
  const ctx = useSeniorsSite();
  return <StudentTopicPage ctx={ctx} topic={topic} />;
}

export function StudentHomeworkClient({
  items,
}: {
  items: SeniorsHomeworkItem[];
}) {
  const ctx = useSeniorsSite();
  return (
    <div className="space-y-3">
      {items.map((hw) => (
        <SeniorsCard key={hw.id}>
          <Link href={ctx.sitePath(`student/homework/${hw.id}`)} className="block">
            <p className="font-semibold">
              {hw.subjectName} -{hw.title}
            </p>
            <p className="text-sm text-[#6B7280]">{hw.chapterName}</p>
            <p className="mt-1 text-xs text-[#DC2626]">
              Due {formatDate(hw.dueAt)} • {hw.questionCount} questions
            </p>
          </Link>
        </SeniorsCard>
      ))}
    </div>
  );
}

export function StudentExamPrepClient({
  exams,
  weakTopics = [],
  needsPracticeTopics = [],
  continueLearningTopics = [],
  practiceTopics = [],
  subjects = [],
  recentPapers = [],
  totalPapersCount = 0,
  papersHref,
  mockHref,
  continueLearningHref,
}: {
  exams: SeniorsExamItem[];
  weakTopics?: StudentPracticeTopic[];
  needsPracticeTopics?: StudentPracticeTopic[];
  continueLearningTopics?: StudentPracticeTopic[];
  practiceTopics?: StudentPracticeTopic[];
  subjects?: {
    id: string;
    name: string;
    chapterCount: number;
    topicCount: number;
    completedCount: number;
    progressPercent: number;
    firstTopicSlug: string | null;
  }[];
  recentPapers?: {
    id: string;
    title: string;
    subjectName: string;
    chapterName: string;
    publishedAt: Date | string | null;
    fileUrl?: string | null;
  }[];
  totalPapersCount?: number;
  papersHref?: string;
  mockHref?: string;
  continueLearningHref?: string;
}) {
  const ctx = useSeniorsSite();
  return (
    <StudentExamPrepPage
      ctx={ctx}
      exams={exams}
      weakTopics={weakTopics}
      needsPracticeTopics={needsPracticeTopics}
      continueLearningTopics={continueLearningTopics}
      practiceTopics={practiceTopics}
      subjects={subjects}
      recentPapers={recentPapers}
      totalPapersCount={totalPapersCount}
      papersHref={papersHref}
      mockHref={mockHref}
      continueLearningHref={continueLearningHref}
    />
  );
}

export function StudentSchoolClient({
  announcements,
}: {
  announcements: {
    id: string;
    title: string;
    body: string;
    publishedAt: Date | string;
    source?: "school" | "teacher";
    authorName?: string;
  }[];
}) {
  return <StudentSchoolPage announcements={announcements} />;
}

export function StudentProgressClient({ subjects, report }: {
  subjects: SeniorsSubjectSummary[];
  report: StudentProgressReport;
}) {
  const ctx = useSeniorsSite();
  return <StudentProgressPage ctx={ctx} subjects={subjects} report={report} />;
}

export function StudentSearchClient({
  initialQuery,
  results,
}: {
  initialQuery: string;
  results: {
    type: string;
    id: string;
    title: string;
    subtitle: string;
    href: string;
  }[];
}) {
  const ctx = useSeniorsSite();
  return (
    <>
      <form method="get" className="mb-4">
        <input
          name="q"
          defaultValue={initialQuery}
          placeholder="Search subjects, topics, notes..."
          className="w-full rounded-lg border border-[#E5E7EB] px-4 py-2 text-sm"
        />
      </form>
      <ul className="space-y-2">
        {results.map((r) => (
          <li key={r.id}>
            <Link
              href={ctx.sitePath(r.href)}
              className="block rounded-lg border border-[#E5E7EB] bg-white p-3 hover:bg-[#F9FAFB]"
            >
              <p className="font-medium">{r.title}</p>
              <p className="text-xs text-[#6B7280]">{r.subtitle}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
