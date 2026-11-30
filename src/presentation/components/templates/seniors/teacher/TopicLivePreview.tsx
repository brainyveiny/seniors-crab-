"use client";

import { useMemo } from "react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import type { SeniorsQuizQuestion } from "@/domain/seniors/types";
import type { TopicDiagramItem } from "@/domain/seniors/topic-diagrams";
import type { TopicTabId } from "@/presentation/components/templates/seniors/shared/seniors-nav";
import {
  StudentTopicPage,
  type TopicPageData,
} from "@/presentation/components/templates/seniors/student/StudentTopicPage";

export type LivePreviewOverview = {
  id: string;
  slug: string;
  number: string;
  title: string;
  subjectName: string;
  chapterName: string;
  chapterNumber: number;
  learningObjective: string;
  teacherExplanation: string;
  keywords: string[];
  diagramUrl: string;
  diagrams: TopicDiagramItem[];
  contentStatus: string;
  revisionChecklist: string[];
};

export type LivePreviewPayload = {
  contents: {
    id: string;
    title: string;
    body: string;
    contentType: string;
    fileUrl: string;
    uploadedByName: string;
    updatedAt: string;
  }[];
  quizzes: { id: string; title: string; questions: SeniorsQuizQuestion[] }[];
};

/**
 * Right-hand pane of the two-pane Topic Studio: renders the real student
 * topic workspace from the teacher's current (unsaved) overview edits and the
 * topic's saved blocks and quizzes, so changes show as they are typed.
 */
export function TopicLivePreview({
  ctx,
  overview,
  payload,
  tab,
}: {
  ctx: SiteContext;
  overview: LivePreviewOverview;
  payload: LivePreviewPayload;
  tab: TopicTabId;
}) {
  const topic = useMemo<TopicPageData>(() => {
    const quizzes = payload.quizzes.map((q) => ({
      id: q.id,
      title: q.title,
      questions: Array.isArray(q.questions) ? q.questions : [],
    }));
    return {
      id: overview.id,
      slug: overview.slug,
      number: overview.number,
      title: overview.title,
      subjectName: overview.subjectName,
      chapterName: overview.chapterName,
      chapterNumber: overview.chapterNumber,
      learningObjective: overview.learningObjective,
      teacherExplanation: overview.teacherExplanation,
      keywords: overview.keywords,
      revisionChecklist: overview.revisionChecklist,
      diagramUrl: overview.diagrams[0]?.url ?? overview.diagramUrl,
      diagrams: overview.diagrams,
      contentStatus: overview.contentStatus,
      contents: payload.contents.map((c) => ({
        id: c.id,
        contentType: c.contentType,
        title: c.title,
        body: c.body,
        fileUrl: c.fileUrl,
        uploadedByName: c.uploadedByName,
        updatedAt: new Date(c.updatedAt),
      })),
      homework: [],
      quizzes,
      quiz: quizzes[0] ?? null,
      prevSlug: null,
      nextSlug: null,
      prevTitle: null,
      nextTitle: null,
      topicPosition: 1,
      topicTotal: 1,
    };
  }, [overview, payload]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
          Live student preview
        </p>
        <span className="rounded-full bg-[#FDF2F2] px-2 py-0.5 text-[11px] font-medium text-[#C1121F]">
          Draft · not visible to students
        </span>
      </div>
      <div className="pointer-events-auto">
        <StudentTopicPage key={tab} ctx={ctx} topic={topic} mode="teacher-preview" initialTab={tab} />
      </div>
    </div>
  );
}
