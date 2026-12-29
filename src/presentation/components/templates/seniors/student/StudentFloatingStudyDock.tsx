"use client";

import { sanitizeHrefUrl } from "@/shared/lib/html-sanitize";
import mobileStyles from "./student-study-dock-mobile.module.css";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  Maximize2,
  Minimize2,
  Paperclip,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { SiteContext } from "@/application/hooks/use-site-context";
import { TutorAnswerBody } from "@/presentation/components/templates/seniors/student/TutorAnswerBody";
import { ensureActiveViewerScope } from "@/shared/lib/seniors-client-cache-purge";

export type PersonalNote = {
  id: string;
  title: string;
  content: string;
  topicTag?: string;
  pdfUrl?: string;
  pdfName?: string;
  createdAt: string;
};

export type TimetableBlock = {
  id: string;
  time: string;
  title: string;
  subject: string;
  completed?: boolean;
};

const DEFAULT_SCHEDULE: TimetableBlock[] = [
  { id: "1", time: "06:30 PM - 07:15 PM", subject: "Science", title: "Review Chapter Notes & Formulas", completed: false },
  { id: "2", time: "07:30 PM - 08:15 PM", subject: "Math", title: "Solve Previous Year Questions (PYQs)", completed: false },
  { id: "3", time: "08:30 PM - 09:00 PM", subject: "All Subjects", title: "Weak Topics Rapid Quiz Drill", completed: false },
];

export function StudentFloatingStudyDock({ ctx }: { ctx: SiteContext }) {
  const pathname = usePathname();

  // Active Window States: independent opening for both
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMaximized, setAiMaximized] = useState(false);

  const [binderOpen, setBinderOpen] = useState(false);
  const [binderMaximized, setBinderMaximized] = useState(false);
  const [binderTab, setBinderTab] = useState<"notes" | "timer">("notes");

  // Hover states for tooltips
  const [hoveredAi, setHoveredAi] = useState(false);
  const [hoveredBinder, setHoveredBinder] = useState(false);

  // Independent Drag Coordinates
  const [aiPos, setAiPos] = useState<{ x: number; y: number } | null>(null);
  const [binderPos, setBinderPos] = useState<{ x: number; y: number } | null>(null);

  const draggingAiRef = useRef(false);
  const dragAiStartRef = useRef({ mouseX: 0, mouseY: 0, startX: 0, startY: 0 });
  const hasMovedAiRef = useRef(false);

  const draggingBinderRef = useRef(false);
  const dragBinderStartRef = useRef({ mouseX: 0, mouseY: 0, startX: 0, startY: 0 });
  const hasMovedBinderRef = useRef(false);

  // Initialize positions on client side
  useEffect(() => {
    if (typeof window !== "undefined") {
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      if (aiPos === null) {
        setAiPos({ x: Math.max(16, winW - 80), y: Math.max(80, winH - 180) });
      }
      if (binderPos === null) {
        setBinderPos({ x: Math.max(16, winW - 80), y: Math.max(80, winH - 108) });
      }
    }
  }, [aiPos, binderPos]);

  // AI Bot Drag Handlers
  const handleAiMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    draggingAiRef.current = true;
    hasMovedAiRef.current = false;
    dragAiStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: aiPos?.x ?? 0,
      startY: aiPos?.y ?? 0,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!draggingAiRef.current) return;
      const dx = moveEvent.clientX - dragAiStartRef.current.mouseX;
      const dy = moveEvent.clientY - dragAiStartRef.current.mouseY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMovedAiRef.current = true;

      const newX = Math.min(Math.max(16, dragAiStartRef.current.startX + dx), window.innerWidth - 68);
      const newY = Math.min(Math.max(16, dragAiStartRef.current.startY + dy), window.innerHeight - 68);
      setAiPos({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      draggingAiRef.current = false;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  // Binder Bot Drag Handlers
  const handleBinderMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    draggingBinderRef.current = true;
    hasMovedBinderRef.current = false;
    dragBinderStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: binderPos?.x ?? 0,
      startY: binderPos?.y ?? 0,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!draggingBinderRef.current) return;
      const dx = moveEvent.clientX - dragBinderStartRef.current.mouseX;
      const dy = moveEvent.clientY - dragBinderStartRef.current.mouseY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMovedBinderRef.current = true;

      const newX = Math.min(Math.max(16, dragBinderStartRef.current.startX + dx), window.innerWidth - 68);
      const newY = Math.min(Math.max(16, dragBinderStartRef.current.startY + dy), window.innerHeight - 68);
      setBinderPos({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      draggingBinderRef.current = false;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  // Detect active topic slug if student is in Learn section
  const topicMatch = pathname.match(/\/student\/learn\/([^/?#]+)/);
  const activeTopicSlug = topicMatch ? decodeURIComponent(topicMatch[1]) : undefined;
  const activeTopicName = activeTopicSlug
    ? activeTopicSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : undefined;

  // Global keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAiOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setAiOpen(false);
        setBinderOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Programmatic trigger listener from Exam Prep Page
  useEffect(() => {
    const handleOpenEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ tab?: "ai" | "notes" | "timetable" }>;
      const requested = customEvent.detail?.tab;
      if (requested === "notes") {
        setBinderTab("notes");
        setBinderOpen(true);
      } else if (requested === "timetable") {
        setBinderTab("timer");
        setBinderOpen(true);
      } else {
        setAiOpen(true);
      }
    };
    window.addEventListener("seniors-open-study-dock", handleOpenEvent);
    return () => window.removeEventListener("seniors-open-study-dock", handleOpenEvent);
  }, []);

  // ─────────────────────────────────────────────────────────────
  // 1. AI Assistant State
  // ─────────────────────────────────────────────────────────────
  const [question, setQuestion] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    { role: "user" | "assistant"; content: string; sources?: { topicTitle: string; label: string }[] }[]
  >([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [aiError, setAiError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, aiLoading]);

  async function handleAskAi(overrideText?: string) {
    const query = (overrideText ?? question).trim();
    if (!query || aiLoading) return;

    setQuestion("");
    setAiError("");
    setChatHistory((prev) => [...prev, { role: "user", content: query }]);
    setAiLoading(true);

    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/ai/doubts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: query,
          topicSlug: activeTopicSlug,
          threadId: threadId || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        answer?: string;
        sources?: { topicTitle: string; label: string }[];
        threadId?: string;
        error?: string;
      };

      if (!res.ok || !data.answer) throw new Error(data.error || "Failed to get an answer");
      if (data.threadId) setThreadId(data.threadId);
      setChatHistory((prev) => [
        ...prev,
        { role: "assistant", content: data.answer!, sources: data.sources },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setAiError(msg);
      setChatHistory((prev) => [...prev, { role: "assistant", content: `⚠️ ${msg}` }]);
    } finally {
      setAiLoading(false);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 2. Personal Notes State
  // ─────────────────────────────────────────────────────────────
  const viewerId = ensureActiveViewerScope();
  const storageKey =
    viewerId === "anon"
      ? ""
      : `seniors-student-notes-${ctx.tenant}-${viewerId}`;
  const [notes, setNotes] = useState<PersonalNote[]>([]);
  const [loadedNotesKey, setLoadedNotesKey] = useState("");
  const [notesError, setNotesError] = useState("");
  const notesReady = !!storageKey && loadedNotesKey === storageKey;
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [attachedPdf, setAttachedPdf] = useState<{ url: string; name: string } | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoadedNotesKey("");
    setNotes([]);
    setNotesError("");
    setNoteTitle("");
    setNoteContent("");
    setAttachedPdf(null);
    setEditingNoteId(null);
    if (!storageKey) return;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (!Array.isArray(parsed) || parsed.some((note) =>
          !note || typeof note.id !== "string" || typeof note.title !== "string" ||
          typeof note.content !== "string" || typeof note.createdAt !== "string"
        )) throw new Error("Invalid notes");
        setNotes(parsed);
      } else {
        const initialNotes: PersonalNote[] = [
          {
            id: "welcome-note",
            title: "Quick Revision Formulas & Highlights",
            content: "• Life Processes: ATP yield from aerobic respiration is 36-38 ATP.\n• Math: Quadratic formula roots x = (-b ± √(b² - 4ac)) / (2a).\n• Don't forget to practice diagram labelling for Science Section B!",
            topicTag: "General Revision",
            createdAt: "Today",
          },
        ];
        localStorage.setItem(storageKey, JSON.stringify(initialNotes));
        setNotes(initialNotes);
      }
      setLoadedNotesKey(storageKey);
    } catch {
      setNotesError("Could not load notes on this device. Reload before editing.");
    }
  }, [storageKey]);

  function persistNotes(updated: PersonalNote[]): boolean {
    if (!notesReady || ensureActiveViewerScope() !== viewerId) {
      setNotesError("Could not save notes for this session. Reload and try again.");
      return false;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
      setNotes(updated);
      setNotesError("");
      return true;
    } catch {
      setNotesError("Could not save notes on this device. Free up space or allow storage, then try again.");
      return false;
    }
  }

  function handleSaveNote() {
    if (!noteTitle.trim() && !noteContent.trim() && !attachedPdf) return;

    if (editingNoteId) {
      if (!persistNotes(
        notes.map((n) =>
          n.id === editingNoteId
            ? {
                ...n,
                title: noteTitle.trim() || "Untitled Note",
                content: noteContent.trim(),
                pdfUrl: attachedPdf?.url,
                pdfName: attachedPdf?.name,
              }
            : n,
        ),
      )) return;
      setEditingNoteId(null);
    } else {
      const newNote: PersonalNote = {
        id: Date.now().toString(36),
        title: noteTitle.trim() || (activeTopicName ? `${activeTopicName} Summary` : "My Study Note"),
        content: noteContent.trim(),
        topicTag: activeTopicName,
        pdfUrl: attachedPdf?.url,
        pdfName: attachedPdf?.name,
        createdAt: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      };
      if (!persistNotes([newNote, ...notes])) return;
    }

    setNoteTitle("");
    setNoteContent("");
    setAttachedPdf(null);
  }

  function handleDeleteNote(id: string) {
    persistNotes(notes.filter((n) => n.id !== id));
  }

  function handleEditNote(note: PersonalNote) {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setAttachedPdf(note.pdfUrl && note.pdfName ? { url: note.pdfUrl, name: note.pdfName } : null);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPdf(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/media/upload`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      setAttachedPdf({ url: data.url, name: file.name });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setUploadingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Timetable & Focus State
  // ─────────────────────────────────────────────────────────────
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [schedule, setSchedule] = useState<TimetableBlock[]>(DEFAULT_SCHEDULE);
  const [newSlotTime, setNewSlotTime] = useState("");
  const [newSlotTitle, setNewSlotTitle] = useState("");
  const [newSlotSubject, setNewSlotSubject] = useState("Science");
  const [showAddSlot, setShowAddSlot] = useState(false);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (timerRunning && timerSeconds > 0) {
      interval = setInterval(() => setTimerSeconds((s) => s - 1), 1000);
    } else if (timerSeconds === 0 && timerRunning) {
      setTimerRunning(false);
      alert("⏱️ Focus Session Complete! Take a 5-minute breather.");
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timerRunning, timerSeconds]);

  function formatTimer(totalSec: number) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }

  function handleAddStudySlot() {
    if (!newSlotTime.trim() || !newSlotTitle.trim()) return;
    const newBlock: TimetableBlock = {
      id: Date.now().toString(36),
      time: newSlotTime.trim(),
      title: newSlotTitle.trim(),
      subject: newSlotSubject.trim(),
      completed: false,
    };
    setSchedule([...schedule, newBlock]);
    setNewSlotTime("");
    setNewSlotTitle("");
    setShowAddSlot(false);
  }

  function toggleBlockCompleted(id: string) {
    setSchedule(
      schedule.map((b) => (b.id === id ? { ...b, completed: !b.completed } : b)),
    );
  }

  const isAiNearRight = !aiPos || aiPos.x > (typeof window !== "undefined" ? window.innerWidth / 2 : 500);
  const isBinderNearRight = !binderPos || binderPos.x > (typeof window !== "undefined" ? window.innerWidth / 2 : 500);

  return (
    <>
      {/* ─────────────────────────────────────────────────────────────
          ENTITY 1: SEPARATE AI DOUBT BOT (DRAGGABLE ANYWHERE)
         ───────────────────────────────────────────────────────────── */}
      <div
        style={{
          position: "fixed",
          left: aiPos ? `${aiPos.x}px` : "auto",
          top: aiPos ? `${aiPos.y}px` : "auto",
          right: aiPos ? "auto" : "1.5rem",
          bottom: aiPos ? "auto" : "7rem",
          zIndex: 9999,
          touchAction: "none",
        }}
        className={`select-none ${mobileStyles.aiLauncher}`}
        onMouseEnter={() => setHoveredAi(true)}
        onMouseLeave={() => setHoveredAi(false)}
      >
        <div
          onMouseDown={handleAiMouseDown}
          className="relative cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={() => {
              if (!hasMovedAiRef.current) setAiOpen((prev) => !prev);
            }}
            className={`relative flex h-13 w-13 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-[0_8px_25px_rgba(15,23,42,0.25)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.35)] transition-all duration-300 transform hover:scale-105 active:scale-95 border border-slate-700/80 ${
              aiOpen ? "ring-2 ring-blue-500 bg-slate-800" : ""
            }`}
            title="School AI Doubt Assistant (Drag anywhere)"
          >
            {/* Minimal Pulse Indicator */}
            <span className="absolute top-2 right-2 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
            </span>

            {/* Clean Minimal Sparkle Icon */}
            <Sparkles className="h-5 w-5 text-blue-400" />
          </button>

          {/* Minimal Hover Tag */}
          {hoveredAi && !draggingAiRef.current && !aiOpen && (
            <div
              className={`absolute top-1/2 -translate-y-1/2 z-50 pointer-events-none transition-all duration-200 animate-in fade-in zoom-in-95 ${
                isAiNearRight ? "right-16 pr-1" : "left-16 pl-1"
              }`}
            >
              <div className="flex items-center gap-2 rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-800 px-3 py-1.5 text-white shadow-xl whitespace-nowrap">
                <span className="text-xs font-semibold text-slate-200">Ask AI</span>
                <kbd className="rounded bg-slate-800 border border-slate-700 px-1.5 py-0.2 text-[9px] font-mono text-slate-400">
                  ⌘K
                </kbd>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          ENTITY 2: SEPARATE PERSONAL BINDER BOT (DRAGGABLE ANYWHERE)
         ───────────────────────────────────────────────────────────── */}
      <div
        style={{
          position: "fixed",
          left: binderPos ? `${binderPos.x}px` : "auto",
          top: binderPos ? `${binderPos.y}px` : "auto",
          right: binderPos ? "auto" : "1.5rem",
          bottom: binderPos ? "auto" : "2.5rem",
          zIndex: 9999,
          touchAction: "none",
        }}
        className={`select-none ${mobileStyles.binderLauncher}`}
        onMouseEnter={() => setHoveredBinder(true)}
        onMouseLeave={() => setHoveredBinder(false)}
      >
        <div
          onMouseDown={handleBinderMouseDown}
          className="relative cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={() => {
              if (!hasMovedBinderRef.current) setBinderOpen((prev) => !prev);
            }}
            className={`relative flex h-13 w-13 items-center justify-center rounded-2xl bg-white text-slate-800 shadow-[0_8px_25px_rgba(0,0,0,0.1)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.16)] transition-all duration-300 transform hover:scale-105 active:scale-95 border border-slate-200/90 ${
              binderOpen ? "ring-2 ring-emerald-500 border-emerald-400" : ""
            }`}
            title="Personal Study Notes & Timer (Drag anywhere)"
          >
            {/* Note Count Badge */}
            {notes.length > 0 ? (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-emerald-600 text-[9px] font-bold text-white shadow-xs">
                {notes.length}
              </span>
            ) : null}

            {/* Clean Document Icon */}
            <FileText className="h-5 w-5 text-slate-700" />
          </button>

          {/* Minimal Hover Tag */}
          {hoveredBinder && !draggingBinderRef.current && !binderOpen && (
            <div
              className={`absolute top-1/2 -translate-y-1/2 z-50 pointer-events-none transition-all duration-200 animate-in fade-in zoom-in-95 ${
                isBinderNearRight ? "right-16 pr-1" : "left-16 pl-1"
              }`}
            >
              <div className="flex items-center gap-2 rounded-xl bg-white/95 backdrop-blur-md border border-slate-200 px-3 py-1.5 text-slate-900 shadow-xl whitespace-nowrap">
                <span className="text-xs font-semibold">Notes &amp; Focus</span>
                <span className="text-[10px] text-emerald-600 font-bold">{notes.length} saved</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          MINIMALIST INTERNAL WINDOW 1: AI DOUBT ASSISTANT
         ───────────────────────────────────────────────────────────── */}
      {aiOpen ? (
        <div
          className={`fixed z-[9998] transition-all duration-300 ${mobileStyles.panel} ${
            aiMaximized
              ? "inset-4 sm:inset-10 flex items-center justify-center"
              : isAiNearRight
              ? "bottom-5 right-20 w-[92vw] sm:w-[420px] max-h-[85vh] sm:max-h-[620px] h-[560px]"
              : "bottom-5 left-20 w-[92vw] sm:w-[420px] max-h-[85vh] sm:max-h-[620px] h-[560px]"
          }`}
        >
          <div
            className={`flex flex-col bg-white rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-slate-200 overflow-hidden ${
              aiMaximized ? "w-full h-full max-w-4xl" : "w-full h-full"
            }`}
          >
            {/* Minimal Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-6 w-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 truncate">
                  <h3 className="text-xs font-bold text-slate-900 truncate">
                    {activeTopicName ? activeTopicName : "Academic Doubt Assistant"}
                  </h3>
                  <p className="text-[10px] text-slate-400">School syllabus grounded</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setAiMaximized(!aiMaximized)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition"
                  title={aiMaximized ? "Restore standard size" : "Maximize"}
                >
                  {aiMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Chat Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/30">
              {chatHistory.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-xs text-slate-500">
                    Ask anything about this chapter, key formulas, or exam marking tips.
                  </p>
                  <div className="flex flex-col gap-1.5 max-w-xs mx-auto text-left">
                    {[
                      activeTopicName ? `Explain ${activeTopicName} concisely` : "Key exam traps for this topic",
                      "How to write the answer for full marks?",
                      "1 quick practice question with solution",
                    ].map((promptText) => (
                      <button
                        key={promptText}
                        type="button"
                        onClick={() => handleAskAi(promptText)}
                        className="text-left text-xs text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:border-blue-400 hover:bg-blue-50/20 transition truncate"
                      >
                        {promptText}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                chatHistory.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl p-3 text-xs leading-relaxed shadow-xs ${
                        msg.role === "user"
                          ? "rounded-tr-xs bg-slate-900 text-white"
                          : "rounded-tl-xs border border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      {msg.role === "assistant" ? (
                        <TutorAnswerBody text={msg.content} />
                      ) : (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      )}

                      {msg.sources && msg.sources.length > 0 ? (
                        <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
                          {msg.sources.map((s, sIdx) => (
                            <span
                              key={sIdx}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600"
                            >
                              <BookOpen className="h-2.5 w-2.5" />
                              {s.topicTitle || s.label}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))
              )}

              {aiLoading ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-500 w-fit">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span>Reviewing syllabus notes...</span>
                </div>
              ) : null}

              <div ref={messagesEndRef} />
            </div>

            {/* Minimal Input Bar */}
            <div className="p-2.5 border-t border-slate-100 bg-white">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskAi();
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question or concept..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!question.trim() || aiLoading}
                  className="h-8 w-8 rounded-xl bg-slate-900 text-white flex items-center justify-center disabled:opacity-30 hover:bg-slate-800 transition"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}

      {/* ─────────────────────────────────────────────────────────────
          MINIMALIST INTERNAL WINDOW 2: PERSONAL BINDER & FOCUS
         ───────────────────────────────────────────────────────────── */}
      {binderOpen ? (
        <div
          className={`fixed z-[9998] transition-all duration-300 ${mobileStyles.panel} ${
            binderMaximized
              ? "inset-4 sm:inset-10 flex items-center justify-center"
              : isBinderNearRight
              ? "bottom-5 right-20 w-[92vw] sm:w-[420px] max-h-[85vh] sm:max-h-[620px] h-[560px]"
              : "bottom-5 left-20 w-[92vw] sm:w-[420px] max-h-[85vh] sm:max-h-[620px] h-[560px]"
          }`}
        >
          <div
            className={`flex flex-col bg-white rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-slate-200 overflow-hidden ${
              binderMaximized ? "w-full h-full max-w-4xl" : "w-full h-full"
            }`}
          >
            {/* Minimal Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBinderTab("notes")}
                  className={`text-xs font-bold px-2 py-1 rounded-lg transition ${
                    binderTab === "notes" ? "bg-slate-100 text-slate-900" : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  Notes &amp; PDFs ({notes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBinderTab("timer")}
                  className={`text-xs font-bold px-2 py-1 rounded-lg transition ${
                    binderTab === "timer" ? "bg-slate-100 text-slate-900" : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  Focus &amp; Plan
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBinderMaximized(!binderMaximized)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition"
                  title={binderMaximized ? "Restore standard size" : "Maximize"}
                >
                  {binderMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setBinderOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* TAB: NOTES & PDFS */}
            {binderTab === "notes" ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/30">
                <p className="text-[11px] text-slate-600">Notes are saved on this device only and removed when you sign out.</p>
                {notesError ? <p role="alert" className="text-xs text-red-700">{notesError}</p> : null}
                {/* Note Creator Form */}
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-xs">
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder={activeTopicName ? `${activeTopicName} Summary` : "Note Title"}
                    className="w-full text-xs font-semibold text-slate-900 placeholder:text-slate-400 border-b border-slate-100 pb-1.5 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Jot key formulas, reminders, or revision points..."
                    className="w-full text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none resize-none"
                  />

                  {attachedPdf ? (
                    <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-1 text-[11px] text-slate-700 border border-slate-200">
                      <span className="truncate">{attachedPdf.name}</span>
                      <button type="button" onClick={() => setAttachedPdf(null)} className="text-slate-400 hover:text-slate-600">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept="application/pdf,image/*"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingPdf}
                      className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1"
                    >
                      {uploadingPdf ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
                      <span>Attach PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveNote}
                      disabled={!notesReady || uploadingPdf || (!noteTitle.trim() && !noteContent.trim() && !attachedPdf)}
                      className="text-xs font-bold text-white bg-slate-900 px-3 py-1 rounded-lg hover:bg-slate-800 disabled:opacity-30 transition"
                    >
                      {editingNoteId ? "Update" : "Save Note"}
                    </button>
                  </div>
                </div>

                {/* Notes List */}
                <div className="space-y-2">
                  {(notesReady ? notes : []).map((note) => (
                    <div
                      key={note.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 shadow-xs hover:border-slate-300 transition"
                    >
                      <div className="flex items-start justify-between">
                        <h4 className="text-xs font-bold text-slate-900">{note.title}</h4>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditNote(note)}
                            aria-label={`Edit ${note.title}`}
                            className="text-slate-400 hover:text-slate-700 p-1"
                          >
                            <FileText className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(note.id)}
                            aria-label={`Delete ${note.title}`}
                            className="text-slate-400 hover:text-red-600 p-1"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {note.content ? (
                        <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">
                          {note.content}
                        </p>
                      ) : null}

                      {sanitizeHrefUrl(note.pdfUrl) ? (
                        <div className="pt-1">
                          <a
                            href={sanitizeHrefUrl(note.pdfUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <Paperclip className="h-3 w-3" />
                            <span>{note.pdfName || "Open PDF"}</span>
                          </a>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* TAB: FOCUS TIMER & TIMETABLE */}
            {binderTab === "timer" ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/30">
                {/* Minimalist Focus Timer */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center space-y-2 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pomodoro Focus Timer</span>
                  <div className="text-3xl font-black text-slate-900 tracking-tight">{formatTimer(timerSeconds)}</div>
                  <div className="flex justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTimerRunning(!timerRunning)}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition"
                    >
                      {timerRunning ? "Pause" : "Start Focus"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimerRunning(false);
                        setTimerSeconds(25 * 60);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold text-xs hover:bg-slate-50 transition"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {/* Revision Slots */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Today's Study Plan</span>
                    <button
                      type="button"
                      onClick={() => setShowAddSlot(!showAddSlot)}
                      className="text-xs font-bold text-blue-600 hover:text-blue-800"
                    >
                      + Add Block
                    </button>
                  </div>

                  {showAddSlot ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 text-xs shadow-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="e.g. 5:00 PM - 5:45 PM"
                          value={newSlotTime}
                          onChange={(e) => setNewSlotTime(e.target.value)}
                          className="border border-slate-200 rounded-lg p-1.5"
                        />
                        <select
                          value={newSlotSubject}
                          onChange={(e) => setNewSlotSubject(e.target.value)}
                          className="border border-slate-200 rounded-lg p-1.5"
                        >
                          <option value="Science">Science</option>
                          <option value="Math">Math</option>
                          <option value="Social Studies">Social Studies</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        placeholder="Study Topic"
                        value={newSlotTitle}
                        onChange={(e) => setNewSlotTitle(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg p-1.5"
                      />
                      <button
                        type="button"
                        onClick={handleAddStudySlot}
                        className="w-full bg-slate-900 text-white font-bold py-1.5 rounded-lg text-xs"
                      >
                        Confirm Slot
                      </button>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    {schedule.map((block) => (
                      <div
                        key={block.id}
                        onClick={() => toggleBlockCompleted(block.id)}
                        className={`flex items-center justify-between p-2.5 rounded-xl border transition cursor-pointer text-xs ${
                          block.completed
                            ? "bg-slate-50 border-slate-100 text-slate-400 line-through"
                            : "bg-white border-slate-200 text-slate-800 shadow-xs hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-3.5 w-3.5 rounded border flex items-center justify-center shrink-0 ${
                              block.completed ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300 bg-white"
                            }`}
                          >
                            {block.completed ? <Check className="h-2.5 w-2.5" /> : null}
                          </span>
                          <span className="truncate font-semibold">{block.title}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 ml-2">{block.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
