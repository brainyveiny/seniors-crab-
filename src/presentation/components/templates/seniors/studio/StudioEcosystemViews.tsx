"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  GitFork,
  MessageSquare,
  Plus,
  ThumbsUp,
} from "lucide-react";
import type {
  AssignedActivity,
  ForumCategory,
  ForumThread,
  LearningPathway,
  StudioCategory,
  StudioRole,
} from "./studio-types";
import { BentoCard, CATEGORY_PILL, ProgressRing } from "./StudioPrimitives";

export function PathwaysView({
  pathways,
  onToggleModule,
}: {
  pathways: LearningPathway[];
  onToggleModule: (pathwayId: string, moduleId: string) => void;
}) {
  const [filter, setFilter] = useState<"All" | StudioCategory>("All");
  const visible =
    filter === "All" ? pathways : pathways.filter((p) => p.category === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
            Learning Pathways &amp; Badges
          </h2>
          <p className="text-xs text-[#6E6E73]">
            Self-paced mastery tracks modeled after Apple Teacher &amp; Learning Coach.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["All", "STEM", "Creativity", "Labs & AR", "Frameworks"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                filter === cat
                  ? "bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F]"
                  : "bg-white text-[#6E6E73] ring-1 ring-black/[0.06] hover:text-[#1D1D1F] dark:bg-[#1C1C1E]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {visible.map((p) => {
          const done = p.modules.filter((m) => m.completed).length;
          const pct = p.modules.length > 0 ? Math.round((done / p.modules.length) * 100) : 0;
          return (
            <BentoCard key={p.id} className="flex flex-col justify-between p-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${CATEGORY_PILL[p.category]}`}>
                    {p.category}
                  </span>
                  <ProgressRing percent={pct} size={42} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
                    {p.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">{p.subtitle}</p>
                </div>

                <ul className="space-y-1.5 pt-1">
                  {p.modules.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => onToggleModule(p.id, m.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2 text-left text-xs transition hover:bg-[#E8E8ED] dark:bg-zinc-800"
                      >
                        <span className="flex items-center gap-2 font-medium text-[#1D1D1F] dark:text-white">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              m.completed ? "text-[#0071E3]" : "text-[#AEAEB2]"
                            }`}
                          />
                          {m.title}
                        </span>
                        <span className="text-[10px] text-[#6E6E73]">{m.duration}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-black/[0.06] pt-3 text-[11px] dark:border-white/10">
                <span className="inline-flex items-center gap-1 font-semibold text-[#1D1D1F] dark:text-white">
                  <Award className="h-3.5 w-3.5 text-[#0071E3]" />
                  {pct === 100 ? `${p.tier} Earned` : `${p.tier} Track`}
                </span>
                <span className="text-[#6E6E73]">
                  {done}/{p.modules.length} modules
                </span>
              </div>
            </BentoCard>
          );
        })}
      </div>
    </div>
  );
}

export function ActivitiesView({
  activities,
  role,
  onOpenDeepLink,
}: {
  activities: AssignedActivity[];
  role: StudioRole;
  onOpenDeepLink: (docId: string, blockId: string) => void;
}) {
  const avgAccuracy =
    activities.length > 0
      ? Math.round(activities.reduce((s, a) => s + a.quizAccuracy, 0) / activities.length)
      : 0;
  const totalMin = activities.reduce((s, a) => s + a.timeOnTaskMin, 0);
  const completedCount = activities.filter((a) => a.status === "Completed").length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
          {role === "student" ? "Assigned Studio Activities" : "ClassKit Telemetry & Deep-Links"}
        </h2>
        <p className="text-xs text-[#6E6E73]">
          Click any deep-linked activity to resume directly inside that exact canvas block.
        </p>
      </div>

      {/* Telemetry Summary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <BentoCard className="p-4">
          <p className="text-[11px] font-medium text-[#6E6E73]">Completion</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
            {completedCount}/{activities.length}
          </p>
        </BentoCard>
        <BentoCard className="p-4">
          <p className="text-[11px] font-medium text-[#6E6E73]">Time on Task</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
            {totalMin} min
          </p>
        </BentoCard>
        <BentoCard className="p-4">
          <p className="text-[11px] font-medium text-[#6E6E73]">Quiz Accuracy</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#0071E3]">
            {avgAccuracy}%
          </p>
        </BentoCard>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {activities.map((act) => (
          <BentoCard key={act.id} className="flex flex-col justify-between p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${CATEGORY_PILL[act.category]}`}>
                  {act.subject}
                </span>
                <span className="text-[11px] font-medium text-[#6E6E73]">{act.dueLabel}</span>
              </div>
              <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
                {act.title}
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-[#6E6E73]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {act.timeOnTaskMin}m
                </span>
                <span>{act.status}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenDeepLink(act.docId, act.blockId)}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0077ED]"
            >
              Open in Studio
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </BentoCard>
        ))}
      </div>
    </div>
  );
}

export function CommunityView({
  threads,
  onAddThread,
  onForkDoc,
}: {
  threads: ForumThread[];
  onAddThread: (title: string, category: ForumCategory, summary: string) => void;
  onForkDoc: (docId: string) => void;
}) {
  const [cat, setCat] = useState<"All" | ForumCategory>("All");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [newCat, setNewCat] = useState<ForumCategory>("Teaching & Learning");

  const categories: ForumCategory[] = [
    "Teaching & Learning",
    "Coaching",
    "Lab & STEM Workflows",
    "Leadership",
  ];
  const visible = cat === "All" ? threads : threads.filter((t) => t.category === cat);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
            Peer Collaboration Hub
          </h2>
          <p className="text-xs text-[#6E6E73]">
            Share studio templates, fork lessons, and exchange workflows.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["All", ...categories] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                cat === c
                  ? "bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F]"
                  : "bg-white text-[#6E6E73] ring-1 ring-black/[0.06] dark:bg-[#1C1C1E]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Post Composer */}
      <BentoCard className="p-4">
        <div className="grid gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            placeholder="Share a teaching workflow or studio tip…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] sm:col-span-5 dark:border-white/10 dark:bg-zinc-800 dark:text-white"
          />
          <input
            type="text"
            placeholder="Brief summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] sm:col-span-4 dark:border-white/10 dark:bg-zinc-800 dark:text-white"
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as ForumCategory)}
            className="rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-2.5 py-2 text-xs text-[#1D1D1F] sm:col-span-2 dark:border-white/10 dark:bg-zinc-800 dark:text-white"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!title.trim()) return;
              onAddThread(title.trim(), newCat, summary.trim() || "Shared from Creator Studio.");
              setTitle("");
              setSummary("");
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0071E3] px-3 py-2 text-xs font-semibold text-white sm:col-span-1"
          >
            <Plus className="h-3.5 w-3.5" />
            Post
          </button>
        </div>
      </BentoCard>

      <div className="grid gap-3 md:grid-cols-3">
        {visible.map((th) => (
          <BentoCard key={th.id} className="flex flex-col justify-between p-4">
            <div className="space-y-2">
              <span className="inline-block rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-semibold text-[#6E6E73] dark:bg-zinc-800">
                {th.category}
              </span>
              <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{th.title}</h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">{th.summary}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-black/[0.06] pt-3 text-[11px] text-[#6E6E73] dark:border-white/10">
              <span>
                {th.author} · {th.roleLabel}
              </span>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1">
                  <ThumbsUp className="h-3 w-3" />
                  {th.likes}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="h-3 w-3" />
                  {th.replies}
                </span>
                {th.forkDocId ? (
                  <button
                    type="button"
                    onClick={() => onForkDoc(th.forkDocId!)}
                    className="inline-flex items-center gap-1 font-semibold text-[#0071E3] hover:underline"
                  >
                    <GitFork className="h-3 w-3" />
                    Fork
                  </button>
                ) : null}
              </div>
            </div>
          </BentoCard>
        ))}
      </div>
    </div>
  );
}
