"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BarChart3, CheckCircle2, Lock, Plus, Radio } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";

type PollItem = {
  canClose?: boolean;
  id: string;
  question: string;
  subject: string;
  options: string[];
  counts: number[];
  totalVotes: number;
  isClosed: boolean;
  myVote: number | null;
  createdByName: string;
  createdAt: string;
};

export function LivePollsPage({ mode }: { mode: "teacher" | "student" }) {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;

  const [polls, setPolls] = useState<PollItem[]>([]);
  const [question, setQuestion] = useState("");
  const [classes, setClasses] = useState<{ id: string; name: string; section: string }[]>([]);
  const [classId, setClassId] = useState("");
  const [error, setError] = useState("");
  const [subject, setSubject] = useState("Physics");
  const [optionsText, setOptionsText] = useState(
    "Crystal clear — ready to move on\nMostly got it, need 1 example\nNeed a quick recap",
  );
  const [creating, setCreating] = useState(false);

  const loadPolls = useCallback(async () => {
    if (!tenant) return;
    const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/polls`);
    if (res.ok) {
      const json = (await res.json()) as { polls?: PollItem[]; classes?: typeof classes };
      setPolls(json.polls ?? []);
      const nextClasses = json.classes ?? [];
      setClasses(nextClasses);
      setClassId((current) => nextClasses.some((row) => row.id === current) ? current : nextClasses[0]?.id ?? "");
    }
  }, [tenant]);

  useEffect(() => {
    void loadPolls();
    const id = window.setInterval(() => void loadPolls(), 5000);
    return () => window.clearInterval(id);
  }, [loadPolls]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !question.trim() || !classId) return;
    setError("");
    setCreating(true);
    try {
      const options = optionsText
        .split("\n")
        .map((o) => o.trim())
        .filter(Boolean);
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/polls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", question, subject, options, classId }),
      });
      if (res.ok) {
        setQuestion("");
        await loadPolls();
      } else setError("Could not launch the poll. Check the class and options.");
    } catch {
      setError("Could not launch the poll. Try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleVote = async (pollId: string, optionIndex: number) => {
    if (!tenant) return;
    const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/polls`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "vote", pollId, optionIndex }),
    });
    if (res.ok) await loadPolls();
  };

  const handleClose = async (pollId: string) => {
    if (!tenant) return;
    const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/polls`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "close", pollId }),
    });
    if (res.ok) await loadPolls();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className={`flex items-center justify-between gap-3 rounded-2xl border p-4 shadow-xs ${cardStyles.surface} ${cardStyles.cyan}`}>
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#18181B]">
              Live Classroom Polls &amp; Exit Tickets
            </h2>
            <p className="text-xs text-[#71717A]">
              Real-time comprehension checks—auto-refreshes every 5 seconds across all student devices.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
          <Radio className="h-3 w-3" />
          Live Sync
        </span>
      </div>

      {mode === "teacher" ? (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs"
        >
          <p className="text-xs font-bold text-[#18181B]">Launch Quick Poll</p>
          <div className="grid gap-3 sm:grid-cols-12">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
              placeholder="Ask a quick class check (e.g. Did Ohm's Law derivation make sense?)"
              className="sm:col-span-9 rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="sm:col-span-3 rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
              Options (one per line)
            </label>
            <textarea
              rows={3}
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              className="w-full rounded-xl border border-[#E4E4E7] p-2.5 text-xs"
            />
          </div>
          <label className="block text-xs">Class
            <select required value={classId} onChange={(event) => setClassId(event.target.value)} className="ml-2 rounded border p-2">
              <option value="">Choose a class</option>
              {classes.map((row) => <option key={row.id} value={row.id}>{row.name} {row.section}</option>)}
            </select>
          </label>
          <button
            type="submit"
            disabled={creating || !classId}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
          >
            <Plus className="h-3.5 w-3.5" />
            Launch Live Poll
          </button>
        </form>
      ) : null}

      {error ? <p role="alert">{error}</p> : null}
      {polls.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-8 text-center text-xs text-[#71717A]">
          No live classroom polls yet.
        </div>
      ) : (
        <div className="space-y-4">
          {polls.map((poll) => {
            const showResults = mode === "teacher" || poll.myVote !== null || poll.isClosed;
            return (
              <div
                key={poll.id}
                className={`space-y-3 rounded-2xl border p-5 shadow-xs ${cardStyles.surface} ${cardStyles.cyan}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                      {poll.subject} · {poll.totalVotes} {poll.totalVotes === 1 ? "vote" : "votes"}
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-[#18181B]">{poll.question}</h3>
                  </div>
                  {poll.isClosed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600">
                      <Lock className="h-3 w-3" />
                      Closed
                    </span>
                  ) : mode === "teacher" && poll.canClose ? (
                    <button
                      type="button"
                      onClick={() => void handleClose(poll.id)}
                      className="rounded-xl border border-[#E4E4E7] px-3 py-1 text-xs font-semibold text-[#52525B] hover:bg-[#FAFAFA]"
                    >
                      Close Poll
                    </button>
                  ) : null}
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt, idx) => {
                    const count = poll.counts[idx] ?? 0;
                    const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                    const isMine = poll.myVote === idx;

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={mode === "teacher" || poll.isClosed || poll.myVote !== null}
                        onClick={() => void handleVote(poll.id, idx)}
                        className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                          isMine
                            ? "border-[#2563EB] bg-blue-50/40 font-semibold"
                            : "border-[#E4E4E7] bg-[#FAFAFA] hover:bg-white"
                        }`}
                      >
                        {showResults ? (
                          <div
                            className="absolute inset-y-0 left-0 bg-blue-500/10 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        ) : null}
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[#18181B]">
                            {isMine ? <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB]" /> : null}
                            {opt}
                          </span>
                          {showResults ? (
                            <span className="font-semibold text-[#52525B]">
                              {pct}% ({count})
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
