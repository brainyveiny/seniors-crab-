"use client";

/**
 * Admin view of the school's academic twin: Class → Subject → Chapter → Topic,
 * with teacher assignments, content readiness and upcoming exam schedules.
 * Admins can add, rename and remove chapters and topics.
 */
import cardStyles from "../shared/outlined-card.module.css";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BookOpen, CalendarDays, ChevronDown, ChevronRight, Plus, Users } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { SeniorsEmptyState } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { SafeRowActions } from "@/presentation/components/templates/seniors/school-admin/PeopleTableTools";
import type { CurriculumAdminData } from "@/infrastructure/seniors/seniors-curriculum-admin";
import { formatDate } from "@/shared/lib/format-date";

type ClassItem = CurriculumAdminData["classes"][number];
type SubjectItem = ClassItem["subjects"][number];
type ChapterItem = SubjectItem["chapters"][number];
type TopicItem = ChapterItem["topics"][number];

const INPUT =
  "h-10 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[var(--sp-brand)] focus:outline-none";
const BTN =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#111111] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60";
const BTN_GHOST =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F8F8F6] disabled:opacity-60";

const STATUS_STYLE: Record<string, string> = {
  complete: "bg-[#ECFDF3] text-[#15803D]",
  in_progress: "bg-[#FEF3C7] text-[#B45309]",
  missing: "bg-[#F4F4F5] text-[#52525B]",
};
const STATUS_LABEL: Record<string, string> = {
  complete: "Complete",
  in_progress: "In progress",
  missing: "Missing",
};

async function curriculumPost<T>(tenant: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/tenants/${tenant}/seniors/school-admin/curriculum`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

function subjectStats(subject: SubjectItem) {
  let topics = 0;
  let complete = 0;
  for (const ch of subject.chapters) {
    topics += ch.topics.length;
    complete += ch.topics.filter((t) => t.contentStatus === "complete").length;
  }
  return { topics, complete, chapters: subject.chapters.length };
}

export function SchoolAdminCurriculumPanel({ data }: { data: CurriculumAdminData }) {
  const ctx = useSeniorsSite();
  const [classes, setClasses] = useState(data.classes);
  const [classId, setClassId] = useState(data.classes[0]?.id ?? "");
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const active = useMemo(() => classes.find((c) => c.id === classId) ?? null, [classes, classId]);

  function patchSubject(subjectId: string, fn: (s: SubjectItem) => SubjectItem) {
    setClasses((prev) =>
      prev.map((c) => ({
        ...c,
        subjects: c.subjects.map((s) => (s.id === subjectId ? fn(s) : s)),
      })),
    );
  }

  async function run<T>(body: Record<string, unknown>, apply: (json: T) => void) {
    setBusy(true);
    setError("");
    try {
      const json = await curriculumPost<T>(ctx.tenant, body);
      apply(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  if (classes.length === 0) {
    return (
      <SeniorsEmptyState
        title="No classes yet"
        description="Create classes and subjects on the Classes page, then manage chapters and topics here."
      />
    );
  }

  return (
    <div className="space-y-4">
      {!data.academicYearSet ? (
        <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]">
          No active academic year is set, so new topics can&apos;t be created yet.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Classes">
        {classes.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === classId}
            onClick={() => {
              setClassId(c.id);
              setOpenSubject(null);
            }}
            className={`min-h-[40px] rounded-full border px-4 text-sm font-semibold transition ${
              c.id === classId
                ? "border-[#111111] bg-[#111111] text-white"
                : "border-[#E5E5E5] bg-white text-[#374151] hover:bg-[#F8F8F6]"
            }`}
          >
            {`${c.name} ${c.section}`.trim()}
          </button>
        ))}
      </div>

      {error ? <p className="text-sm text-[#B91C1C]">{error}</p> : null}

      {active ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {active.subjects.length === 0 ? (
              <SeniorsEmptyState
                title="No subjects in this class"
                description="Add subjects to this class on the Classes page."
              />
            ) : (
              active.subjects.map((subject) => (
                <SubjectBlock
                  key={subject.id}
                  subject={subject}
                  open={openSubject === subject.id}
                  onToggle={() => setOpenSubject(openSubject === subject.id ? null : subject.id)}
                  busy={busy}
                  canCreateTopics={data.academicYearSet}
                  onCreateChapter={(name) =>
                    run<{ chapter: ChapterItem }>(
                      { action: "create-chapter", subjectId: subject.id, name },
                      (json) =>
                        patchSubject(subject.id, (s) => ({
                          ...s,
                          chapters: [...s.chapters, { ...json.chapter, topics: [] }],
                        })),
                    )
                  }
                  onRenameChapter={(chapterId, name) =>
                    run({ action: "update-chapter", chapterId, name }, () =>
                      patchSubject(subject.id, (s) => ({
                        ...s,
                        chapters: s.chapters.map((ch) => (ch.id === chapterId ? { ...ch, name } : ch)),
                      })),
                    )
                  }
                  onDeleteChapter={(chapterId) =>
                    run({ action: "delete-chapter", chapterId }, () =>
                      patchSubject(subject.id, (s) => ({
                        ...s,
                        chapters: s.chapters.filter((ch) => ch.id !== chapterId),
                      })),
                    )
                  }
                  onCreateTopic={(chapterId, title) =>
                    run<{ topic: TopicItem }>({ action: "create-topic", chapterId, title }, (json) =>
                      patchSubject(subject.id, (s) => ({
                        ...s,
                        chapters: s.chapters.map((ch) =>
                          ch.id === chapterId ? { ...ch, topics: [...ch.topics, json.topic] } : ch,
                        ),
                      })),
                    )
                  }
                  onRenameTopic={(chapterId, topicId, title) =>
                    run({ action: "update-topic", topicId, title }, () =>
                      patchSubject(subject.id, (s) => ({
                        ...s,
                        chapters: s.chapters.map((ch) =>
                          ch.id === chapterId
                            ? { ...ch, topics: ch.topics.map((t) => (t.id === topicId ? { ...t, title } : t)) }
                            : ch,
                        ),
                      })),
                    )
                  }
                  onDeleteTopic={(chapterId, topicId) =>
                    run({ action: "delete-topic", topicId }, () =>
                      patchSubject(subject.id, (s) => ({
                        ...s,
                        chapters: s.chapters.map((ch) =>
                          ch.id === chapterId
                            ? { ...ch, topics: ch.topics.filter((t) => t.id !== topicId) }
                            : ch,
                        ),
                      })),
                    )
                  }
                />
              ))
            )}
          </div>

          <aside className="space-y-3">
            <div className={`rounded-2xl border p-4 ${cardStyles.surface} ${cardStyles.purple}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
                  <CalendarDays className="h-4 w-4" /> Exam schedule
                </p>
                <Link
                  href={ctx.sitePath("school-admin/exams")}
                  className="text-xs font-semibold text-[var(--sp-brand-text)] hover:underline"
                >
                  Manage exams
                </Link>
              </div>
              {active.upcomingExams.length === 0 ? (
                <p className="mt-3 text-sm text-[#6B7280]">No upcoming exams for this class.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {active.upcomingExams.map((e) => (
                    <li key={e.id} className="rounded-lg bg-[#F8F8F6] px-3 py-2">
                      <p className="text-sm font-medium text-[#111111]">{e.title}</p>
                      <p className="text-xs text-[#6B7280]">
                        {[e.subjectName, formatDate(new Date(e.examAt)), e.schoolWide ? "School-wide" : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-2xl border border-[#E5E5E5] bg-white p-4 text-sm text-[#6B7280]">
              Teachers author topic content in Topic Studio. Assign teachers to subjects on the
              Teachers page.
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function InlineAdd({
  placeholder,
  label,
  busy,
  onSubmit,
}: {
  placeholder: string;
  label: string;
  busy: boolean;
  onSubmit: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.trim()) return;
        onSubmit(value.trim());
        setValue("");
      }}
    >
      <input
        className={INPUT}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <button type="submit" className={BTN} disabled={busy || !value.trim()}>
        <Plus className="h-3.5 w-3.5" />
        {label}
      </button>
    </form>
  );
}

function SubjectBlock({
  subject,
  open,
  onToggle,
  busy,
  canCreateTopics,
  onCreateChapter,
  onRenameChapter,
  onDeleteChapter,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic,
}: {
  subject: SubjectItem;
  open: boolean;
  onToggle: () => void;
  busy: boolean;
  canCreateTopics: boolean;
  onCreateChapter: (name: string) => void;
  onRenameChapter: (chapterId: string, name: string) => void;
  onDeleteChapter: (chapterId: string) => void;
  onCreateTopic: (chapterId: string, title: string) => void;
  onRenameTopic: (chapterId: string, topicId: string, title: string) => void;
  onDeleteTopic: (chapterId: string, topicId: string) => void;
}) {
  const stats = subjectStats(subject);
  const pct = stats.topics ? Math.round((stats.complete / stats.topics) * 100) : 0;
  return (
    <div className="overflow-hidden rounded-2xl border border-[#E5E5E5] bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#F8F8F6]"
      >
        {open ? <ChevronDown className="h-4 w-4 text-[#6B7280]" /> : <ChevronRight className="h-4 w-4 text-[#6B7280]" />}
        <BookOpen className="h-4 w-4 text-[#111111]" />
        <span className="flex-1">
          <span className="block text-sm font-semibold text-[#111111]">{subject.name}</span>
          <span className="block text-xs text-[#6B7280]">
            {stats.chapters} chapter{stats.chapters === 1 ? "" : "s"} · {stats.topics} topic
            {stats.topics === 1 ? "" : "s"} · {pct}% content complete
          </span>
        </span>
        <span className="hidden items-center gap-1 text-xs text-[#6B7280] sm:inline-flex">
          <Users className="h-3.5 w-3.5" />
          {subject.teachers.length > 0 ? subject.teachers.map((t) => t.name).join(", ") : "No teacher assigned"}
        </span>
      </button>
      {open ? (
        <div className="space-y-3 border-t border-[#F3F3F0] px-4 py-4">
          {subject.chapters.length === 0 ? (
            <p className="text-sm text-[#6B7280]">No chapters yet.</p>
          ) : (
            subject.chapters.map((ch) => (
              <ChapterBlock
                key={ch.id}
                chapter={ch}
                busy={busy}
                canCreateTopics={canCreateTopics}
                onRename={(name) => onRenameChapter(ch.id, name)}
                onDelete={() => onDeleteChapter(ch.id)}
                onCreateTopic={(title) => onCreateTopic(ch.id, title)}
                onRenameTopic={(topicId, title) => onRenameTopic(ch.id, topicId, title)}
                onDeleteTopic={(topicId) => onDeleteTopic(ch.id, topicId)}
              />
            ))
          )}
          <InlineAdd placeholder="New chapter name" label="Add chapter" busy={busy} onSubmit={onCreateChapter} />
        </div>
      ) : null}
    </div>
  );
}

function ChapterBlock({
  chapter,
  busy,
  canCreateTopics,
  onRename,
  onDelete,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic,
}: {
  chapter: ChapterItem;
  busy: boolean;
  canCreateTopics: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
  onCreateTopic: (title: string) => void;
  onRenameTopic: (topicId: string, title: string) => void;
  onDeleteTopic: (topicId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(chapter.name);
  return (
    <div className="rounded-xl border border-[#E5E5E5] bg-[#F8F8F6]/60">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        {editing ? (
          <form
            className="flex flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) onRename(name.trim());
              setEditing(false);
            }}
          >
            <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} aria-label="Chapter name" />
            <button type="submit" className={BTN} disabled={busy}>Save</button>
            <button type="button" className={BTN_GHOST} onClick={() => setEditing(false)}>Cancel</button>
          </form>
        ) : (
          <>
            <p className="flex-1 text-sm font-semibold text-[#111111]">
              Chapter {chapter.number}: {chapter.name}
            </p>
            <SafeRowActions
              busy={busy}
              name={`chapter ${chapter.name} and its ${chapter.topics.length} topics`}
              onEdit={() => {
                setName(chapter.name);
                setEditing(true);
              }}
              onDelete={onDelete}
            />
          </>
        )}
      </div>
      <ul className="divide-y divide-[#E5E5E5] border-t border-[#E5E5E5] bg-white">
        {chapter.topics.map((t) => (
          <TopicRow
            key={t.id}
            topic={t}
            busy={busy}
            onRename={(title) => onRenameTopic(t.id, title)}
            onDelete={() => onDeleteTopic(t.id)}
          />
        ))}
        {canCreateTopics ? (
          <li className="px-3 py-2">
            <InlineAdd placeholder="New topic title" label="Add topic" busy={busy} onSubmit={onCreateTopic} />
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function TopicRow({
  topic,
  busy,
  onRename,
  onDelete,
}: {
  topic: TopicItem;
  busy: boolean;
  onRename: (title: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(topic.title);
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      {editing ? (
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) onRename(title.trim());
            setEditing(false);
          }}
        >
          <input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Topic title" />
          <button type="submit" className={BTN} disabled={busy}>Save</button>
          <button type="button" className={BTN_GHOST} onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : (
        <>
          <span className="flex-1 text-sm text-[#374151]">
            <span className="mr-1 text-[#9CA3AF]">{topic.number}</span>
            {topic.title}
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[topic.contentStatus] ?? STATUS_STYLE.missing}`}>
            {STATUS_LABEL[topic.contentStatus] ?? topic.contentStatus}
          </span>
          <span className="text-[11px] text-[#9CA3AF]">
            {topic.published ? "Published" : "Not published"} · {topic.contentCount} block
            {topic.contentCount === 1 ? "" : "s"}
          </span>
          <SafeRowActions
            busy={busy}
            name={`topic ${topic.title}`}
            onEdit={() => {
              setTitle(topic.title);
              setEditing(true);
            }}
            onDelete={onDelete}
          />
        </>
      )}
    </li>
  );
}
