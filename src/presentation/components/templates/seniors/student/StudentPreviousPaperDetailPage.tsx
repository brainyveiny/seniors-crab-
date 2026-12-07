"use client";

import { ArrowLeft, FileText, AlertTriangle, ExternalLink, ChevronRight } from "lucide-react";
import type { StudentPreviousPaperDetail } from "@/domain/seniors/types";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { RichHtmlContent } from "@/presentation/components/practice/RichHtmlContent";
import { sanitizeHrefUrl, sanitizeIframeSrcUrl } from "@/shared/lib/html-sanitize";

interface Props {
  paper: StudentPreviousPaperDetail;
  backHref: string;
}

function isPdfUrl(url: string) {
  const lower = url.trim().toLowerCase();
  return lower.endsWith(".pdf") || lower.includes(".pdf?") || lower.includes("application/pdf");
}

function isEphemeralUploadUrl(url: string) {
  return /\/uploads\/seniors\//i.test(url.trim());
}

function PaperContent({ paper }: { paper: StudentPreviousPaperDetail }) {
  const rawFileUrl = paper.fileUrl?.trim();
  const fileUrl = sanitizeHrefUrl(rawFileUrl);
  const iframeUrl = sanitizeIframeSrcUrl(rawFileUrl) || (fileUrl.startsWith("/") ? fileUrl : "");

  if (rawFileUrl) {
    if (isEphemeralUploadUrl(rawFileUrl) || !fileUrl) {
      return (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-amber-800">File unavailable</p>
            <p className="text-xs text-amber-600 mt-1">
              This file link is unavailable or invalid. Contact your school for a copy of this paper.
            </p>
          </div>
        </div>
      );
    }

    if (isPdfUrl(fileUrl)) {
      return (
        <div className="rounded-lg border border-slate-200 overflow-hidden">
          {iframeUrl ? (
            <iframe
              src={iframeUrl}
              title={paper.title}
              className="w-full h-[70vh] min-h-[400px]"
            />
          ) : null}
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2">
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 font-medium"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open in new tab
            </a>
          </div>
        </div>
      );
    }

    // Other document URLs
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          Open Document
        </a>
        <p className="text-xs text-slate-400 mt-2 break-all">{fileUrl}</p>
      </div>
    );
  }

  const body = paper.body?.trim();
  if (!body) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-8 text-center">
        <FileText className="w-7 h-7 text-slate-300 mx-auto mb-2" />
        <p className="text-sm text-slate-500">No content is available for this paper.</p>
      </div>
    );
  }

  if (paper.bodyFormat === "markdown" || (!/<[a-z][\s\S]*>/i.test(body) && /^[#*-]\s+/m.test(body))) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <pre className="text-sm leading-relaxed whitespace-pre-wrap font-sans text-slate-700">{body}</pre>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <RichHtmlContent html={body} className="text-sm leading-relaxed" />
    </div>
  );
}

export function StudentPreviousPaperDetailPage({ paper, backHref }: Props) {
  const ctx = useSeniorsSite();

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Nav breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-500 mb-6 flex-wrap">
        <a
          href={ctx.sitePath("student/exam-prep")}
          className="hover:text-slate-700 transition-colors"
        >
          Exam Prep
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <a
          href={backHref}
          className="hover:text-slate-700 transition-colors"
        >
          Previous Papers
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span className="text-slate-700 truncate max-w-[200px]">{paper.title}</span>
      </div>

      {/* Back button */}
      <div className="mb-5">
        <a
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Previous Papers
        </a>
      </div>

      {/* Title + meta */}
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900 leading-snug mb-2">
          {paper.title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className="font-medium text-slate-600">{paper.subjectName}</span>
          <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
          <span>{paper.chapterName}</span>
          {paper.topicTitle && (
            <>
              <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
              <span>
                {paper.topicNumber ? `${paper.topicNumber} ${paper.topicTitle}` : paper.topicTitle}
              </span>
            </>
          )}
          {paper.publishedAt && (
            <>
              <span className="text-slate-200">·</span>
              <span>
                {new Date(paper.publishedAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </>
          )}
          {paper.uploadedByName && (
            <>
              <span className="text-slate-200">·</span>
              <span>By {paper.uploadedByName}</span>
            </>
          )}
        </div>
      </div>

      {/* Content */}
      <PaperContent paper={paper} />
    </div>
  );
}
