"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, BookOpen, Eye, Loader2, RotateCcw, Send, Sparkles, User } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { TutorAnswerBody } from "@/presentation/components/templates/seniors/student/TutorAnswerBody";
import { SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";

type Role = "teacher" | "school-admin";
type Topic = { id: string; title: string; chapterName: string; published: boolean };
type Subject = { id: string; name: string; topics: Topic[] };
type ClassOption = { id: string; label: string; subjects: Subject[] };
type Source = { topicTitle: string; label: string };
type Retrieval = "topic" | "semantic" | "keyword" | "none";
type Turn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  retrieval?: Retrieval;
  answerKind?: "ai" | "fallback";
};

const SELECT =
  "w-full rounded-xl border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#C1121F] focus:outline-none";

const RETRIEVAL_LABEL: Record<Retrieval, string> = {
  topic: "Scoped to the chosen topic",
  semantic: "Semantic search across the class notes",
  keyword: "Keyword search across the class notes",
  none: "No matching notes found",
};

export function doubtPreviewApiUrl(tenant: string, role: Role) {
  return `/api/tenants/${encodeURIComponent(tenant)}/seniors/ai/doubt-preview${role === "school-admin" ? "?as=admin" : ""}`;
}

function groupSources(sources: Source[]) {
  const groups = new Map<string, string[]>();
  for (const s of sources) {
    const labels = groups.get(s.topicTitle) ?? [];
    if (!labels.includes(s.label)) labels.push(s.label);
    groups.set(s.topicTitle, labels);
  }
  return [...groups.entries()];
}

/**
 * Staff preview of the student AI doubt solver: pick a class (and optionally a
 * topic), ask a test question and see exactly what a student would get, with
 * the same retrieval, citations and offline behaviour. Nothing is saved.
 */
export function DoubtSolverPreviewPage({ role }: { role: Role }) {
  const ctx = useSeniorsSite();
  const [classes, setClasses] = useState<ClassOption[] | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState("");

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => fetch(doubtPreviewApiUrl(ctx.tenant, role), { cache: "no-store" }))
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as {
          classes?: ClassOption[];
          configured?: boolean;
          error?: string;
        };
        if (!res.ok || !json.classes) throw new Error(json.error || "Could not load your classes");
        if (cancelled) return;
        setClasses(json.classes);
        setConfigured(json.configured !== false);
        setClassId((current) => current || json.classes?.[0]?.id || "");
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load your classes");
      });
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, role]);

  const cls = useMemo(() => classes?.find((c) => c.id === classId) ?? null, [classes, classId]);
  const subject = cls?.subjects.find((s) => s.id === subjectId) ?? null;
  const topics = subject ? subject.topics : (cls?.subjects.flatMap((s) => s.topics) ?? []);
  const topic = topics.find((t) => t.id === topicId) ?? null;

  function resetConversation() {
    setTurns([]);
    setError("");
    setOffline("");
  }

  async function ask() {
    const q = question.trim();
    if (q.length < 3 || !classId || asking) return;
    setAsking(true);
    setError("");
    setOffline("");
    const userTurn: Turn = { id: `u-${Date.now()}`, role: "user", content: q };
    try {
      const res = await fetch(doubtPreviewApiUrl(ctx.tenant, role), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId,
          topicId: topicId || undefined,
          question: q,
          history: turns.map((t) => ({ role: t.role, content: t.content })),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        answer?: string;
        sources?: Source[];
        retrieval?: Retrieval;
        answerKind?: "ai" | "fallback";
        configured?: boolean;
        status?: string;
        redirectToWellbeing?: boolean;
        error?: string;
      };
      if (json.status === "offline") {
        setConfigured(false);
        setOffline(json.error || "The doubt solver is offline.");
        return;
      }
      if (!res.ok || typeof json.answer !== "string") throw new Error(json.error || "Could not preview the answer");
      if (json.configured === false && !json.redirectToWellbeing) setConfigured(false);
      setTurns((prev) => [
        ...prev,
        userTurn,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.answer ?? "",
          sources: Array.isArray(json.sources) ? json.sources : [],
          retrieval: json.retrieval,
          answerKind: json.answerKind,
        },
      ]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not preview the answer");
    } finally {
      setAsking(false);
    }
  }

  if (loadError) {
    return <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">{loadError}</p>;
  }
  if (!classes) {
    return (
      <div className="flex items-center gap-2 text-sm text-[#6B7280]">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your classes…
      </div>
    );
  }
  if (classes.length === 0) {
    return (
      <SeniorsEmptyState
        title="No classes to preview"
        description={
          role === "teacher"
            ? "You are not assigned to any class yet. Ask your school admin to assign you a class and subject."
            : "Add classes in Curriculum first, then preview the doubt solver for them."
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#1E3A8A]">
        <Eye className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <span className="font-semibold">Preview mode.</span> Answers use the same school notes, search and rules as
          the student doubt solver, but nothing is saved. Previews never appear in student, parent or doubt-summary
          logs. Only published notes are used, exactly as students see them.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
          <h2 className="text-base font-bold text-[#111827]">Ask as a student of</h2>
          <label className="block space-y-1 text-xs font-semibold text-[#374151]">
            <span>Class</span>
            <select
              className={SELECT}
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSubjectId("");
                setTopicId("");
                resetConversation();
              }}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs font-semibold text-[#374151]">
            <span>Subject</span>
            <select
              className={SELECT}
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setTopicId("");
                resetConversation();
              }}
            >
              <option value="">{role === "teacher" ? "All my subjects" : "All subjects"}</option>
              {(cls?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs font-semibold text-[#374151]">
            <span>Topic</span>
            <select
              className={SELECT}
              value={topicId}
              onChange={(e) => {
                setTopicId(e.target.value);
                resetConversation();
              }}
            >
              <option value="">Whole class (Ask a Doubt page)</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                  {t.chapterName ? ` · ${t.chapterName}` : ""}
                  {t.published ? "" : " (not published)"}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs leading-relaxed text-[#6B7280]">
            {topic
              ? "Answers only from this topic's published notes, like asking from the topic page."
              : "Searches every published topic in the class, like the student Ask a Doubt page. The subject filter only narrows the topic list."}
          </p>
          {topic && !topic.published ? (
            <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
              This topic is not published yet, so students get the &quot;no notes yet&quot; reply. Publish it in
              Topic Studio to change that.
            </p>
          ) : null}
          <div className="flex items-center gap-2 border-t border-[#E5E7EB] pt-3 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
                configured ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#FEF3C7] text-[#92400E]"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {configured ? "AI connected" : "Offline: no AI service"}
            </span>
          </div>
        </section>

        <section className="flex min-h-[420px] flex-col rounded-2xl border border-[#E5E7EB] bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3">
            <p className="text-sm font-semibold text-[#111827]">
              {cls?.label}
              {topic ? ` · ${topic.title}` : " · whole class"}
            </p>
            {turns.length > 0 ? (
              <button
                type="button"
                onClick={resetConversation}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> New preview
              </button>
            ) : null}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {turns.length === 0 ? (
              <p className="text-sm text-[#6B7280]">
                Type a question the way a student would, for example &quot;What are the important keywords?&quot; or
                a doubt from your last class.
              </p>
            ) : null}
            {turns.map((turn) =>
              turn.role === "user" ? (
                <div key={turn.id} className="flex justify-end gap-2">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-[#F3F4F6] px-3 py-2 text-sm text-[#111827]">
                    {turn.content}
                  </p>
                  <User className="mt-2 h-4 w-4 shrink-0 text-[#6B7280]" />
                </div>
              ) : (
                <div key={turn.id} className="rounded-2xl border border-[#E5E7EB] p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#6B7280]">
                    <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5">
                      {turn.answerKind === "fallback" ? "Fixed reply (notes do not cover this)" : "AI answer"}
                    </span>
                    {turn.retrieval ? <span>{RETRIEVAL_LABEL[turn.retrieval]}</span> : null}
                  </div>
                  <TutorAnswerBody text={turn.content} />
                  {turn.sources && turn.sources.length > 0 ? (
                    <div className="mt-3 border-t border-[#E5E7EB] pt-2.5">
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                        <BookOpen className="h-3 w-3" /> Sources students would see
                      </p>
                      <ul className="flex flex-wrap gap-1.5">
                        {groupSources(turn.sources).map(([title, labels]) => (
                          <li
                            key={title}
                            className="rounded-full border border-[#E5E7EB] px-2.5 py-1 text-[11px] font-medium text-[#111827]"
                          >
                            {title} · {labels.slice(0, 3).join(", ")}
                            {labels.length > 3 ? "…" : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ),
            )}
            {offline ? (
              <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-sm text-[#92400E]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  <span className="font-semibold">Doubt solver offline.</span> Students asking this would see:{" "}
                  {offline}
                </p>
              </div>
            ) : null}
            {error ? (
              <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]">{error}</p>
            ) : null}
          </div>

          <form
            className="flex items-end gap-2 border-t border-[#E5E7EB] p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask();
                }
              }}
              rows={2}
              maxLength={2000}
              placeholder="Ask a test question as a student…"
              className="min-h-[44px] flex-1 resize-none rounded-xl border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#C1121F] focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || question.trim().length < 3}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C1121F] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Ask
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
