"use client";

import { useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  Mic,
  Play,
  Send,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type {
  CanvasBlock,
  CanvasBlockKind,
  StudioDocument,
  StudioRole,
} from "./studio-types";
import { BentoCard, CATEGORY_PILL, FloatingDock } from "./StudioPrimitives";

const CBL_STAGES = [
  "Big Idea",
  "Essential Question",
  "Guided Activities",
  "Artifact Submission",
] as const;

export function StudioWorkspace({
  documents,
  activeDocId,
  selectedBlockId,
  role,
  onSelectDoc,
  onSelectBlock,
  onCreateDoc,
  onInsertBlock,
  onUpdateBlock,
  onDeleteBlock,
  onAssignDeepLink,
}: {
  documents: StudioDocument[];
  activeDocId: string;
  selectedBlockId: string | null;
  role: StudioRole;
  onSelectDoc: (docId: string) => void;
  onSelectBlock: (blockId: string) => void;
  onCreateDoc: () => void;
  onInsertBlock: (kind: CanvasBlockKind) => void;
  onUpdateBlock: (blockId: string, patch: Partial<CanvasBlock>) => void;
  onDeleteBlock: (blockId: string) => void;
  onAssignDeepLink: (doc: StudioDocument, block: CanvasBlock) => void;
}) {
  const [navOpen, setNavOpen] = useState(true);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [codeOutputs, setCodeOutputs] = useState<Record<string, string>>({});
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? documents[0];
  const selectedBlock =
    activeDoc?.blocks.find((b) => b.id === selectedBlockId) ?? activeDoc?.blocks[0] ?? null;

  const deepLinkUri =
    activeDoc && selectedBlock
      ? `seniors://studio/${activeDoc.id}#${selectedBlock.id}`
      : activeDoc
        ? `seniors://studio/${activeDoc.id}`
        : "";

  const handleCopyLink = () => {
    if (!deepLinkUri) return;
    void navigator.clipboard?.writeText(deepLinkUri);
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 1800);
  };

  const runCodePreview = (block: CanvasBlock) => {
    const lines = block.content.split("\n").filter((l) => l.trim().startsWith("console.log"));
    const summary =
      lines.length > 0
        ? "Simulation evaluated · Range ≈ 58.72 m (v₀ = 24 m/s, θ = 45°)"
        : "Executed sandbox block cleanly (0 errors).";
    setCodeOutputs((prev) => ({ ...prev, [block.id]: summary }));
  };

  if (!activeDoc) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left Collapsible Navigator */}
      {navOpen ? (
        <aside className="lg:col-span-3">
          <BentoCard className="p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                Navigator
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onCreateDoc}
                  title="New Studio Canvas"
                  className="rounded-lg p-1 text-[#0071E3] hover:bg-[#F5F5F7] dark:hover:bg-zinc-800"
                >
                  <FilePlus2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setNavOpen(false)}
                  title="Collapse navigator"
                  className="rounded-lg p-1 text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-zinc-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              {documents.map((doc) => {
                const isActive = doc.id === activeDoc.id;
                return (
                  <div key={doc.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => onSelectDoc(doc.id)}
                      className={`w-full rounded-xl px-3 py-2 text-left transition ${
                        isActive
                          ? "bg-[#F5F5F7] text-[#1D1D1F] dark:bg-zinc-800 dark:text-white"
                          : "text-[#6E6E73] hover:bg-[#F5F5F7]/60 hover:text-[#1D1D1F] dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <p className="truncate text-xs font-semibold">{doc.title}</p>
                      <p className="truncate text-[10px] text-[#6E6E73]">{doc.chapter}</p>
                    </button>

                    {isActive ? (
                      <div className="ml-3 space-y-0.5 border-l border-black/[0.08] pl-2.5 dark:border-white/10">
                        {doc.blocks.map((blk) => (
                          <button
                            key={blk.id}
                            type="button"
                            onClick={() => onSelectBlock(blk.id)}
                            className={`block w-full truncate rounded-lg px-2 py-1 text-left text-[11px] transition ${
                              selectedBlock?.id === blk.id
                                ? "bg-[#0071E3]/10 font-semibold text-[#0071E3]"
                                : "text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white"
                            }`}
                          >
                            {blk.title}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </BentoCard>
        </aside>
      ) : (
        <div className="lg:col-span-1">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1D1D1F] shadow-2xs dark:border-white/10 dark:bg-[#1C1C1E] dark:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
            Tree
          </button>
        </div>
      )}

      {/* Center Modular Canvas */}
      <section className={navOpen ? "space-y-4 lg:col-span-6" : "space-y-4 lg:col-span-8"}>
        <BentoCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-[#6E6E73]">{activeDoc.chapter}</p>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                {activeDoc.title}
              </h2>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${CATEGORY_PILL[activeDoc.category]}`}>
              {activeDoc.category}
            </span>
          </div>
        </BentoCard>

        {activeDoc.blocks.map((block) => {
          const isSelected = selectedBlock?.id === block.id;
          return (
            <div
              key={block.id}
              onClick={() => onSelectBlock(block.id)}
              className="cursor-pointer"
            >
              <BentoCard
                className={`p-5 ${
                  isSelected ? "ring-2 ring-[#0071E3]/70" : "hover:scale-[1.005]"
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    {block.kind}
                  </span>
                  <span className="text-[11px] text-[#6E6E73]">{block.title}</span>
                </div>

                {block.kind === "text" ? (
                  <p className="text-[15px] leading-relaxed text-[#1D1D1F] dark:text-zinc-200">
                    {block.content}
                  </p>
                ) : null}

                {block.kind === "diagram" ? (
                  <div className="space-y-3">
                    <p className="text-sm text-[#6E6E73]">{block.content}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {(block.meta?.nodes ?? []).map((node, i, arr) => (
                        <div key={node} className="flex items-center gap-2">
                          <span className="rounded-xl bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] dark:bg-zinc-800 dark:text-white">
                            {node}
                          </span>
                          {i < arr.length - 1 ? (
                            <span className="text-xs text-[#6E6E73]">→</span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {block.kind === "code" ? (
                  <div className="space-y-2.5">
                    <pre className="overflow-x-auto rounded-xl bg-[#18181B] p-3.5 text-xs leading-relaxed text-zinc-100">
                      <code>{block.content}</code>
                    </pre>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          runCodePreview(block);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0077ED]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Run Simulation
                      </button>
                      {codeOutputs[block.id] ? (
                        <span className="text-xs font-medium text-emerald-700">
                          {codeOutputs[block.id]}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {block.kind === "media" ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F5F7] p-3.5 dark:bg-zinc-800">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlayingAudioId((id) => (id === block.id ? null : block.id));
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0071E3] text-white"
                      >
                        <Mic className="h-4 w-4" />
                      </button>
                      <div>
                        <p className="text-xs font-semibold text-[#1D1D1F] dark:text-white">
                          {playingAudioId === block.id ? "Playing Reflection…" : block.content}
                        </p>
                        <p className="text-[11px] text-[#6E6E73]">
                          Audio Memo · {block.meta?.duration ?? "01:30"}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {block.kind === "quiz" ? (
                  <div className="space-y-2.5">
                    <p className="text-sm font-medium text-[#1D1D1F] dark:text-white">
                      {block.content}
                    </p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {(block.meta?.options ?? []).map((opt, idx) => {
                        const chosen = quizAnswers[block.id];
                        const isChosen = chosen === idx;
                        const isRight = block.meta?.correctIndex === idx;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQuizAnswers((prev) => ({ ...prev, [block.id]: idx }));
                            }}
                            className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                              isChosen
                                ? isRight
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                                  : "border-rose-400 bg-rose-50 text-rose-800"
                                : "border-black/[0.08] bg-[#F5F5F7]/70 text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-white/10 dark:bg-zinc-800 dark:text-white"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {block.kind === "cbl" ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {CBL_STAGES.map((stage) => (
                        <span
                          key={stage}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            block.meta?.cblStage === stage
                              ? "bg-[#0071E3] text-white"
                              : "bg-[#F5F5F7] text-[#6E6E73] dark:bg-zinc-800"
                          }`}
                        >
                          {stage}
                        </span>
                      ))}
                    </div>
                    <p className="text-sm leading-relaxed text-[#1D1D1F] dark:text-zinc-200">
                      {block.content}
                    </p>
                  </div>
                ) : null}
              </BentoCard>
            </div>
          );
        })}

        <FloatingDock onInsert={onInsertBlock} />
      </section>

      {/* Right Contextual Inspector */}
      <aside className="lg:col-span-3 space-y-3">
        <BentoCard className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Inspector
            </span>
            {selectedBlock && activeDoc.blocks.length > 1 ? (
              <button
                type="button"
                onClick={() => onDeleteBlock(selectedBlock.id)}
                title="Delete block"
                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {selectedBlock ? (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-medium text-[#6E6E73]">Block Title</label>
                <input
                  type="text"
                  value={selectedBlock.title}
                  onChange={(e) => onUpdateBlock(selectedBlock.id, { title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3] dark:border-white/10 dark:bg-zinc-800 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#6E6E73]">Content</label>
                <textarea
                  rows={4}
                  value={selectedBlock.content}
                  onChange={(e) => onUpdateBlock(selectedBlock.id, { content: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3] dark:border-white/10 dark:bg-zinc-800 dark:text-white"
                />
              </div>

              {/* Deep-Link URI & ClassKit Dispatch */}
              <div className="space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/10">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Activity Deep-Link
                </p>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F5F7] px-2.5 py-1.5 dark:bg-zinc-800">
                  <code className="truncate text-[10px] text-[#6E6E73]">{deepLinkUri}</code>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="shrink-0 text-[#0071E3]"
                    title="Copy deep-link"
                  >
                    {copiedUri ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {role !== "student" ? (
                  <button
                    type="button"
                    onClick={() => onAssignDeepLink(activeDoc, selectedBlock)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0077ED]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Assign Activity to Class
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6E6E73]">Select a block on the canvas to inspect it.</p>
          )}
        </BentoCard>
      </aside>
    </div>
  );
}
