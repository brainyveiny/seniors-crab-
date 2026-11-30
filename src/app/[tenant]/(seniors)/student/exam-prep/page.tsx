"use client";

export const dynamic = "force-dynamic";

import { useParams } from "next/navigation";
import { StudentExamPrepClient } from "@/presentation/components/templates/seniors/SeniorsRouteClients";
import type { SeniorsExamItem, StudentPracticeTopic } from "@/domain/seniors/types";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  SeniorsPortalLoadingGate,
  useSeniorsCachedJson,
} from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";

type ExamPrepPayload = {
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
};

export default function StudentExamPrepPage() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant =
    (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;
  const url = tenant
    ? `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/page?view=exam-prep`
    : null;
  const { data, loading, error } = useSeniorsCachedJson<ExamPrepPayload>(url);

  return (
    <SeniorsPortalLoadingGate loading={loading} hasData={Boolean(data)} error={error}>
      {data ? (
        <StudentExamPrepClient
          exams={data.exams}
          weakTopics={data.weakTopics}
          needsPracticeTopics={data.needsPracticeTopics}
          continueLearningTopics={data.continueLearningTopics}
          practiceTopics={data.practiceTopics}
          subjects={data.subjects}
          recentPapers={data.recentPapers}
          totalPapersCount={data.totalPapersCount}
          papersHref={data.papersHref}
          mockHref={data.mockHref}
          continueLearningHref={data.continueLearningHref}
        />
      ) : null}
    </SeniorsPortalLoadingGate>
  );
}
