"use client";

import { Fragment, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  HeartHandshake,
  Loader2,
  MessageSquare,
  PhoneCall,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { ensureActiveViewerScope } from "@/shared/lib/seniors-client-cache-purge";

type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  crisisSupport?: boolean;
};

type WellbeingThread = {
  id: string;
  title: string;
  updatedAt: string;
  turns: ChatTurn[];
};

const STARTER_SITUATIONS = [
  "My heart races and my mind goes blank when I start an exam.",
  "I can't sleep before tests because I keep overthinking the syllabus.",
  "I feel burned out and completely stuck—I have 3 chapters left and zero focus.",
  "I'm feeling pressured by expectations and don't know how to calm down.",
];

function renderInlineBold(line: string) {
  const parts = line.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-[#18181B]">
        {part}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

function FormattedWellbeingText({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const cleanBullet = line.replace(/^\*\s+/, "• ");
        return (
          <p key={idx} className="text-[13px] leading-relaxed">
            {renderInlineBold(cleanBullet)}
          </p>
        );
      })}
    </div>
  );
}

export function StudentWellbeingSpacePage() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;
  const viewerId = ensureActiveViewerScope();
  const storageKey =
    viewerId === "anon"
      ? ""
      : `seniors-wellbeing-threads:${tenant || "default"}:${viewerId}`;

  const [threads, setThreads] = useState<WellbeingThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!storageKey) {
      setHydrated(true);
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as WellbeingThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveThreadId(parsed[0].id);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated || !storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(threads));
    } catch {
      // ignore quota errors
    }
  }, [hydrated, storageKey, threads]);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;
  const turns = activeThread?.turns ?? [];

  const startNewChat = () => {
    setActiveThreadId(null);
    setError(null);
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeThreadId === id) {
        setActiveThreadId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading || !tenant) return;

    const userTurn: ChatTurn = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const threadId = activeThread?.id ?? `wb_${Date.now()}`;
    const prevTurns = activeThread?.turns ?? [];
    const nextTurns = [...prevTurns, userTurn];

    setThreads((prev) => {
      const exists = prev.some((t) => t.id === threadId);
      const updatedThread: WellbeingThread = {
        id: threadId,
        title: activeThread?.title || trimmed.slice(0, 48),
        updatedAt: new Date().toLocaleDateString(),
        turns: nextTurns,
      };
      return exists
        ? [updatedThread, ...prev.filter((t) => t.id !== threadId)]
        : [updatedThread, ...prev];
    });
    setActiveThreadId(threadId);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/wellbeing/support`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history: prevTurns.map((t) => ({ role: t.role, content: t.content })),
          }),
        },
      );
      const json = (await res.json()) as {
        reply?: string;
        crisisSupport?: boolean;
        error?: string;
      };
      if (!res.ok || !json.reply) {
        throw new Error(json.error || "Could not get a response right now.");
      }
      const assistantTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: json.reply,
        crisisSupport: json.crisisSupport,
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? { ...t, updatedAt: new Date().toLocaleDateString(), turns: [...nextTurns, assistantTurn] }
            : t,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left ChatGPT-Style Previous Chats Sidebar */}
        <aside className="flex flex-col gap-3 rounded-2xl border border-[#E4E4E7] bg-white p-3.5 shadow-xs lg:col-span-3">
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#27272A]"
          >
            <Plus className="h-3.5 w-3.5" />
            New conversation
          </button>

          <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
            Previous chats ({threads.length})
          </p>

          {threads.length === 0 ? (
            <p className="px-1 text-xs text-[#A1A1AA]">
              Your conversations are saved here so you can revisit and continue them anytime.
            </p>
          ) : (
            <ul className="max-h-[380px] space-y-1 overflow-y-auto">
              {threads.map((t) => {
                const isActive = t.id === activeThreadId;
                return (
                  <li key={t.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveThreadId(t.id);
                        setError(null);
                      }}
                      className={`flex min-w-0 flex-1 items-start gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                        isActive
                          ? "bg-[#F4F4F5] text-[#18181B]"
                          : "text-[#52525B] hover:bg-[#FAFAFA]"
                      }`}
                    >
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{t.title}</p>
                        <p className="text-[10px] text-[#A1A1AA]">{t.updatedAt}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteThread(t.id)}
                      title="Delete chat"
                      className="rounded-lg p-1 text-[#A1A1AA] opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Main Conversation Area */}
        <div className="space-y-4 lg:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <HeartHandshake className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#18181B]">Private Wellness Space</h2>
                <p className="text-xs text-[#71717A]">
                  A calm, private space to talk through stress, sleep, or health concerns.
                </p>
              </div>
            </div>
          </div>

          <div className="flex min-h-[420px] flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-sm">
            {turns.length === 0 ? (
              <div className="my-auto space-y-5 py-6">
                <div className="mx-auto max-w-xl text-center">
                  <p className="text-sm font-semibold text-[#18181B]">
                    What&apos;s on your mind today?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#71717A]">
                    Share what you&apos;re going through—exam stress, trouble sleeping, burnout, or feeling unwell.
                  </p>
                </div>
                <div className="mx-auto grid max-w-2xl gap-2 sm:grid-cols-2">
                  {STARTER_SITUATIONS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3 text-left text-xs leading-relaxed text-[#3F3F46] transition hover:border-[#D4D4D8] hover:bg-white"
                    >
                      &ldquo;{prompt}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 overflow-y-auto pb-4">
                {turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex ${turn.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                        turn.role === "user"
                          ? "bg-[#18181B] text-[13px] leading-relaxed text-white"
                          : turn.crisisSupport
                            ? "border border-rose-200 bg-rose-50 text-rose-950"
                            : "border border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B]"
                      }`}
                    >
                      {turn.role === "user" ? (
                        turn.content
                      ) : (
                        <FormattedWellbeingText content={turn.content} />
                      )}
                    </div>
                  </div>
                ))}
                {loading ? (
                  <div className="flex items-center gap-2 text-xs text-[#71717A]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Thinking carefully…
                  </div>
                ) : null}
              </div>
            )}

            <div className="space-y-2 border-t border-[#F4F4F5] pt-3">
              {error ? (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              ) : null}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder="Explain what you're going through in your own words..."
                  className="flex-1 resize-none rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2.5 text-xs text-[#18181B] outline-none focus:border-[#18181B] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#18181B] px-4 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#E4E4E7] bg-white p-3.5 text-xs text-[#52525B]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold text-[#18181B]">Safe Medical Direction</p>
                <p className="mt-0.5 leading-relaxed">
                  No diagnoses or prescriptions. If symptoms are serious or ongoing, please consult a qualified doctor, parent, or school counselor.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#E4E4E7] bg-white p-3.5 text-xs text-[#52525B]">
              <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold text-[#18181B]">Need Real Human Support?</p>
                <p className="mt-0.5 leading-relaxed">
                  <strong>Tele-MANAS:</strong> 14416 (24/7 free) · <strong>Childline:</strong> 1098 · <strong>Kiran:</strong> 1800-599-0019.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
