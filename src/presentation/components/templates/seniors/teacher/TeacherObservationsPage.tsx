"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search, Trash2 } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { formatDate } from "@/shared/lib/format-date";
import { cn } from "@/shared/lib/utils";

type Kind = "strength" | "gap" | "note";
type Observation = {
  id: string;
  studentId: string;
  teacherId: string;
  teacherName: string;
  subjectName: string;
  kind: Kind;
  body: string;
  createdAt: string;
};
type Roster = {
  classes: { id: string; label: string; subjects: string[] }[];
  students: { id: string; name: string; classId: string; rollNumber: string }[];
};

const KINDS: { id: Kind; label: string; className: string }[] = [
  { id: "strength", label: "Strength", className: "bg-[#ECFDF5] text-[#047857]" },
  { id: "gap", label: "Needs attention", className: "bg-[#FFFBEB] text-[#B45309]" },
  { id: "note", label: "Note", className: "bg-[#F3F3F0] text-[#374151]" },
];

const INPUT =
  "w-full rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#C1121F] focus:outline-none";

/**
 * Teachers write short qualitative observations for students in the classes
 * they are assigned to. Parents of that student see them on their overview.
 */
export function TeacherObservationsPage() {
  const ctx = useSeniorsSite();
  const api = `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/teacher/observations`;
  const [roster, setRoster] = useState<Roster | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [teacherId, setTeacherId] = useState("");
  const [setupRequired, setSetupRequired] = useState(false);
  const [error, setError] = useState("");
  const [classId, setClassId] = useState("");
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState("");
  const [kind, setKind] = useState<Kind>("strength");
  const [subjectName, setSubjectName] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" });
    const json = (await res.json().catch(() => ({}))) as {
      roster?: Roster;
      observations?: Observation[];
      setupRequired?: boolean;
      teacherId?: string;
      error?: string;
    };
    if (!res.ok) throw new Error(json.error || "Could not load observations");
    return json;
  }, [api]);

  useEffect(() => {
    if (!ctx.tenant) return;
    let cancelled = false;
    load().then(
      (json) => {
        if (cancelled) return;
        setRoster(json.roster ?? { classes: [], students: [] });
        setObservations(json.observations ?? []);
        setSetupRequired(Boolean(json.setupRequired));
        setTeacherId(json.teacherId ?? "");
        const first = json.roster?.classes[0];
        if (first) {
          setClassId(first.id);
          setSubjectName(first.subjects[0] ?? "");
        }
      },
      (err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load observations");
        setRoster({ classes: [], students: [] });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [ctx.tenant, load]);

  const activeClass = roster?.classes.find((c) => c.id === classId) ?? null;
  const students = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (roster?.students ?? []).filter(
      (s) =>
        (!classId || s.classId === classId) &&
        (!q || s.name.toLowerCase().includes(q) || s.rollNumber.toLowerCase().includes(q)),
    );
  }, [roster, classId, query]);
  const selected = roster?.students.find((s) => s.id === studentId) ?? null;
  const selectedNotes = observations.filter((o) => o.studentId === studentId);
  const countByStudent = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of observations) m.set(o.studentId, (m.get(o.studentId) ?? 0) + 1);
    return m;
  }, [observations]);

  async function save() {
    if (!selected || !body.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: selected.id, kind, subjectName, body }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        observation?: Observation;
        error?: string;
        setupRequired?: boolean;
      };
      if (!res.ok || !json.observation) {
        if (json.setupRequired) setSetupRequired(true);
        throw new Error(json.error || "Could not save");
      }
      setObservations((prev) => [json.observation!, ...prev]);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setError("");
    const res = await fetch(`${api}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || "Could not delete");
      return;
    }
    setObservations((prev) => prev.filter((o) => o.id !== id));
  }

  return (
    <div className="space-y-6">
      {setupRequired ? (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          Observations are not set up yet. Ask your administrator to apply the
          &quot;teacher observations&quot; database migration. You can still browse your roster.
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-[#C1121F]/30 bg-[#FDF2F2] p-3 text-sm text-[#C1121F]">
          {error}
        </div>
      ) : null}

      {!roster ? (
        <div className="flex items-center gap-2 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading your classes…
        </div>
      ) : roster.classes.length === 0 ? (
        <SeniorsEmptyState
          title="No classes assigned"
          description="Once the school admin assigns you to a class, its students appear here."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <aside className="rounded-2xl border border-[#E5E5E5] bg-white p-4">
            <select
              className={INPUT}
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                const c = roster.classes.find((x) => x.id === e.target.value);
                setSubjectName(c?.subjects[0] ?? "");
                setStudentId("");
              }}
            >
              {roster.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <label className="relative mt-3 block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                className={cn(INPUT, "pl-9")}
                placeholder="Search students"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <ul className="mt-3 max-h-[480px] space-y-1 overflow-y-auto">
              {students.length === 0 ? (
                <li className="p-2 text-sm text-[#6B7280]">No students found.</li>
              ) : (
                students.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setStudentId(s.id)}
                      className={cn(
                        "flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 text-left text-sm transition",
                        s.id === studentId
                          ? "bg-[#FDF2F2] font-medium text-[#C1121F]"
                          : "text-[#111111] hover:bg-[#F3F3F0]",
                      )}
                    >
                      <span>
                        {s.name}
                        {s.rollNumber ? (
                          <span className="ml-1 text-xs text-[#6B7280]">#{s.rollNumber}</span>
                        ) : null}
                      </span>
                      {countByStudent.get(s.id) ? (
                        <span className="rounded-full bg-[#F3F3F0] px-2 text-[11px] text-[#374151]">
                          {countByStudent.get(s.id)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </aside>

          <section className={`rounded-2xl border p-5 ${cardStyles.surface} ${cardStyles.cyan}`}>
            {!selected ? (
              <p className="text-sm text-[#6B7280]">Choose a student to write or read observations.</p>
            ) : (
              <>
                <h3 className="text-lg font-medium text-[#111111]">{selected.name}</h3>
                <p className="text-[13px] text-[#6B7280]">{activeClass?.label}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setKind(k.id)}
                      className={cn(
                        "min-h-[36px] rounded-full border px-3 text-sm font-medium transition",
                        kind === k.id ? cn(k.className, "border-transparent") : "border-[#E5E5E5] text-[#6B7280]",
                      )}
                    >
                      {k.label}
                    </button>
                  ))}
                  {activeClass && activeClass.subjects.length > 0 ? (
                    <select
                      className="min-h-[36px] rounded-full border border-[#E5E5E5] bg-white px-3 text-sm text-[#374151]"
                      value={subjectName}
                      onChange={(e) => setSubjectName(e.target.value)}
                    >
                      <option value="">General</option>
                      {activeClass.subjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                <textarea
                  className={cn(INPUT, "mt-3 min-h-[110px]")}
                  maxLength={1200}
                  placeholder={
                    kind === "strength"
                      ? "e.g. Explains photosynthesis clearly in her own words."
                      : kind === "gap"
                        ? "e.g. Mixes up mass and weight in numericals; practise unit conversions."
                        : "e.g. Participated well in today's lab."
                  }
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-[#9CA3AF]">{body.length}/1200 · visible to this student&apos;s parents</span>
                  <button
                    type="button"
                    disabled={saving || !body.trim() || setupRequired}
                    onClick={save}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#C1121F] px-4 text-sm font-medium text-white hover:bg-[#A50F1A] disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save observation
                  </button>
                </div>

                <h4 className="mt-6 text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                  Earlier notes
                </h4>
                <ul className="mt-2 space-y-2">
                  {selectedNotes.length === 0 ? (
                    <li className="text-sm text-[#6B7280]">No notes yet for this student.</li>
                  ) : (
                    selectedNotes.map((o) => {
                      const k = KINDS.find((x) => x.id === o.kind) ?? KINDS[2];
                      return (
                        <li key={o.id} className="rounded-xl border border-[#E5E5E5] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", k.className)}>
                                {k.label}
                              </span>
                              {o.subjectName ? (
                                <span className="text-[11px] uppercase tracking-[0.04em] text-[#6B7280]">
                                  {o.subjectName}
                                </span>
                              ) : null}
                            </div>
                            {o.teacherId === teacherId ? (
                              <button
                                type="button"
                                aria-label="Delete observation"
                                onClick={() => remove(o.id)}
                                className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-[#FDF2F2] hover:text-[#C1121F]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : null}
                          </div>
                          <p className="mt-1.5 whitespace-pre-line text-sm text-[#111111]">{o.body}</p>
                          <p className="mt-1 text-xs text-[#6B7280]">
                            {o.teacherName} · {formatDate(o.createdAt)}
                          </p>
                        </li>
                      );
                    })
                  )}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
