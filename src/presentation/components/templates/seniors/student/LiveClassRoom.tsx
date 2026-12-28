"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { parseAdFreeVideoUrl } from "../studio/AdFreeVideoPlayer";
import { canonicalTranscriptVideo, readSavedLiveClassRecord, saveLiveClassRecord } from "./RecordedClassCaptionsCard";
import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";
import type { SiteContext } from "@/application/hooks/use-site-context";
import {
  extractSmartNotes,
  formatNotesMarkdown,
  formatTimestamp,
  getDefaultLessonCues,
  parseTranscript,
  type CaptionCue,
  type NoteItem,
  type ReviewCategory,
  REVIEW_CATEGORY_LABELS,
} from "@/domain/seniors/live-class-notes";
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Download,
  FileText,
  HelpCircle,
  Link2,
  ListTree,
  MapPin,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Subtitles,
  Upload,
  User,
  Video,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type CaptionSource = "none" | "demo" | "transcript" | "mic";
type NoteTab = "all" | "takeaways" | "questions" | "actions" | "moments" | ReviewCategory;

export interface LiveClassInitialMeta {
  periodId?: string;
  subject: string;
  teacher?: string;
  room?: string;
  startTime?: string;
  endTime?: string;
  initialVideoUrl?: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function buildSyncedEmbedUrl(rawUrl: string): {
  kind: "youtube" | "video" | "invalid";
  embedUrl: string;
  videoId?: string;
} {
  const parsed = parseAdFreeVideoUrl(rawUrl);
  if (parsed.kind === "youtube") {
    try {
      const u = new URL(parsed.embedUrl);
      u.searchParams.set("enablejsapi", "1");
      if (typeof window !== "undefined") {
        u.searchParams.set("origin", window.location.origin);
      }
      return { ...parsed, embedUrl: u.toString() };
    } catch {
      return parsed;
    }
  }
  return parsed;
}

export function LiveClassRoom({
  ctx,
  initial,
}: {
  ctx: SiteContext;
  initial: LiveClassInitialMeta;
}) {
  const viewerRef = useRef("");
  useEffect(() => { viewerRef.current = readSeniorsViewerId(); }, []);
  const subject = initial.subject || "Live Class";
  const teacher = initial.teacher || "Class Teacher";
  const periodLabel =
    initial.startTime && initial.endTime
      ? `${initial.startTime} – ${initial.endTime}`
      : initial.startTime || undefined;

  const safeInitialVideo = useMemo(
    () => canonicalTranscriptVideo(initial.initialVideoUrl ?? "") || "",
    [initial.initialVideoUrl],
  );

  // Video URL state
  const [videoDraft, setVideoDraft] = useState(safeInitialVideo);
  const [activeVideoUrl, setActiveVideoUrl] = useState(safeInitialVideo);
  const recordingGeneration = useRef(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const youtubeRef = useRef<HTMLIFrameElement | null>(null);

  const parsedVideo = useMemo(
    () => (activeVideoUrl ? buildSyncedEmbedUrl(activeVideoUrl) : null),
    [activeVideoUrl],
  );

  // Caption source state
  const defaultCues = useMemo(
    () => getDefaultLessonCues(subject, teacher),
    [subject, teacher],
  );
  const [source, setSource] = useState<CaptionSource>("none");
  const [customCues, setCustomCues] = useState<CaptionCue[]>([]);
  const [micCues, setMicCues] = useState<CaptionCue[]>([]);
  const [micInterim, setMicInterim] = useState("");
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [showTranscriptDrawer, setShowTranscriptDrawer] = useState(false);
  const [transcriptInput, setTranscriptInput] = useState("");
  const [transcriptMessage, setTranscriptMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const micStartTimeRef = useRef<number>(0);

  // Playback / caption clock state
  const [isPlaying, setIsPlaying] = useState(!safeInitialVideo);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);

  // UI filters & actions
  const [searchQuery, setSearchQuery] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [noteTab, setNoteTab] = useState<NoteTab>("all");
  const [copied, setCopied] = useState(false);
  const [savedToLearn, setSavedToLearn] = useState(false);

  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const activeCueRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cues = useMemo<CaptionCue[]>(() => {
    if (source === "transcript" && customCues.length > 0) return customCues;
    if (source === "mic") return micCues;
    return source === "demo" ? defaultCues : [];
  }, [source, customCues, micCues, defaultCues]);

  // Restore only an explicitly associated record in this same viewer tab.
  useEffect(() => {
    const saved = readSavedLiveClassRecord(ctx.tenant, subject, safeInitialVideo, initial.periodId);
    if (saved?.source === "transcript" && saved.cues.length) {
      setCustomCues(saved.cues);
      setSource("transcript");
    }
  }, [ctx.tenant, subject, safeInitialVideo, initial.periodId]);

  const totalDuration = useMemo(() => {
    if (cues.length === 0) return 0;
    return cues[cues.length - 1].endSec;
  }, [cues]);

  // Local clock drives demo & pasted transcript cues smoothly even when YouTube is cross-origin
  useEffect(() => {
    if (!isPlaying || source === "mic" || totalDuration <= 0) return;
    if (parsedVideo?.kind === "video") return; // native <video> drives time directly
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.25 * playbackRate;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return totalDuration;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackRate, source, totalDuration, parsedVideo?.kind]);

  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = playbackRate; }, [playbackRate, activeVideoUrl]);

  // Best-effort YouTube iframe postMessage time sync
  useEffect(() => {
    if (parsedVideo?.kind !== "youtube") return;
    const onMessage = (ev: MessageEvent) => {
      if (
        ev.source !== youtubeRef.current?.contentWindow ||
        typeof ev.origin !== "string" ||
        !/^https:\/\/www\.youtube(?:-nocookie)?\.com$/i.test(ev.origin)
      ) {
        return;
      }
      if (typeof ev.data !== "string") return;
      try {
        const payload = JSON.parse(ev.data) as {
          event?: string;
          info?: { currentTime?: number; playerState?: number };
        };
        if (payload?.event === "infoDelivery" && typeof payload.info?.currentTime === "number") {
          const t = payload.info.currentTime;
          if (Number.isFinite(t) && t >= 0) {
            setCurrentTime(Math.min(t, totalDuration || t));
          }
        }
        if (payload?.event === "infoDelivery" && typeof payload.info?.playerState === "number") {
          if (payload.info.playerState === 1) setIsPlaying(true);
          if (payload.info.playerState === 2 || payload.info.playerState === 0) setIsPlaying(false);
        }
      } catch {
        // Ignore unrelated postMessage frames
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [parsedVideo?.kind, totalDuration]);

  // Stop Web Speech API cleanly on unmount or source switch
  const stopMic = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setMicActive(false);
    setMicInterim("");
  }, []);

  useEffect(() => () => { recordingGeneration.current++; stopMic(); }, [stopMic]);

  const startMic = useCallback(() => {
    setMicError(null);
    if (process.env.NEXT_PUBLIC_SENIORS_ENABLE_LIVE_MIC !== "true") {
      setMicError("Live microphone capture is disabled until school consent and speech-provider privacy review. Paste an approved transcript instead.");
      return;
    }
    if (!window.confirm("Your browser may send microphone audio to its speech-recognition provider. Only continue with permission from everyone being recorded.")) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(
        "Live mic captions require Chrome or Edge (Web Speech API is not supported in this browser). You can still paste a .vtt / .srt transcript.",
      );
      return;
    }
    stopMic();
    setSource("mic");
    setIsPlaying(false);
    if (!micStartTimeRef.current) {
      micStartTimeRef.current = Date.now();
    }

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (ev) => {
      let interim = "";
      const finalized: string[] = [];
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        const text = res?.[0]?.transcript?.trim() ?? "";
        if (!text) continue;
        if (res.isFinal) finalized.push(text);
        else interim += `${text} `;
      }
      setMicInterim(interim.trim());
      if (finalized.length > 0) {
        const elapsed = Math.max(0, Math.floor((Date.now() - micStartTimeRef.current) / 1000));
        setCurrentTime(elapsed);
        setMicCues((prev) => [
          ...prev,
          ...finalized.map((text, idx) => ({
            id: `mic-${prev.length + idx + 1}-${Date.now()}`,
            startSec: elapsed,
            endSec: elapsed + 5,
            speaker: teacher,
            text,
          })),
        ]);
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === "not-allowed") {
        setMicError("Microphone permission was denied. Allow mic access in your browser to capture live speech.");
      } else if (ev.error && ev.error !== "aborted") {
        setMicError(`Mic caption error: ${ev.error}`);
      }
      setMicActive(false);
    };

    recognition.onend = () => {
      setMicActive(false);
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setMicActive(true);
    } catch {
      setMicError("Could not start microphone captions. Please try again.");
      setMicActive(false);
    }
  }, [stopMic, teacher]);

  // Active cue lookup
  const activeCueIndex = useMemo(() => {
    if (cues.length === 0) return -1;
    if (source === "mic") return cues.length - 1;
    for (let i = cues.length - 1; i >= 0; i -= 1) {
      if (currentTime >= cues[i].startSec) return i;
    }
    return 0;
  }, [cues, currentTime, source]);

  const activeCue = activeCueIndex >= 0 ? cues[activeCueIndex] : null;
  const nextCue =
    source !== "mic" && activeCueIndex >= 0 && activeCueIndex + 1 < cues.length
      ? cues[activeCueIndex + 1]
      : null;

  // Auto-scroll transcript to keep active caption in view
  useEffect(() => {
    if (!autoScroll || searchQuery.trim() || !activeCueRef.current) return;
    activeCueRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeCueIndex, autoScroll, searchQuery]);

  // Live smart notes extracted deterministically from captions seen so far
  const smartNotes = useMemo(() => {
    const cutoff = source === "mic" ? Number.POSITIVE_INFINITY : currentTime;
    return extractSmartNotes(cues, cutoff);
  }, [cues, currentTime, source]);

  const filteredCues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cues;
    return cues.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        c.speaker.toLowerCase().includes(q) ||
        formatTimestamp(c.startSec).includes(q),
    );
  }, [cues, searchQuery]);

  const visibleNotes = useMemo<NoteItem[]>(() => {
    if (noteTab === "takeaways") return smartNotes.keyTakeaways;
    if (noteTab === "questions") return smartNotes.questionsAsked;
    if (noteTab === "actions") return smartNotes.actionItems;
    if (noteTab === "moments") return smartNotes.moments;
    if (noteTab !== "all") return smartNotes.reviewGroups[noteTab];
    return [
      ...smartNotes.actionItems,
      ...smartNotes.questionsAsked,
      ...smartNotes.keyTakeaways,
    ].sort((a, b) => a.timeSec - b.timeSec);
  }, [noteTab, smartNotes]);

  const handleLoadVideo = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = videoDraft.trim();
    if (!raw) {
      recordingGeneration.current++;
      stopMic();
      setCustomCues([]);
      setSource("none");
      setActiveVideoUrl("");
      setVideoError(null);
      return;
    }
    const parsed = parseAdFreeVideoUrl(raw);
    if (parsed.kind === "invalid" || canonicalTranscriptVideo(raw) === null) {
      setVideoError(
        "Enter a supported YouTube link or school-approved recording URL without credentials or signed query parameters.",
      );
      return;
    }
    if (canonicalTranscriptVideo(raw) !== canonicalTranscriptVideo(activeVideoUrl)) {
      recordingGeneration.current++;
      stopMic();
      const existing = readSavedLiveClassRecord(ctx.tenant, subject, raw, initial.periodId);
      setCustomCues(existing?.source === "transcript" ? existing.cues : []);
      setTranscriptInput("");
      setSource(existing?.source === "transcript" ? "transcript" : "none");
    }
    setVideoError(null);
    setActiveVideoUrl(canonicalTranscriptVideo(raw) || "");
    setCurrentTime(0);
    setIsPlaying(parsed.kind !== "video");
  };

  const handleClearVideo = () => {
    recordingGeneration.current++;
    stopMic();
    setCustomCues([]);
    setSource("none");
    setVideoDraft("");
    setActiveVideoUrl("");
    setVideoError(null);
  };

  const handleApplyTranscript = () => {
    recordingGeneration.current++;
    const parsed = parseTranscript(transcriptInput, teacher);
    if (parsed.length === 0) {
      setTranscriptMessage("No captions found. Paste WebVTT (.vtt), SRT (.srt), YouTube timestamps, or plain text lines.");
      return;
    }
    stopMic();
    setCustomCues(parsed);
    setSource("transcript");
    setCurrentTime(0);
    setIsPlaying(parsedVideo?.kind !== "video" || Boolean(videoRef.current && !videoRef.current.paused));
    setTranscriptMessage(`Loaded ${parsed.length} caption cues. ${parsed.some((cue) => cue.timing === "estimated") ? "Plain text uses estimated timing, not synced captions." : "Review timing and text against the actual recording."}`);
    setShowTranscriptDrawer(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setTranscriptMessage("Transcript file must be under 1 MB.");
      return;
    }
    const reader = new FileReader();
    const generation = ++recordingGeneration.current;
    reader.onload = () => {
      if (generation !== recordingGeneration.current || readSeniorsViewerId() !== viewerRef.current) return;
      const content = typeof reader.result === "string" ? reader.result : "";
      setTranscriptInput(content);
      const parsed = parseTranscript(content, teacher);
      if (parsed.length > 0) {
        stopMic();
        setCustomCues(parsed);
        setSource("transcript");
        setCurrentTime(0);
        setIsPlaying(parsedVideo?.kind !== "video" || Boolean(videoRef.current && !videoRef.current.paused));
        setTranscriptMessage(`Uploaded ${file.name} (${parsed.length} cues).`);
        setShowTranscriptDrawer(false);
      } else {
        setTranscriptMessage(`Could not parse any captions from ${file.name}.`);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleSeek = (sec: number) => {
    const clamped = Math.max(0, Math.min(sec, totalDuration || sec));
    setCurrentTime(clamped);
    if (parsedVideo?.kind === "video" && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const persistToLearn = useCallback(
    (showToast = false) => {
      if (cues.length === 0 || (source !== "transcript" && source !== "mic")) return;
      const ok = saveLiveClassRecord(ctx.tenant, {
        subject,
        periodId: initial.periodId,
        teacher,
        room: initial.room,
        periodLabel,
        videoUrl: activeVideoUrl || undefined,
        source,
        cues,
        savedAt: new Date().toISOString(),
      }, viewerRef.current, showToast);
      if (!ok && showToast) {
        setTranscriptMessage("Could not save notes for this session. You can download the notes instead.");
      }
      if (ok && showToast) {
        setSavedToLearn(true);
        window.setTimeout(() => setSavedToLearn(false), 2600);
      }
    },
    [ctx.tenant, subject, teacher, initial.room, initial.periodId, periodLabel, activeVideoUrl, source, cues],
  );

  // Auto-sync live class captions & notes into Learn whenever cues or video URL change
  useEffect(() => {
    persistToLearn(false);
  }, [persistToLearn]);

  const handleCopyNotes = async () => {
    const md = formatNotesMarkdown(
      { subject, teacher, room: initial.room, periodLabel, videoUrl: activeVideoUrl || undefined },
      cues,
      smartNotes,
    );
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadNotes = () => {
    const md = formatNotesMarkdown(
      { subject, teacher, room: initial.room, periodLabel, videoUrl: activeVideoUrl || undefined },
      cues,
      smartNotes,
    );
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${subject.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "class"}-live-notes.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full space-y-5 pb-10">
      {/* ── Top Header & YouTube Loader ── */}
      <div className={`${cardStyles.surface} rounded-2xl border p-4 shadow-sm sm:p-5`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={ctx.sitePath("student/classes")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Classes
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 ring-1 ring-rose-200">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
                </span>
                Live Class
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                <Sparkles className="h-3 w-3" />
                Auto Notes Active
              </span>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {subject}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              {periodLabel && (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {periodLabel}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <User className="h-3.5 w-3.5 text-slate-400" />
                {teacher}
              </span>
              {initial.room && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {initial.room}
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleLoadVideo} className="flex w-full flex-col gap-2 lg:max-w-md">
            <label htmlFor="live-youtube-url" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              YouTube Lecture / Video URL
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="live-youtube-url"
                  type="text"
                  inputMode="url"
                  value={videoDraft}
                  onChange={(e) => setVideoDraft(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  aria-label="Class recording or YouTube URL"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {videoDraft && (
                  <button
                    type="button"
                    onClick={handleClearVideo}
                    aria-label="Clear video URL"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <Video className="h-3.5 w-3.5" />
                Load
              </button>
            </div>
            {videoError && <p className="text-xs font-medium text-rose-600">{videoError}</p>}
          </form>
        </div>
      </div>

      {/* ── Main Read-AI Theater: Video + Captions (Left) | Auto Notes (Right) ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-4 lg:col-span-8">
          {/* Video Stage */}
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-sm">
            <div className={parsedVideo?.kind === "youtube" || parsedVideo?.kind === "video" ? "relative aspect-video w-full" : "relative w-full sm:aspect-video"}>
              {parsedVideo?.kind === "youtube" ? (
                <iframe
                  ref={youtubeRef}
                  key={parsedVideo.embedUrl}
                  src={parsedVideo.embedUrl}
                  title={`${subject} live YouTube class`}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : parsedVideo?.kind === "video" ? (
                <video
                  ref={videoRef}
                  src={parsedVideo.embedUrl}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={`${subject} classroom recording`}
                  className="h-full w-full bg-black object-contain"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 p-6 text-center text-white">
                  <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
                    <Video className="h-7 w-7 text-rose-300" />
                  </div>
                  <p className="text-base font-semibold tracking-tight sm:text-lg">
                    {subject} — Live Orchestrated Stage
                  </p>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
                    Open a school-approved recording or YouTube lecture, then import its approved transcript. Sample Lecture is optional and clearly marked.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {isPlaying ? "Pause Caption Stream" : "Resume Caption Stream"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTranscriptDrawer(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Paste YouTube Transcript
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ── Prominent Live Captions Bar Directly Below Video ── */}
            <div
              className="border-t border-slate-800 bg-slate-900 px-4 py-3.5 text-white sm:px-5"
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    <Subtitles className="h-3 w-3" />
                    CC
                  </span>
                  <span className="font-semibold text-indigo-300">
                    {activeCue?.speaker || teacher}
                  </span>
                  <span className="font-mono text-slate-400">
                    {formatTimestamp(source === "mic" ? currentTime : activeCue?.startSec ?? currentTime)}
                  </span>
                  {micActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                      Listening
                    </span>
                  )}
                </div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  {source === "none" ? "No transcript loaded" : source === "demo"
                    ? "Sample Captions (not from video)"
                    : source === "transcript"
                      ? "Uploaded / Pasted Transcript"
                      : "Live Mic Captions"}
                </span>
              </div>

              <p className="mt-2 min-h-[2.75rem] text-sm font-medium leading-relaxed text-white sm:text-base">
                {source === "mic"
                  ? micInterim || activeCue?.text || "Click Start Mic and speak — live captions and notes will appear here immediately."
                  : source === "none" ? "Import the school-approved transcript for this recording." : activeCue?.text || "Press Play to start live captions."}
              </p>

              {nextCue && (
                <p className="mt-1 truncate text-xs text-slate-400">
                  Next: {nextCue.text}
                </p>
              )}

              {/* Playback / Sync Controls */}
              {source !== "mic" && totalDuration > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (parsedVideo?.kind === "video" && videoRef.current) {
                        if (videoRef.current.paused) void videoRef.current.play().catch(() => setIsPlaying(false));
                        else videoRef.current.pause();
                        return;
                      }
                      if (currentTime >= totalDuration) setCurrentTime(0);
                      setIsPlaying((p) => !p);
                    }}
                    aria-label={isPlaying ? "Pause captions" : "Play captions"}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSeek(0);
                      if (parsedVideo?.kind === "video" && videoRef.current) void videoRef.current.play().catch(() => setIsPlaying(false));
                      else setIsPlaying(true);
                    }}
                    aria-label="Restart captions"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={totalDuration}
                    step={0.5}
                    value={Math.min(currentTime, totalDuration)}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label="Caption timeline"
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-700 accent-indigo-400"
                  />
                  <span className="font-mono text-[11px] text-slate-300">
                    {formatTimestamp(currentTime)} / {formatTimestamp(totalDuration)}
                  </span>
                  <select
                    aria-label="Caption playback speed"
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(Number(e.target.value))}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 focus:outline-none"
                  >
                    <option value={0.75}>0.75x</option>
                    <option value={1}>1x</option>
                    <option value={1.25}>1.25x</option>
                    <option value={1.5}>1.5x</option>
                    <option value={2}>2x</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* ── Caption Source Switcher + Live Transcript List ── */}
          <div className={`${cardStyles.surface} rounded-2xl border p-4 shadow-sm`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    recordingGeneration.current++;
                    stopMic();
                    setActiveVideoUrl("");
                    setVideoDraft("");
                    setSource("demo");
                    setCurrentTime(0);
                    setIsPlaying(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    source === "demo"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Subtitles className="h-3.5 w-3.5" />
                  Sample Lecture
                </button>
                <button
                  type="button"
                  onClick={() => setShowTranscriptDrawer((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    source === "transcript" || showTranscriptDrawer
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Paste / Upload .vtt / .srt
                </button>
                <button
                  type="button"
                  onClick={() => (micActive ? stopMic() : startMic())}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    micActive
                      ? "bg-rose-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {micActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {micActive ? "Stop Mic" : "Live Mic"}
                </button>
              </div>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search transcript..."
                    aria-label="Search transcript"
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-7 pr-2.5 text-base text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none sm:w-48 sm:py-1 sm:text-xs"
                  />
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600">
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Auto-scroll
                </label>
              </div>
            </div>

            {micError && (
              <p className="mt-2.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 border border-amber-200">
                {micError}
              </p>
            )}

            {transcriptMessage && (
              <p className="mt-2.5 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800 border border-blue-200">
                {transcriptMessage}
              </p>
            )}

            {showTranscriptDrawer && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800">
                    Import YouTube captions or upload .vtt / .srt / .txt
                  </p>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".vtt,.srt,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Choose File
                    </button>
                  </div>
                </div>
                <textarea
                  value={transcriptInput}
                  onChange={(e) => setTranscriptInput(e.target.value)}
                  rows={5}
                  placeholder={"0:00 Good morning everyone...\n0:08 Photosynthesis converts light energy into glucose.\n0:16 Can anyone name the two energy carriers?"}
                  aria-label="Paste transcript text"
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Import a transcript you have permission to use. WebVTT and SRT include cue timings; plain text uses estimates. Automatic caption extraction is not active.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTranscriptDrawer(false)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyTranscript}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Sync Captions & Notes
                  </button>
                </div>
              </div>
            )}

            {/* Scrolling Transcript */}
            <div
              ref={transcriptContainerRef}
              className="mt-3 max-h-[340px] space-y-1.5 overflow-y-auto pr-1"
            >
              {filteredCues.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  {source === "mic"
                    ? "No live speech captured yet. Click Live Mic and start speaking."
                    : "No transcript lines match your search."}
                </p>
              ) : (
                filteredCues.map((cue) => {
                  const isActive = activeCue?.id === cue.id;
                  const isPast = source === "mic" || cue.startSec <= currentTime;
                  return (
                    <button
                      key={cue.id}
                      ref={isActive ? activeCueRef : null}
                      type="button"
                      onClick={() => handleSeek(cue.startSec)}
                      className={`flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition ${
                        isActive
                          ? "bg-blue-50 ring-1 ring-blue-200"
                          : isPast
                            ? "hover:bg-slate-50"
                            : "opacity-65 hover:bg-slate-50 hover:opacity-100"
                      }`}
                    >
                      <span
                        className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                          isActive
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {formatTimestamp(cue.startSec)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {cue.speaker}
                        </span>
                        <p
                          className={`text-xs leading-relaxed sm:text-[13px] ${
                            isActive ? "font-semibold text-slate-900" : "text-slate-700"
                          }`}
                        >
                          {cue.text}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Read-AI Automatic Smart Notes */}
        <aside className="lg:col-span-4">
          <div
            className={`${cardStyles.surface} ${cardStyles.purple} sticky top-4 flex flex-col rounded-2xl border shadow-sm`}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">Live Smart Notes</h2>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {smartNotes.totalCues} cues captured · {smartNotes.totalWords} words
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => persistToLearn(true)}
                  title="Save transcript and notes for this browser session; live microphone notes remain in memory"
                  aria-label="Save to Learn notes"
                  className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 transition hover:bg-purple-100"
                >
                  {savedToLearn ? <Check className="h-3 w-3 text-emerald-600" /> : <FileText className="h-3 w-3" />}
                  {savedToLearn ? "Saved" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={handleCopyNotes}
                  title="Copy Markdown notes"
                  aria-label="Copy notes"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadNotes}
                  title="Download .md notes"
                  aria-label="Download notes"
                  className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-purple-700"
                >
                  <Download className="h-3 w-3" />
                  .md
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-1 border-b border-slate-100 px-3 py-2.5">
              {(
                [
                  { id: "all", label: "All", count: smartNotes.keyTakeaways.length + smartNotes.questionsAsked.length + smartNotes.actionItems.length },
                  { id: "takeaways", label: "Taught", count: smartNotes.keyTakeaways.length },
                  { id: "questions", label: "Questions", count: smartNotes.questionsAsked.length },
                  { id: "exam", label: "Exam focus", count: smartNotes.reviewGroups.exam.length },
                  { id: "assignment", label: "Assignments", count: smartNotes.reviewGroups.assignment.length },
                  { id: "topic", label: "Topics", count: smartNotes.reviewGroups.topic.length },
                  { id: "past-paper", label: "Past papers", count: smartNotes.reviewGroups["past-paper"].length },
                  { id: "actions", label: "All tasks", count: smartNotes.actionItems.length },
                  { id: "moments", label: "Moments", count: smartNotes.moments.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setNoteTab(tab.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    noteTab === tab.id
                      ? "bg-purple-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 text-[10px] ${
                      noteTab === tab.id ? "bg-white/20 text-white" : "bg-white text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Notes Feed */}
            <div className="max-h-[520px] space-y-2.5 overflow-y-auto p-4">
              {visibleNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
                  <Sparkles className="mx-auto h-5 w-5 text-slate-400" />
                  <p className="mt-2 text-xs font-medium text-slate-600">
                    Waiting for more captions in this section…
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Caption excerpts appear here automatically. Confirm exam and assignment guidance with your teacher; past-paper mentions are not verified matches.
                  </p>
                </div>
              ) : (
                visibleNotes.map((item) => {
                  const badge =
                    item.kind in REVIEW_CATEGORY_LABELS
                      ? { label: REVIEW_CATEGORY_LABELS[item.kind as ReviewCategory], cls: "bg-rose-50 text-rose-700 border-rose-200", Icon: CheckSquare }
                      : item.kind === "question"
                      ? { label: "Question", cls: "bg-amber-50 text-amber-700 border-amber-200", Icon: HelpCircle }
                      : item.kind === "action"
                        ? { label: "Exam / Action", cls: "bg-rose-50 text-rose-700 border-rose-200", Icon: CheckSquare }
                        : item.kind === "moment"
                          ? { label: "Moment", cls: "bg-slate-100 text-slate-700 border-slate-200", Icon: ListTree }
                          : { label: "Key Takeaway", cls: "bg-purple-50 text-purple-700 border-purple-200", Icon: Sparkles };
                  const Icon = badge.Icon;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-purple-200"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                        >
                          <Icon className="h-2.5 w-2.5" />
                          {badge.label}
                        </span>
                        <button
                          type="button"
                          disabled={item.timing === "estimated"}
                          title={item.timing === "estimated" ? "Estimated time; not synced to recording" : "Seek to caption"}
                          onClick={() => handleSeek(item.timeSec)}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 transition hover:bg-purple-100 hover:text-purple-700"
                        >
                          {item.timing === "estimated" ? "≈" : ""}{formatTimestamp(item.timeSec)}
                        </button>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-800">
                        {item.text}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] leading-snug text-slate-500 rounded-b-2xl">
              Auto-synced to{" "}
              <Link
                href={ctx.sitePath(`student/learn?subject=${encodeURIComponent(subject)}`)}
                className="font-semibold text-purple-700 hover:underline"
              >
                Learn → {subject}
              </Link>{" "}
              for this signed-in browser tab. Export notes before reloading. Sample captions are not saved; external AI summarization is not active.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
