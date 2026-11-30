"use client";

import type { ReactNode } from "react";
import {
  Box,
  CheckCircle2,
  Code2,
  Compass,
  FileText,
  GitBranch,
  HelpCircle,
  Mic,
  Plus,
} from "lucide-react";
import type {
  CanvasBlockKind,
  StudioCategory,
  StudioPillar,
  StudioRole,
} from "./studio-types";

export const CATEGORY_PILL: Record<StudioCategory, string> = {
  STEM: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/60",
  Creativity: "bg-orange-50 text-orange-700 ring-1 ring-orange-200/60",
  "Labs & AR": "bg-teal-50 text-teal-700 ring-1 ring-teal-200/60",
  Frameworks: "bg-purple-50 text-purple-700 ring-1 ring-purple-200/60",
};

export function BentoCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-black/[0.06] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)] dark:border-white/10 dark:bg-[#1C1C1E] ${className}`}
    >
      {children}
    </div>
  );
}

export function ProgressRing({
  percent,
  size = 44,
  stroke = 4,
  color = "#0071E3",
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-black/[0.07] dark:text-white/10"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)]"
        />
      </svg>
      <span className="absolute text-[10px] font-semibold tabular-nums text-[#1D1D1F] dark:text-white">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

export function GlassHeader({
  pillar,
  onPillarChange,
  role,
  onRoleChange,
  savedLabel,
}: {
  pillar: StudioPillar;
  onPillarChange: (p: StudioPillar) => void;
  role: StudioRole;
  onRoleChange: (r: StudioRole) => void;
  savedLabel: string;
}) {
  const pillars: { id: StudioPillar; label: string }[] = [
    { id: "workspace", label: "Studio Canvas" },
    { id: "pathways", label: "Pathways" },
    { id: "activities", label: "Activities" },
    { id: "community", label: "Community" },
    { id: "tools", label: "3D & Media" },
  ];

  return (
    <header className="sticky top-0 z-20 -mx-1 rounded-2xl border border-black/[0.06] bg-white/75 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/75">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F]">
            <Compass className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                Creator Studio
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                <CheckCircle2 className="h-2.5 w-2.5" />
                {savedLabel}
              </span>
            </div>
            <p className="text-xs text-[#6E6E73]">
              Apple-grade academic workspace, pathways, and deep-linked activities
            </p>
          </div>
        </div>

        {/* Role Switcher */}
        <div className="inline-flex items-center rounded-full bg-[#F5F5F7] p-0.5 dark:bg-zinc-800">
          {(["student", "teacher", "admin"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRoleChange(r)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition ${
                role === r
                  ? "bg-white text-[#1D1D1F] shadow-2xs dark:bg-zinc-700 dark:text-white"
                  : "text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Pillar Segmented Navigation */}
      <nav className="mt-3 flex flex-wrap items-center gap-1">
        {pillars.map((p) => {
          const active = pillar === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onPillarChange(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-[#0071E3] text-white shadow-2xs"
                  : "text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] dark:hover:bg-zinc-800 dark:hover:text-white"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

export function FloatingDock({ onInsert }: { onInsert: (kind: CanvasBlockKind) => void }) {
  const actions: { kind: CanvasBlockKind; label: string; Icon: typeof FileText }[] = [
    { kind: "text", label: "Text", Icon: FileText },
    { kind: "diagram", label: "Diagram", Icon: GitBranch },
    { kind: "code", label: "Code", Icon: Code2 },
    { kind: "media", label: "Audio", Icon: Mic },
    { kind: "quiz", label: "Quiz", Icon: HelpCircle },
    { kind: "cbl", label: "CBL", Icon: Box },
  ];

  return (
    <div className="sticky bottom-3 z-10 mx-auto flex w-fit flex-wrap items-center gap-1 rounded-full border border-black/[0.08] bg-white/85 px-2.5 py-1.5 shadow-lg backdrop-blur-xl dark:border-white/15 dark:bg-zinc-900/85">
      <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-[#6E6E73]">
        <Plus className="h-3 w-3" />
        Insert
      </span>
      {actions.map(({ kind, label, Icon }) => (
        <button
          key={kind}
          type="button"
          onClick={() => onInsert(kind)}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#1D1D1F] transition hover:bg-[#F5F5F7] active:scale-[0.98] dark:text-white dark:hover:bg-zinc-800"
        >
          <Icon className="h-3.5 w-3.5 text-[#0071E3]" />
          {label}
        </button>
      ))}
    </div>
  );
}
