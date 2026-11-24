"use client";

import { useState, useMemo } from "react";
import { ArrowLeft, FileText, FileType, Image, Globe, Search, ChevronDown, ChevronRight, BookOpen } from "lucide-react";
import type { StudentPreviousPapersData, StudentPreviousPaperItem, PreviousPaperFormat } from "@/domain/seniors/types";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";

interface Props {
  data: StudentPreviousPapersData;
}

function FormatBadge({ format, label }: { format: PreviousPaperFormat; label: string }) {
  const styles: Record<PreviousPaperFormat, string> = {
    pdf: "bg-red-50 text-red-700 border-red-200",
    html: "bg-blue-50 text-blue-700 border-blue-200",
    markdown: "bg-purple-50 text-purple-700 border-purple-200",
    text: "bg-slate-50 text-slate-600 border-slate-200",
    document: "bg-amber-50 text-amber-700 border-amber-200",
    unavailable: "bg-slate-50 text-slate-400 border-slate-200",
  };
  const icons: Record<PreviousPaperFormat, typeof FileText> = {
    pdf: FileType,
    html: FileText,
    markdown: FileText,
    text: FileText,
    document: Image,
    unavailable: Globe,
  };
  const Icon = icons[format] ?? FileText;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-medium border rounded px-1.5 py-0.5 ${styles[format] ?? styles.text}`}
    >
      <Icon className="w-3 h-3" />
      {label}
    </span>
  );
}

function PaperRow({
  paper,
  href,
}: {
  paper: StudentPreviousPaperItem;
  href: string;
}) {
  return (
    <a
      href={href}
      className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 transition-colors border-b border-slate-100 last:border-0 group"
    >
      <div className="mt-0.5 shrink-0 w-7 h-7 rounded bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-slate-200 transition-colors">
        <FileText className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-slate-800 leading-snug truncate">
          {paper.title}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-slate-500">
          <span className="font-medium text-slate-600">{paper.subjectName}</span>
          <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
          <span className="truncate">{paper.chapterName}</span>
          {paper.topicTitle && (
            <>
              <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
              <span className="truncate">{paper.topicNumber ? `${paper.topicNumber} ${paper.topicTitle}` : paper.topicTitle}</span>
            </>
          )}
        </div>
      </div>
      <div className="shrink-0 mt-0.5">
        <FormatBadge format={paper.format} label={paper.formatLabel} />
      </div>
    </a>
  );
}

export function StudentPreviousPapersPage({ data }: Props) {
  const ctx = useSeniorsSite();
  const [search, setSearch] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");

  const filteredChapters = useMemo(
    () =>
      selectedSubjectId
        ? data.chapters.filter((c) => c.subjectId === selectedSubjectId)
        : data.chapters,
    [data.chapters, selectedSubjectId],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return data.papers.filter((p) => {
      if (selectedSubjectId && p.subjectId !== selectedSubjectId) return false;
      if (selectedChapterId && p.chapterId !== selectedChapterId) return false;
      if (q) {
        const hay = `${p.title} ${p.subjectName} ${p.chapterName} ${p.topicTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.papers, search, selectedSubjectId, selectedChapterId]);

  // Group by subject then chapter
  type ChapterGroup = { chapterId: string; chapterName: string; papers: StudentPreviousPaperItem[] };
  type SubjectGroup = { subjectId: string; subjectName: string; chapters: ChapterGroup[] };

  const grouped = useMemo<SubjectGroup[]>(() => {
    const subjectMap = new Map<string, SubjectGroup>();
    for (const p of filtered) {
      if (!subjectMap.has(p.subjectId)) {
        subjectMap.set(p.subjectId, { subjectId: p.subjectId, subjectName: p.subjectName, chapters: [] });
      }
      const sg = subjectMap.get(p.subjectId)!;
      let cg = sg.chapters.find((c) => c.chapterId === p.chapterId);
      if (!cg) {
        cg = { chapterId: p.chapterId, chapterName: p.chapterName, papers: [] };
        sg.chapters.push(cg);
      }
      cg.papers.push(p);
    }
    return [...subjectMap.values()];
  }, [filtered]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <a
          href={ctx.sitePath("student/exam-prep")}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Exam Prep
        </a>
      </div>

      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-slate-500" />
          Previous Papers
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Papers and study materials provided by the school.
        </p>
      </div>

      {data.totalCount === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-600 mb-1">
            No previous papers yet
          </p>
          <p className="text-xs text-slate-400">
            The school has not provided any previous papers yet. Check back later.
          </p>
        </div>
      ) : (
        <>
          {/* Search + Filters */}
          <div className="flex flex-col sm:flex-row gap-2 mb-5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="search"
                placeholder="Search papers…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
              />
            </div>

            {data.subjects.length > 1 && (
              <div className="relative">
                <select
                  value={selectedSubjectId}
                  onChange={(e) => {
                    setSelectedSubjectId(e.target.value);
                    setSelectedChapterId("");
                  }}
                  className="appearance-none pl-3 pr-7 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 cursor-pointer"
                >
                  <option value="">All subjects</option>
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>
            )}

            {filteredChapters.length > 1 && (
              <div className="relative">
                <select
                  value={selectedChapterId}
                  onChange={(e) => setSelectedChapterId(e.target.value)}
                  className="appearance-none pl-3 pr-7 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 cursor-pointer"
                >
                  <option value="">All chapters</option>
                  {filteredChapters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>
            )}
          </div>

          {/* Result count */}
          <p className="text-xs text-slate-400 mb-3">
            {filtered.length === data.totalCount
              ? `${data.totalCount} paper${data.totalCount !== 1 ? "s" : ""}`
              : `${filtered.length} of ${data.totalCount} paper${data.totalCount !== 1 ? "s" : ""}`}
          </p>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
              <p className="text-sm text-slate-500">No papers match your search.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((sg) => (
                <div key={sg.subjectId}>
                  {grouped.length > 1 && (
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 px-1">
                      {sg.subjectName}
                    </div>
                  )}
                  {sg.chapters.map((cg) => (
                    <div key={cg.chapterId} className="rounded-xl border border-slate-200 bg-white mb-3 overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">{cg.chapterName}</span>
                        <span className="text-xs text-slate-400">
                          {cg.papers.length} paper{cg.papers.length !== 1 ? "s" : ""}
                        </span>
                      </div>
                      {cg.papers.map((paper) => (
                        <PaperRow
                          key={paper.id}
                          paper={paper}
                          href={ctx.sitePath(`student/papers/${paper.id}`)}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
