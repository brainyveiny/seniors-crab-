"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { parseAdFreeVideoUrl } from "../studio/AdFreeVideoPlayer";
import {
  buildLiveClassStorageKey,
  extractSmartNotes,
  formatNotesMarkdown,
  formatTimestamp,
  normalizeSubjectKey,
  REVIEW_CATEGORY_LABELS,
  type ReviewCategory,
  type SavedLiveClassRecord,
} from "@/domain/seniors/live-class-notes";
import { normalizeClassRecordingReference } from "@/domain/seniors/class-recording-reference";
import type { SiteContext } from "@/application/hooks/use-site-context";
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  Search,
  Sparkles,
  Subtitles,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ensureActiveViewerScope, registerSeniorsCacheReset } from "@/shared/lib/seniors-client-cache-purge";
import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";

/** Live speech stays in memory; explicitly saved approved transcripts can survive a reload in this tab. */
const records = new Map<string, SavedLiveClassRecord>();
const listeners = new Set<() => void>();
let recordsViewer = "";
function notifyRecords() { for (const listener of listeners) listener(); }
registerSeniorsCacheReset(() => {
  records.clear();
  recordsViewer = "";
  notifyRecords();
});

function subscribeRecords(listener: () => void) {
  listeners.add(listener);
  const check = () => { ensureActiveViewerScope(); listener(); };
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  window.addEventListener("storage", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
    window.removeEventListener("storage", check);
    document.removeEventListener("visibilitychange", check);
  };
}
// Identity uses a canonical video reference, never a bearer/signed URL.
// Explicit empty video means the selected period (or a manual transcript).
// Undefined means the most recently saved transcript for a subject summary.
export function canonicalTranscriptVideo(raw: string): string | null {
  if (!raw) return "";
  const native = normalizeClassRecordingReference(raw);
  if (native) return native;
  const parsed = parseAdFreeVideoUrl(raw);
  if (parsed.kind !== "youtube" || !parsed.videoId) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password) return null;
    return `https://youtu.be/${parsed.videoId}`;
  } catch { return null; }
}
function subjectKey(tenant: string, subject: string) {
  return JSON.stringify([tenant.toLowerCase(), normalizeSubjectKey(subject)]);
}
function recordKey(tenant: string, subject: string, video: string, periodId?: string) {
  return JSON.stringify([subjectKey(tenant, subject), video || null, video ? null : periodId || null]);
}
const latestKeys = new Map<string, string>();
registerSeniorsCacheReset(() => latestKeys.clear());
const storageKey = (viewer: string, key: string) => "seniors-live-class-notes:v3:" + JSON.stringify([viewer, key]);
const latestStorageKey = (viewer: string, key: string) => "seniors-live-class-notes:v3:latest:" + JSON.stringify([viewer, key]);
function scopeRecords(viewer: string) {
  if (viewer !== recordsViewer) {
    records.clear();
    latestKeys.clear();
    recordsViewer = viewer;
  }
}
export function readSavedLiveClassRecord(tenant: string, subjectName: string, videoUrl?: string, periodId?: string): SavedLiveClassRecord | null {
  const viewer = readSeniorsViewerId();
  if (!viewer) return null;
  scopeRecords(viewer);
  const summary = subjectKey(tenant, subjectName);
  const canonical = videoUrl === undefined ? undefined : canonicalTranscriptVideo(videoUrl);
  if (canonical === null) return null;
  try {
    let key = canonical === undefined
      ? latestKeys.get(summary) || sessionStorage.getItem(latestStorageKey(viewer, summary))
      : recordKey(tenant, subjectName, canonical, periodId);
    const existing = key ? records.get(key) : undefined;
    if (existing) return existing;
    let raw = key ? sessionStorage.getItem(storageKey(viewer, key)) : null;
    if (!raw) {
      // Preserve the last v2 transcript for this viewer when its recording
      // identity is known. Never guess a historical period/recording.
      const legacyRaw = sessionStorage.getItem("seniors-live-class-notes:v2:" + JSON.stringify([viewer, summary]));
      if (!legacyRaw) return null;
      const legacy = JSON.parse(legacyRaw) as SavedLiveClassRecord;
      const legacyVideo = canonicalTranscriptVideo(legacy.videoUrl ?? "");
      if (legacy.source !== "transcript" || !Array.isArray(legacy.cues) ||
        legacyVideo === null || subjectKey(tenant, legacy.subject) !== summary ||
        (canonical !== undefined && (legacyVideo !== canonical || (!canonical && periodId)))) return null;
      key = recordKey(tenant, subjectName, legacyVideo);
      raw = JSON.stringify({ ...legacy, videoUrl: legacyVideo || undefined });
      try {
        sessionStorage.setItem(storageKey(viewer, key), raw);
        if (!sessionStorage.getItem(latestStorageKey(viewer, summary))) {
          sessionStorage.setItem(latestStorageKey(viewer, summary), key);
        }
      } catch { /* retain the legacy copy if storage is unavailable */ }
    }
    if (!key) return null;
    const saved = JSON.parse(raw) as SavedLiveClassRecord;
    const storedVideo = canonicalTranscriptVideo(saved.videoUrl ?? "");
    if (storedVideo === null || saved.source !== "transcript" || !Array.isArray(saved.cues) ||
      recordKey(tenant, saved.subject, storedVideo, saved.periodId) !== key ||
      subjectKey(tenant, saved.subject) !== summary) return null;
    records.set(key, saved);
    if (canonical === undefined) latestKeys.set(summary, key);
    return saved;
  } catch { return null; }
}
export function saveLiveClassRecord(tenant: string, record: SavedLiveClassRecord, expectedViewer: string, explicitlySaved = false): boolean {
  const viewer = ensureActiveViewerScope();
  if (viewer === "anon" || viewer !== expectedViewer || record.source === "demo") return false;
  const video = canonicalTranscriptVideo(record.videoUrl ?? "");
  if (video === null) return false; // do not alias a signed/unsupported recording to a no-video transcript
  scopeRecords(viewer);
  const summary = subjectKey(tenant, record.subject);
  const safeRecord = { ...record, videoUrl: video || undefined };
  const key = recordKey(tenant, record.subject, video, record.periodId);
  records.set(key, safeRecord);
  latestKeys.set(summary, key);
  let saved = true;
  if (explicitlySaved && record.source === "transcript") {
    try {
      sessionStorage.setItem(storageKey(viewer, key), JSON.stringify(safeRecord));
      sessionStorage.setItem(latestStorageKey(viewer, summary), key);
    } catch { saved = false; }
  }
  notifyRecords();
  return saved;
}
export function RecordedClassCaptionsCard({
  ctx,
  subjectName,
  teacherName,
  defaultExpanded = false,
  compact = false,
  recordingUrl,
  recordingTitle,
}: {
  ctx: SiteContext;
  subjectName: string;
  teacherName?: string;
  defaultExpanded?: boolean;
  compact?: boolean;
  /** The exact recording on a topic, rather than the subject summary. */
  recordingUrl?: string;
  recordingTitle?: string;
}) {
  const savedRecord = useSyncExternalStore(subscribeRecords, () => readSavedLiveClassRecord(ctx.tenant, subjectName, recordingUrl), () => null);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [view, setView] = useState<"notes" | "captions">("notes");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);

  // Never restore the older school-wide storage entry to a different student.
  useEffect(() => {
    try { window.localStorage.removeItem(buildLiveClassStorageKey(ctx.tenant)); } catch { /* storage unavailable */ }
  }, [ctx.tenant]);

  const cues = useMemo(() => {
    if (savedRecord?.cues && savedRecord.cues.length > 0) {
      return savedRecord.cues;
    }
    return [];
  }, [savedRecord, subjectName, teacherName]);

  const activeTeacher = savedRecord?.teacher || teacherName || "Class Teacher";
  const videoUrl = savedRecord?.videoUrl || (recordingUrl && canonicalTranscriptVideo(recordingUrl)) || "";
  const parsedVideo = useMemo(
    () => (videoUrl ? parseAdFreeVideoUrl(videoUrl) : null),
    [videoUrl],
  );

  const notes = useMemo(() => extractSmartNotes(cues, Number.POSITIVE_INFINITY), [cues]);

  const filteredCues = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cues;
    return cues.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        c.speaker.toLowerCase().includes(q) ||
        formatTimestamp(c.startSec).includes(q),
    );
  }, [cues, search]);

  const replayHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set("subject", subjectName);
    if (activeTeacher) params.set("teacher", activeTeacher);
    if (savedRecord?.room) params.set("room", savedRecord.room);
    if (savedRecord?.periodId) params.set("periodId", savedRecord.periodId);
    if (videoUrl) params.set("video", videoUrl);
    return ctx.sitePath(`student/classes/live?${params.toString()}`);
  }, [ctx, subjectName, activeTeacher, savedRecord?.room, savedRecord?.periodId, videoUrl]);

  const handleCopy = async () => {
    const md = formatNotesMarkdown(
      {
        subject: subjectName,
        teacher: activeTeacher,
        room: savedRecord?.room,
        periodLabel: savedRecord?.periodLabel,
        videoUrl: videoUrl || undefined,
      },
      cues,
      notes,
    );
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const md = formatNotesMarkdown(
      {
        subject: subjectName,
        teacher: activeTeacher,
        room: savedRecord?.room,
        periodLabel: savedRecord?.periodLabel,
        videoUrl: videoUrl || undefined,
      },
      cues,
      notes,
    );
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${subjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "class"}-recorded-notes.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const sourceLabel = savedRecord
    ? savedRecord.source === "mic"
      ? "Saved from Live Mic"
      : savedRecord.source === "transcript"
        ? recordingUrl ? "Saved Transcript" : "Latest saved subject transcript"
        : "Saved Live Session"
    : "No saved transcript";

  return (
    <div className={`${cardStyles.surface} ${cardStyles.purple} rounded-2xl border shadow-sm overflow-hidden`}>
      {/* Header */}
      <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${compact ? "p-4" : "p-5"}`}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700 border border-purple-200/70">
            <Subtitles className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {recordingTitle || subjectName} — Recorded Class Captions & Smart Notes
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-700 border border-purple-200">
                <Sparkles className="h-2.5 w-2.5" />
                {sourceLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {cues.length === 0 ? "Import the approved transcript to see notes for this class." : <>{cues.length} caption lines · {notes.keyTakeaways.length} takeaways ·{" "}
              {notes.questionsAsked.length} questions · {notes.actionItems.length} exam/homework items</>}
              {savedRecord?.savedAt
                ? ` · Synced ${new Date(savedRecord.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={replayHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700"
          >
            <Video className="h-3.5 w-3.5" />
            {videoUrl ? "Open Recording" : "Open Class Notes"}
            <ExternalLink className="h-3 w-3 opacity-80" />
          </Link>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {expanded ? (
              <>
                Hide Notes <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Read Full Notes <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expanded Body */}
      {expanded && (
        <div className="border-t border-slate-100 bg-white/70 p-4 sm:p-5 space-y-4">
          {/* Optional embedded recorded video when saved from Live Class */}
          {parsedVideo?.kind === "youtube" && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 aspect-video max-h-[320px] w-full">
              <iframe
                src={parsedVideo.embedUrl}
                title={`${subjectName} recorded lecture`}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )}

          {parsedVideo?.kind === "video" && (
            <video src={parsedVideo.embedUrl} controls playsInline preload="metadata"
              aria-label={`${subjectName} recorded lecture`}
              className="aspect-video max-h-[320px] w-full rounded-xl bg-black object-contain" />
          )}
          {cues.length === 0 ? <p className="text-xs text-slate-600">No captions or notes have been saved for this recording.</p> : <>
          {/* Switcher + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setView("notes")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  view === "notes"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Auto-Extracted Notes
              </button>
              <button
                type="button"
                onClick={() => setView("captions")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  view === "captions"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Subtitles className="h-3.5 w-3.5" />
                Full Captions ({cues.length})
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy .md"}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          </div>

          {view === "notes" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Key Takeaways */}
              <div className="rounded-xl border border-purple-200/70 bg-purple-50/40 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  What Teacher Taught ({notes.keyTakeaways.length})
                </div>
                <ul className="space-y-2">
                  {notes.keyTakeaways.map((item) => (
                    <li key={item.id} className="text-xs leading-relaxed text-slate-800">
                      <span className="mr-1.5 rounded bg-white px-1 py-0.5 font-mono text-[10px] font-semibold text-purple-700 border border-purple-200/60">
                        {item.timing === "estimated" ? "≈" : ""}{formatTimestamp(item.timeSec)}
                      </span>
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Questions Asked */}
              <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <HelpCircle className="h-3.5 w-3.5" />
                  Questions Asked ({notes.questionsAsked.length})
                </div>
                {notes.questionsAsked.length === 0 ? (
                  <p className="text-xs text-slate-500">No questions captured in this session.</p>
                ) : (
                  <ul className="space-y-2">
                    {notes.questionsAsked.map((item) => (
                      <li key={item.id} className="text-xs leading-relaxed text-slate-800">
                        <span className="mr-1.5 rounded bg-white px-1 py-0.5 font-mono text-[10px] font-semibold text-amber-700 border border-amber-200/60">
                          {item.timing === "estimated" ? "≈" : ""}{formatTimestamp(item.timeSec)}
                        </span>
                        {item.text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Exam & Homework Focus */}
              <div className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                  <CheckSquare className="h-3.5 w-3.5" />
Transcript review cues
                </div>
                <p className="text-[11px] text-slate-600">Confirm with your teacher. Past-paper mentions are not verified matches.</p>
                {(Object.keys(REVIEW_CATEGORY_LABELS) as ReviewCategory[]).map((kind) => (
                  <section key={kind} className="space-y-1">
                    <h4 className="text-xs font-semibold text-rose-800">{REVIEW_CATEGORY_LABELS[kind]} ({notes.reviewGroups[kind].length})</h4>
                    {notes.reviewGroups[kind].length === 0 && <p className="text-[11px] text-slate-500">None captured.</p>}
                    <ul className="space-y-1">
                      {notes.reviewGroups[kind].map((item) => (
                        <li key={item.id} className="text-xs leading-relaxed text-slate-800">
                          <span className="mr-1.5 rounded bg-white px-1 py-0.5 font-mono text-[10px] text-rose-700">
                            {item.timing === "estimated" ? "≈" : ""}{formatTimestamp(item.timeSec)}
                          </span>
                          {item.text}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}

              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search class captions..."
                  aria-label="Search recorded class captions"
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
                {filteredCues.map((cue) => (
                  <div
                    key={cue.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2"
                  >
                    <span className="mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                      {cue.timing === "estimated" ? "≈" : ""}{formatTimestamp(cue.startSec)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {cue.speaker}
                      </span>
                      <p className="text-xs leading-relaxed text-slate-800">
                        {cue.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          </>}
        </div>
      )}
    </div>
  );
}
