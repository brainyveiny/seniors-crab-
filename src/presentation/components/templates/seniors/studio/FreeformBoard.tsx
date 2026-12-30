"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  CopyPlus,
  Eraser,
  FileDown,
  GripHorizontal,
  Highlighter,
  ImagePlus,
  Lasso,
  Layers,
  Lock,
  Maximize2,
  MoreHorizontal,
  MousePointer2,
  Palette,
  Pen,
  Play,
  Plus,
  Redo2,
  Send,
  Shapes,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Video,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  INITIAL_FREEFORM_BOARD,
  PEN_COLORS,
  STICKY_BG,
  STROKE_WIDTHS,
  formatTimestamp,
  parseYouTubeId,
  type BoardLayer,
  type FreeformBoardState,
  type FreeformItem,
  type FreeformPoint,
  type FreeformScene,
  type FreeformStroke,
  type FreeformTool,
  type ShapeKind,
  type StampKind,
  type StickyTone,
  type WorkflowMode,
} from "./freeform-types";
import { exportBoardToPdf } from "./freeform-export";
import { normalizeClassRecordingReference } from "@/domain/seniors/class-recording-reference";
import { PublishToTopicModal, type StudioPublishPayload } from "./PublishToTopicModal";
import { readStudioBoard, writeStudioBoard } from "./studio-board-storage";

const GLASS_PILL =
  "bg-white/80 backdrop-blur-xl shadow-[0_8px_28px_rgba(0,0,0,0.08)] border border-black/[0.06] rounded-full";
const GLASS_CARD =
  "bg-white/90 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.10)] border border-black/[0.06] rounded-2xl";

type ResizeDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const RESIZE_HANDLES: { dir: ResizeDir; pos: string; cursor: string }[] = [
  { dir: "nw", pos: "-left-1 -top-1", cursor: "cursor-nwse-resize" },
  { dir: "n", pos: "left-1/2 -top-1 -translate-x-1/2", cursor: "cursor-ns-resize" },
  { dir: "ne", pos: "-right-1 -top-1", cursor: "cursor-nesw-resize" },
  { dir: "e", pos: "-right-1 top-1/2 -translate-y-1/2", cursor: "cursor-ew-resize" },
  { dir: "se", pos: "-bottom-1 -right-1", cursor: "cursor-nwse-resize" },
  { dir: "s", pos: "-bottom-1 left-1/2 -translate-x-1/2", cursor: "cursor-ns-resize" },
  { dir: "sw", pos: "-bottom-1 -left-1", cursor: "cursor-nesw-resize" },
  { dir: "w", pos: "-left-1 top-1/2 -translate-y-1/2", cursor: "cursor-ew-resize" },
];

const NODE_HANDLES = [
  { key: "top", pos: "left-1/2 -top-1.5 -translate-x-1/2" },
  { key: "right", pos: "-right-1.5 top-1/2 -translate-y-1/2" },
  { key: "bottom", pos: "-bottom-1.5 left-1/2 -translate-x-1/2" },
  { key: "left", pos: "-left-1.5 top-1/2 -translate-y-1/2" },
] as const;

function pointsToSmoothBezierPath(pts: FreeformPoint[]) {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = ((pts[i].x + pts[i + 1].x) / 2).toFixed(1);
    const midY = ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${midX} ${midY}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
}

function activeLayerForMode(mode: WorkflowMode): BoardLayer {
  if (mode === "student") return "student";
  if (mode === "review") return "feedback";
  return "teacher";
}

function curvedConnectorPath(a: FreeformItem, b: FreeformItem) {
  const ax = a.x + a.w / 2;
  const ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2;
  const by = b.y + b.h / 2;
  const horizontal = Math.abs(bx - ax) >= Math.abs(by - ay);
  const x1 = horizontal ? (bx >= ax ? a.x + a.w : a.x) : ax;
  const y1 = horizontal ? ay : by >= ay ? a.y + a.h : a.y;
  const x2 = horizontal ? (bx >= ax ? b.x : b.x + b.w) : bx;
  const y2 = horizontal ? by : by >= ay ? b.y : b.y + b.h;
  const offset = Math.max(36, (horizontal ? Math.abs(x2 - x1) : Math.abs(y2 - y1)) * 0.45);
  return horizontal
    ? `M ${x1} ${y1} C ${x1 + (x2 >= x1 ? offset : -offset)} ${y1}, ${x2 - (x2 >= x1 ? offset : -offset)} ${y2}, ${x2} ${y2}`
    : `M ${x1} ${y1} C ${x1} ${y1 + (y2 >= y1 ? offset : -offset)}, ${x2} ${y2 - (y2 >= y1 ? offset : -offset)}, ${x2} ${y2}`;
}

function pointInPolygon(pt: FreeformPoint, poly: FreeformPoint[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function FreeformBoard({
  initialMode = "teacher",
  tenant,
  viewer,
}: {
  initialMode?: "teacher" | "student";
  tenant: string;
  viewer: string;
}) {

  const [board, setBoard] = useState<FreeformBoardState>(INITIAL_FREEFORM_BOARD);
  const [history, setHistory] = useState<{ past: FreeformBoardState[]; future: FreeformBoardState[] }>({
    past: [],
    future: [],
  });
  const [hydrated, setHydrated] = useState(false);
  const [workflow, setWorkflow] = useState<WorkflowMode>(initialMode);
  const [showFeedbackLayer, setShowFeedbackLayer] = useState(true);

  const [markupOpen, setMarkupOpen] = useState(false);
  const [tool, setTool] = useState<FreeformTool>("select");
  const [penColor, setPenColor] = useState<string>("#1D1D1F");
  const [strokeWidth, setStrokeWidth] = useState<number>(2.5);
  const [stampKind, setStampKind] = useState<StampKind>("correct");

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [gliding, setGliding] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recentPasteId, setRecentPasteId] = useState<string | null>(null);
  const [draftStroke, setDraftStroke] = useState<FreeformStroke | null>(null);
  const [lassoPts, setLassoPts] = useState<FreeformPoint[] | null>(null);
  const [lassoGroup, setLassoGroup] = useState<{
    itemIds: string[];
    strokeIds: string[];
    box: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [connectDraft, setConnectDraft] = useState<{ fromId: string; toPt: FreeformPoint } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [scenesOpen, setScenesOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [includeDotGridExport, setIncludeDotGridExport] = useState(false);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [ytPopoverOpen, setYtPopoverOpen] = useState(false);
  const [ytInput, setYtInput] = useState("");
  const [publishPayload, setPublishPayload] = useState<StudioPublishPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pinchStateRef = useRef<{
    startDist: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    startMidX: number;
    startMidY: number;
  } | null>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  // Native two-finger pinch-to-zoom & two-finger pan for iOS/Android touchscreens
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const [t0, t1] = [e.touches[0], e.touches[1]];
      const rect = el.getBoundingClientRect();
      const startDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const startMidX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const startMidY = (t0.clientY + t1.clientY) / 2 - rect.top;
      pinchStateRef.current = {
        startDist: Math.max(10, startDist),
        startZoom: zoomRef.current,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
        startMidX,
        startMidY,
      };
    };
    const onTouchMove = (e: TouchEvent) => {
      const pinch = pinchStateRef.current;
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [t0, t1] = [e.touches[0], e.touches[1]];
      const rect = el.getBoundingClientRect();
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const midY = (t0.clientY + t1.clientY) / 2 - rect.top;
      const nextZoom = Math.max(0.25, Math.min(3, Number((pinch.startZoom * (dist / pinch.startDist)).toFixed(3))));
      const ratio = nextZoom / pinch.startZoom;
      const nextPanX = midX - (pinch.startMidX - pinch.startPanX) * ratio;
      const nextPanY = midY - (pinch.startMidY - pinch.startPanY) * ratio;
      setZoom(nextZoom);
      setPan({ x: nextPanX, y: nextPanY });
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStateRef.current = null;
      }
    };
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ytIframesRef = useRef<Record<string, HTMLIFrameElement | null>>({});
  const recordingRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const ytTimesRef = useRef<Record<string, number>>({});
  const dragRef = useRef<{
    kind: "pan" | "move" | "resize" | "lassoMove";
    itemId?: string;
    dir?: ResizeDir;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origPositions?: Record<string, { x: number; y: number }>;
    origStrokes?: Record<string, FreeformPoint[]>;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = readStudioBoard(tenant, initialMode, viewer);
      if (raw) {
        const parsed = JSON.parse(raw) as FreeformBoardState;
        if (parsed && Array.isArray(parsed.items) && Array.isArray(parsed.strokes)) {
          setBoard({
            ...INITIAL_FREEFORM_BOARD,
            ...parsed,
            connectors: parsed.connectors ?? [],
            scenes: parsed.scenes?.length ? parsed.scenes : INITIAL_FREEFORM_BOARD.scenes,
          });
        }
      }
    } catch {
      // keep initial board
    } finally {
      setHydrated(true);
    }
  }, [tenant, initialMode, viewer]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      writeStudioBoard(tenant, initialMode, viewer, JSON.stringify(board));
    } catch {
      // ignore quota
    }
  }, [hydrated, tenant, initialMode, viewer, board]);

  // Listen to YouTube player postMessage currentTime updates
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string" || !["https://www.youtube.com", "https://www.youtube-nocookie.com"].includes(e.origin)) return;
      try {
        const msg = JSON.parse(e.data);
        const t = msg?.info?.currentTime;
        if (typeof t === "number") {
          for (const [id, iframe] of Object.entries(ytIframesRef.current)) {
            if (iframe?.contentWindow === e.source) {
              ytTimesRef.current[id] = t;
            }
          }
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (workflow === "review") {
      setPenColor("#FF3B30");
      setShowFeedbackLayer(true);
      setMarkupOpen(true);
      setTool("pen");
    } else if (workflow === "student" && penColor === "#FF3B30") {
      setPenColor("#0071E3");
    }
  }, [workflow, penColor]);

  const commitBoard = useCallback((updater: (prev: FreeformBoardState) => FreeformBoardState) => {
    setBoard((prev) => {
      const next = updater(prev);
      setHistory((h) => ({ past: [...h.past.slice(-29), prev], future: [] }));
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      setBoard((curr) => {
        h.future = [curr, ...h.future];
        return previous;
      });
      return { past: h.past.slice(0, -1), future: h.future };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      setBoard((curr) => {
        h.past = [...h.past, curr];
        return next;
      });
      return { past: h.past, future: h.future.slice(1) };
    });
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const glideToCamera = useCallback((panX: number, panY: number, nextZoom: number) => {
    setGliding(true);
    setPan({ x: panX, y: panY });
    setZoom(nextZoom);
    setTimeout(() => setGliding(false), 470);
  }, []);

  const toWorld = useCallback(
    (clientX: number, clientY: number): FreeformPoint => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom],
  );

  const viewportCenter = useCallback((): FreeformPoint => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 420, y: 280 };
    return {
      x: (rect.width / 2 - pan.x) / zoom,
      y: (rect.height / 2 - pan.y) / zoom,
    };
  }, [pan, zoom]);

  const addItem = useCallback(
    (item: FreeformItem, animatePaste = false) => {
      commitBoard((prev) => ({ ...prev, items: [...prev.items, item] }));
      setSelectedId(item.id);
      setTool("select");
      if (animatePaste) {
        setRecentPasteId(item.id);
        setTimeout(() => setRecentPasteId(null), 260);
      }
    },
    [commitBoard],
  );

  const addImageItem = useCallback(
    (src: string, x?: number, y?: number) => {
      const c = viewportCenter();
      const w = 320;
      const h = 210;
      addItem(
        {
          id: `img-${Date.now()}`,
          layer: activeLayerForMode(workflow),
          kind: "image",
          x: x ?? c.x - w / 2,
          y: y ?? c.y - h / 2,
          w,
          h,
          src,
        },
        true,
      );
    },
    [workflow, addItem, viewportCenter],
  );

  const addYouTubeItem = useCallback(
    (videoId: string, x?: number, y?: number) => {
      const c = viewportCenter();
      const w = 360;
      const h = 210;
      addItem(
        {
          id: `yt-${Date.now()}`,
          layer: activeLayerForMode(workflow),
          kind: "youtube",
          x: x ?? c.x - w / 2,
          y: y ?? c.y - h / 2,
          w,
          h,
          videoId,
        },
        true,
      );
    },
    [workflow, addItem, viewportCenter],
  );

  const addRecordingItem = useCallback((rawUrl: string, x?: number, y?: number): boolean => {
    const videoUrl = normalizeClassRecordingReference(rawUrl);
    if (!videoUrl) return false;
    const c = viewportCenter();
    addItem({
      id: `recording-${crypto.randomUUID()}`,
      layer: activeLayerForMode(workflow),
      kind: "recording",
      x: x ?? c.x - 180,
      y: y ?? c.y - 105,
      w: 360,
      h: 210,
      recordingUrl: videoUrl,
    }, true);
    return true;
  }, [workflow, addItem, viewportCenter]);

  const deleteLassoGroup = useCallback(() => {
    if (!lassoGroup) return;
    const itemSet = new Set(lassoGroup.itemIds);
    const strokeSet = new Set(lassoGroup.strokeIds);
    commitBoard((prev) => ({
      ...prev,
      items: prev.items.filter(
        (it) => !(itemSet.has(it.id) && !(workflow === "student" && it.layer === "teacher" && it.locked)),
      ),
      strokes: prev.strokes.filter(
        (s) => !(strokeSet.has(s.id) && !(workflow === "student" && s.layer === "teacher")),
      ),
      connectors: prev.connectors.filter((c) => !itemSet.has(c.fromId) && !itemSet.has(c.toId)),
    }));
    setLassoGroup(null);
  }, [lassoGroup, workflow, commitBoard]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setSpacePressed(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (lassoGroup) {
          deleteLassoGroup();
        } else if (selectedId) {
          commitBoard((prev) => ({
            ...prev,
            items: prev.items.filter(
              (it) => !(it.id === selectedId && !(workflow === "student" && it.layer === "teacher" && it.locked)),
            ),
            connectors: prev.connectors.filter((c) => c.fromId !== selectedId && c.toId !== selectedId),
          }));
          setSelectedId(null);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    const onPaste = (e: ClipboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const pastedText = e.clipboardData?.getData("text/plain") ?? "";
      if (addRecordingItem(pastedText)) { e.preventDefault(); return; }
      const ytId = parseYouTubeId(pastedText);
      if (ytId) {
        e.preventDefault();
        addYouTubeItem(ytId);
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of Array.from(items)) {
        if (it.type.startsWith("image/")) {
          const file = it.getAsFile();
          if (!file) continue;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") addImageItem(reader.result);
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("paste", onPaste);
    };
  }, [undo, redo, selectedId, lassoGroup, deleteLassoGroup, workflow, commitBoard, addImageItem, addYouTubeItem, addRecordingItem]);

  const canModifyItem = (item: FreeformItem) =>
    !(workflow === "student" && item.layer === "teacher" && item.locked);

  const eraseNear = (pt: FreeformPoint) => {
    const threshold = 18 / zoom;
    commitBoard((prev) => ({
      ...prev,
      strokes: prev.strokes.filter((s) => {
        if (workflow === "student" && s.layer === "teacher") return true;
        return !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < threshold);
      }),
    }));
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== stageRef.current && (e.target as HTMLElement).dataset.canvasBg !== "true") {
      return;
    }
    setSelectedId(null);
    setLassoGroup(null);
    setShapeMenuOpen(false);
    setYtPopoverOpen(false);
    setScenesOpen(false);
    setMoreMenuOpen(false);
    const pt = toWorld(e.clientX, e.clientY);

    if (tool === "select" || spacePressed) {
      dragRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: pan.x,
        origY: pan.y,
        origW: 0,
        origH: 0,
      };
      return;
    }

    if (tool === "lasso") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setLassoPts([pt]);
      return;
    }

    if (tool === "pen" || tool === "highlighter") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftStroke({
        id: `stk-${Date.now()}`,
        layer: activeLayerForMode(workflow),
        tool,
        color: tool === "highlighter" && penColor === "#1D1D1F" ? "#FFCC00" : penColor,
        width: tool === "highlighter" ? Math.max(14, strokeWidth * 3) : strokeWidth,
        points: [pt],
      });
      return;
    }

    if (tool === "stamp") {
      addItem({
        id: `stmp-${Date.now()}`,
        layer: "feedback",
        kind: "stamp",
        stampKind,
        x: pt.x - 68,
        y: pt.y - 18,
        w: 136,
        h: 36,
      });
      return;
    }

    if (tool === "eraser") eraseNear(pt);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (connectDraft) {
      setConnectDraft((c) => (c ? { ...c, toPt: toWorld(e.clientX, e.clientY) } : null));
      return;
    }
    const drag = dragRef.current;
    if (drag) {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (drag.kind === "pan") {
        setPan({ x: drag.origX + dx, y: drag.origY + dy });
      } else if (drag.kind === "lassoMove" && drag.origPositions && lassoGroup) {
        const dX = dx / zoom;
        const dY = dy / zoom;
        setBoard((prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            drag.origPositions?.[it.id]
              ? { ...it, x: drag.origPositions[it.id].x + dX, y: drag.origPositions[it.id].y + dY }
              : it,
          ),
          strokes: prev.strokes.map((s) =>
            drag.origStrokes?.[s.id]
              ? { ...s, points: drag.origStrokes[s.id].map((p) => ({ x: p.x + dX, y: p.y + dY })) }
              : s,
          ),
        }));
        setLassoGroup((g) =>
          g ? { ...g, box: { ...g.box, x: drag.origX + dX, y: drag.origY + dY } } : null,
        );
      } else if (drag.kind === "move" && drag.itemId) {
        const rawX = drag.origX + dx / zoom;
        const rawY = drag.origY + dy / zoom;
        const moving = board.items.find((it) => it.id === drag.itemId);
        let snappedX = rawX;
        let snappedY = rawY;
        let guideX: number | null = null;
        let guideY: number | null = null;

        if (moving) {
          const threshold = 6 / zoom;
          const mCx = rawX + moving.w / 2;
          const mCy = rawY + moving.h / 2;
          for (const other of board.items) {
            if (other.id === moving.id) continue;
            const oCx = other.x + other.w / 2;
            const oCy = other.y + other.h / 2;
            if (guideX === null) {
              if (Math.abs(rawX - other.x) < threshold) {
                snappedX = other.x;
                guideX = other.x;
              } else if (Math.abs(mCx - oCx) < threshold) {
                snappedX = oCx - moving.w / 2;
                guideX = oCx;
              }
            }
            if (guideY === null) {
              if (Math.abs(rawY - other.y) < threshold) {
                snappedY = other.y;
                guideY = other.y;
              } else if (Math.abs(mCy - oCy) < threshold) {
                snappedY = oCy - moving.h / 2;
                guideY = oCy;
              }
            }
          }
        }
        setSnapGuides({ x: guideX, y: guideY });
        setBoard((prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === drag.itemId ? { ...it, x: snappedX, y: snappedY } : it,
          ),
        }));
      } else if (drag.kind === "resize" && drag.itemId && drag.dir) {
        const dX = dx / zoom;
        const dY = dy / zoom;
        const dir = drag.dir;
        setBoard((prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== drag.itemId) return it;
            let x = drag.origX;
            let y = drag.origY;
            let w = drag.origW;
            let h = drag.origH;
            if (dir.includes("e")) w = Math.max(96, drag.origW + dX);
            if (dir.includes("s")) h = Math.max(48, drag.origH + dY);
            if (dir.includes("w")) {
              const nw = Math.max(96, drag.origW - dX);
              x = drag.origX + (drag.origW - nw);
              w = nw;
            }
            if (dir.includes("n")) {
              const nh = Math.max(48, drag.origH - dY);
              y = drag.origY + (drag.origH - nh);
              h = nh;
            }
            return { ...it, x, y, w, h };
          }),
        }));
      }
      return;
    }

    if (lassoPts) {
      const pt = toWorld(e.clientX, e.clientY);
      setLassoPts((pts) => (pts ? [...pts, pt] : null));
      return;
    }
    if (draftStroke) {
      const pt = toWorld(e.clientX, e.clientY);
      setDraftStroke((s) => (s ? { ...s, points: [...s.points, pt] } : null));
    } else if (tool === "eraser" && e.buttons === 1) {
      eraseNear(toWorld(e.clientX, e.clientY));
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setSnapGuides({ x: null, y: null });

    if (lassoPts && lassoPts.length > 2) {
      const hitItems = board.items.filter((it) =>
        pointInPolygon({ x: it.x + it.w / 2, y: it.y + it.h / 2 }, lassoPts),
      );
      const hitStrokes = board.strokes.filter((s) =>
        s.points.some((p) => pointInPolygon(p, lassoPts)),
      );
      if (hitItems.length > 0 || hitStrokes.length > 0) {
        const xs = [
          ...hitItems.flatMap((i) => [i.x, i.x + i.w]),
          ...hitStrokes.flatMap((s) => s.points.map((p) => p.x)),
        ];
        const ys = [
          ...hitItems.flatMap((i) => [i.y, i.y + i.h]),
          ...hitStrokes.flatMap((s) => s.points.map((p) => p.y)),
        ];
        const minX = Math.min(...xs) - 10;
        const minY = Math.min(...ys) - 10;
        const maxX = Math.max(...xs) + 10;
        const maxY = Math.max(...ys) + 10;
        setLassoGroup({
          itemIds: hitItems.map((i) => i.id),
          strokeIds: hitStrokes.map((s) => s.id),
          box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
        });
      }
      setLassoPts(null);
    } else if (lassoPts) {
      setLassoPts(null);
    }

    if (connectDraft) {
      const pt = toWorld(e.clientX, e.clientY);
      const target = board.items.find(
        (it) =>
          it.id !== connectDraft.fromId &&
          pt.x >= it.x &&
          pt.x <= it.x + it.w &&
          pt.y >= it.y &&
          pt.y <= it.y + it.h,
      );
      if (target) {
        commitBoard((prev) => ({
          ...prev,
          connectors: [
            ...prev.connectors,
            {
              id: `conn-${Date.now()}`,
              layer: activeLayerForMode(workflow),
              fromId: connectDraft.fromId,
              toId: target.id,
              color: "#0071E3",
            },
          ],
        }));
      }
      setConnectDraft(null);
    }
    dragRef.current = null;
    if (draftStroke) {
      if (draftStroke.points.length > 1) {
        const finished = draftStroke;
        commitBoard((prev) => ({ ...prev, strokes: [...prev.strokes, finished] }));
      }
      setDraftStroke(null);
    }
  };

  const insertShape = (shapeKind: ShapeKind) => {
    const c = viewportCenter();
    addItem({
      id: `shp-${Date.now()}`,
      layer: activeLayerForMode(workflow),
      kind: "shape",
      shapeKind,
      x: c.x - 66,
      y: c.y - 41,
      w: 132,
      h: 82,
      color: "#0071E3",
    });
    setShapeMenuOpen(false);
  };

  const insertNode = () => {
    const c = viewportCenter();
    addItem({
      id: `node-${Date.now()}`,
      layer: activeLayerForMode(workflow),
      kind: "node",
      x: c.x - 82,
      y: c.y - 36,
      w: 164,
      h: 72,
      tone: "blue",
      text: "New Concept",
      subtitle: "Drag blue dot to connect",
    });
    setShapeMenuOpen(false);
  };

  const cycleItemColor = (item: FreeformItem) => {
    const tones: StickyTone[] = ["yellow", "blue", "mint", "pink"];
    const nextTone = tones[(tones.indexOf(item.tone ?? "yellow") + 1) % tones.length];
    const colors = ["#0071E3", "#34C759", "#FF3B30", "#1D1D1F"];
    const nextColor = colors[(colors.indexOf(item.color ?? "#0071E3") + 1) % colors.length];
    commitBoard((prev) => ({
      ...prev,
      items: prev.items.map((x) =>
        x.id === item.id ? { ...x, tone: nextTone, color: nextColor } : x,
      ),
    }));
  };

  const handleEmbedYouTube = () => {
    if (addRecordingItem(ytInput)) { setYtInput(""); setYtPopoverOpen(false); return; }
    const id = parseYouTubeId(ytInput);
    if (!id) {
      flash("Paste YouTube or an approved MP4/WebM link without access tokens");
      return;
    }
    addYouTubeItem(id);
    setYtInput("");
    setYtPopoverOpen(false);
  };

  const seekVideoFromNote = (note: FreeformItem) => {
    const videoItem =
      board.items.find((it) => it.id === note.videoItemId && (it.kind === "youtube" || it.kind === "recording")) ??
      board.items.find((it) => it.kind === "youtube" || it.kind === "recording");
    if (!videoItem || typeof note.timestampSec !== "number") return;

    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) {
      const targetPanX = rect.width / 2 - (videoItem.x + videoItem.w / 2) * zoom;
      const targetPanY = rect.height / 2 - (videoItem.y + videoItem.h / 2) * zoom;
      glideToCamera(targetPanX, targetPanY, zoom);
    }

    const recording = recordingRefs.current[videoItem.id];
    if (recording) { recording.currentTime = note.timestampSec; void recording.play().catch(() => {}); }
    const iframe = ytIframesRef.current[videoItem.id];
    if (iframe?.contentWindow) {
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: "command", func: "seekTo", args: [note.timestampSec, true] }),
        "*",
      );
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: "command", func: "playVideo", args: [] }),
        "*",
      );
    }
    flash(`Jumped to ${formatTimestamp(note.timestampSec)}`);
  };

  const goToScene = (idx: number) => {
    const list = board.scenes ?? [];
    if (list.length === 0) return;
    const clamped = ((idx % list.length) + list.length) % list.length;
    const s = list[clamped];
    setActiveSceneIdx(clamped);
    glideToCamera(s.panX, s.panY, s.zoom);
  };

  const captureCurrentScene = () => {
    const nextIdx = (board.scenes?.length ?? 0) + 1;
    const scene: FreeformScene = {
      id: `scene-${Date.now()}`,
      title: `Scene ${nextIdx}`,
      panX: pan.x,
      panY: pan.y,
      zoom,
    };
    commitBoard((prev) => ({ ...prev, scenes: [...(prev.scenes ?? []), scene] }));
    setActiveSceneIdx(nextIdx - 1);
    flash(`Captured ${scene.title}`);
  };

  const visibleStrokes = board.strokes.filter((s) => showFeedbackLayer || s.layer !== "feedback");
  const visibleItems = board.items.filter((it) => showFeedbackLayer || it.layer !== "feedback");
  const itemById = new Map(visibleItems.map((it) => [it.id, it]));
  const scenes = board.scenes ?? [];

  return (
    <div
      className="relative -m-4 h-[calc(100dvh-3.5rem)] min-h-[420px] w-[calc(100%+2rem)] overflow-hidden bg-[#FBFBFD] antialiased select-none sm:-m-5 sm:w-[calc(100%+2.5rem)] lg:-m-6 lg:w-[calc(100%+3rem)]"
      style={{
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif',
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const pt = toWorld(e.clientX, e.clientY);
        const droppedText =
          e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain") || "";
        if (addRecordingItem(droppedText, pt.x - 180, pt.y - 105)) return;
        const ytId = parseYouTubeId(droppedText);
        if (ytId) {
          addYouTubeItem(ytId, pt.x - 180, pt.y - 105);
          return;
        }
        const file = e.dataTransfer.files?.[0];
        if (!file || !file.type.startsWith("image/")) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") addImageItem(reader.result, pt.x - 160, pt.y - 105);
        };
        reader.readAsDataURL(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") addImageItem(reader.result);
          };
          reader.readAsDataURL(file);
          e.target.value = "";
        }}
      />

      {/* 1. Top-Left Liquid Glass Pill + ••• PDF Export Menu */}
      <div className={`absolute left-2.5 top-2.5 z-30 flex max-w-[calc(54%-0.5rem)] items-center gap-1.5 px-2.5 py-1.5 sm:left-4 sm:top-4 sm:max-w-none sm:gap-2 sm:px-3.5 ${GLASS_PILL}`}>
        <span className="h-2 w-2 rounded-full bg-[#34C759]" title="Auto-saved" />
        <input
          type="text"
          value={board.title}
          onChange={(e) => setBoard((prev) => ({ ...prev, title: e.target.value }))}
          aria-label="Board title"
          className="w-36 bg-transparent text-[13px] font-semibold tracking-[-0.022em] text-[#1D1D1F] focus:outline-none sm:w-48"
        />
        <div className="h-4 w-px bg-black/10" />
        <button
          type="button"
          onClick={undo}
          disabled={history.past.length === 0}
          title="Undo (Ctrl+Z)"
          className="rounded-full p-1 text-[#1D1D1F] transition hover:bg-black/5 disabled:opacity-30"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={history.future.length === 0}
          title="Redo (Ctrl+Shift+Z)"
          className="rounded-full p-1 text-[#1D1D1F] transition hover:bg-black/5 disabled:opacity-30"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setMoreMenuOpen((o) => !o);
            setScenesOpen(false);
          }}
          title="Board Options & PDF Export"
          className="rounded-full p-1 text-[#1D1D1F] transition hover:bg-black/5"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>

      {moreMenuOpen ? (
        <div className={`absolute left-4 top-16 z-40 w-60 p-2 ${GLASS_CARD}`}>
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              exportBoardToPdf({ board, includeDotGrid: includeDotGridExport });
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1D1D1F] hover:bg-black/5"
          >
            <FileDown className="h-3.5 w-3.5 text-[#0071E3]" />
            Export Full Board (PDF)
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              const rect = stageRef.current?.getBoundingClientRect();
              exportBoardToPdf({
                board,
                includeDotGrid: includeDotGridExport,
                bounds: rect
                  ? { minX: -pan.x / zoom, minY: -pan.y / zoom, width: rect.width / zoom, height: rect.height / zoom }
                  : undefined,
              });
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1D1D1F] hover:bg-black/5"
          >
            <FileDown className="h-3.5 w-3.5 text-[#6E6E73]" />
            Export Current Scene (PDF)
          </button>
          <label className="mt-1 flex cursor-pointer items-center justify-between rounded-xl border-t border-black/[0.06] px-3 py-2 text-xs text-[#6E6E73]">
            <span>Include Dot Grid</span>
            <input
              type="checkbox"
              checked={includeDotGridExport}
              onChange={(e) => setIncludeDotGridExport(e.target.checked)}
              className="accent-[#0071E3]"
            />
          </label>
        </div>
      ) : null}

      {/* 2. Top-Center Apple Freeform Icon-Only Insert Pill */}
      <div className={`absolute left-1/2 top-4 z-30 hidden -translate-x-1/2 items-center gap-1 px-2 py-1.5 md:flex ${GLASS_PILL}`}>
        <button
          type="button"
          title="Sticky Note"
          onClick={() => {
            const c = viewportCenter();
            addItem({
              id: `stk-${Date.now()}`,
              layer: activeLayerForMode(workflow),
              kind: "sticky",
              x: c.x - 98,
              y: c.y - 98,
              w: 196,
              h: 196,
              tone: "yellow",
              text: "Write note…",
            });
          }}
          className="rounded-full p-2 text-[#1D1D1F] transition hover:bg-black/5"
        >
          <StickyNote className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Shapes & Diagram Nodes"
          onClick={() => {
            setShapeMenuOpen((o) => !o);
            setYtPopoverOpen(false);
          }}
          className={`rounded-full p-2 transition ${shapeMenuOpen ? "bg-[#0071E3] text-white" : "text-[#1D1D1F] hover:bg-black/5"}`}
        >
          <Shapes className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Text Box"
          onClick={() => {
            const c = viewportCenter();
            addItem({
              id: `txt-${Date.now()}`,
              layer: activeLayerForMode(workflow),
              kind: "text",
              x: c.x - 110,
              y: c.y - 32,
              w: 220,
              h: 64,
              text: "Tap to edit text",
            });
          }}
          className="rounded-full p-2 text-[#1D1D1F] transition hover:bg-black/5"
        >
          <Type className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Paste (Ctrl+V) or Upload Diagram"
          onClick={() => fileInputRef.current?.click()}
          className="rounded-full p-2 text-[#1D1D1F] transition hover:bg-black/5"
        >
          <ImagePlus className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Embed class recording or YouTube"
          aria-label="Embed class recording or YouTube"
          onClick={() => {
            setYtPopoverOpen((o) => !o);
            setShapeMenuOpen(false);
          }}
          className={`rounded-full p-2 transition ${ytPopoverOpen ? "bg-[#FF3B30] text-white" : "text-[#1D1D1F] hover:bg-black/5"}`}
        >
          <Video className="h-4 w-4" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-black/10" />
        <button
          type="button"
          title="Markup Pen (PencilKit)"
          onClick={() => {
            setMarkupOpen((o) => {
              const next = !o;
              setTool(next ? "pen" : "select");
              return next;
            });
          }}
          className={`rounded-full p-2 transition ${markupOpen ? "bg-[#0071E3] text-white" : "text-[#1D1D1F] hover:bg-black/5"
            }`}
        >
          <Pen className="h-4 w-4" />
        </button>
      </div>

      {/* 3. Top-Right Workflow Pill */}
      <div className={`absolute right-2.5 top-2.5 z-30 flex items-center gap-1 px-1.5 py-1 sm:right-4 sm:top-4 sm:gap-2 sm:px-2 sm:py-1.5 ${GLASS_PILL}`}>
        <div className="inline-flex rounded-full bg-black/[0.04] p-0.5">
          {(
            [
              { id: "teacher", label: "Teacher" },
              { id: "student", label: "Student" },
              { id: "review", label: "Red-Pen Review" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setWorkflow(m.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium tracking-[-0.011em] transition ${workflow === m.id
                  ? "bg-white text-[#1D1D1F] shadow-2xs"
                  : "text-[#6E6E73] hover:text-[#1D1D1F]"
                }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {workflow === "teacher" ? (
          <button
            type="button"
            onClick={() => {
              setBoard((prev) => ({ ...prev, sharedWithClass: true }));
              flash("Board shared with class");
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#0071E3] px-3 py-1 text-xs font-medium tracking-[-0.011em] text-white transition hover:bg-[#0077ED]"
          >
            <Send className="h-3 w-3" />
            Share Board
          </button>
        ) : workflow === "student" ? (
          <button
            type="button"
            onClick={() => {
              setBoard((prev) => ({ ...prev, submittedAt: new Date().toISOString() }));
              flash("Answer submitted to teacher");
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#0071E3] px-3 py-1 text-xs font-medium tracking-[-0.011em] text-white transition hover:bg-[#0077ED]"
          >
            <Send className="h-3 w-3" />
            Submit Answer
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setBoard((prev) => ({ ...prev, reviewedAt: new Date().toISOString() }));
              flash("Returned graded board");
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30] px-3 py-1 text-xs font-medium tracking-[-0.011em] text-white transition hover:bg-[#E0352B]"
          >
            <Check className="h-3 w-3" />
            Return Graded
          </button>
        )}
      </div>

      {/* Popovers */}
      {shapeMenuOpen ? (
        <div className={`absolute left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-1 px-2.5 py-1.5 ${GLASS_PILL}`}>
          <button type="button" onClick={insertNode} className="rounded-full px-3 py-1 text-xs font-medium text-[#1D1D1F] hover:bg-black/5">
            Diagram Node
          </button>
          <button type="button" onClick={() => insertShape("rect")} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[#1D1D1F] hover:bg-black/5">
            <Square className="h-3 w-3" /> Rect
          </button>
          <button type="button" onClick={() => insertShape("circle")} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[#1D1D1F] hover:bg-black/5">
            <Circle className="h-3 w-3" /> Circle
          </button>
          <button type="button" onClick={() => insertShape("arrow")} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[#1D1D1F] hover:bg-black/5">
            <ArrowUpRight className="h-3 w-3" /> Arrow
          </button>
        </div>
      ) : null}

      {ytPopoverOpen ? (
        <div className={`absolute left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-2 px-3 py-1.5 ${GLASS_PILL}`}>
          <Video className="h-3.5 w-3.5 text-[#FF3B30]" />
          <input
            type="text"
            placeholder="YouTube or recording URL"
            aria-label="YouTube or classroom recording URL"
            value={ytInput}
            onChange={(e) => setYtInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleEmbedYouTube()}
            className="w-56 bg-transparent text-xs text-[#1D1D1F] focus:outline-none"
          />
          <button type="button" onClick={handleEmbedYouTube} className="rounded-full bg-[#0071E3] px-3 py-1 text-xs font-medium text-white">
            Embed
          </button>
        </div>
      ) : null}

      {toast ? (
        <div className={`absolute left-1/2 top-16 z-30 -translate-x-1/2 px-4 py-1.5 text-xs font-medium text-[#1D1D1F] ${GLASS_PILL}`}>
          {toast}
        </div>
      ) : null}

      {/* Whisper-Quiet Dot-Grid Canvas */}
      <div
        ref={stageRef}
        data-canvas-bg="true"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const rect = stageRef.current?.getBoundingClientRect();
            const nextZoom = Math.max(0.25, Math.min(3, Number((zoom - e.deltaY * 0.0015).toFixed(2))));
            if (rect) {
              const cx = e.clientX - rect.left;
              const cy = e.clientY - rect.top;
              const scaleRatio = nextZoom / zoom;
              setPan((p) => ({
                x: cx - (cx - p.x) * scaleRatio,
                y: cy - (cy - p.y) * scaleRatio,
              }));
            }
            setZoom(nextZoom);
          } else {
            setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
          }
        }}
        className={`h-full w-full touch-none ${spacePressed || tool === "select" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
          }`}
        style={{
          backgroundImage:
            initialMode === "student"
              ? "radial-gradient(#A8B0C0 1.25px, transparent 1.4px)"
              : "radial-gradient(#E5E5EA 1.2px, transparent 1.2px)",
          backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        <div
          data-canvas-bg="true"
          className="relative h-full w-full origin-top-left"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: gliding ? "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)" : undefined,
          }}
        >
          {/* Smart Magnetic Snap Guides + Cubic Bezier Connectors + Strokes + Lasso */}
          <svg className="pointer-events-none absolute inset-0 h-[4000px] w-[4000px] overflow-visible">
            <defs>
              <marker id="ff-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#0071E3" />
              </marker>
            </defs>

            {snapGuides.x !== null ? (
              <line x1={snapGuides.x} y1={-2000} x2={snapGuides.x} y2={4000} stroke="#0071E3" strokeWidth={1} />
            ) : null}
            {snapGuides.y !== null ? (
              <line x1={-2000} y1={snapGuides.y} x2={4000} y2={snapGuides.y} stroke="#0071E3" strokeWidth={1} />
            ) : null}

            {board.connectors.map((c) => {
              const from = itemById.get(c.fromId);
              const to = itemById.get(c.toId);
              if (!from || !to) return null;
              return (
                <path
                  key={c.id}
                  d={curvedConnectorPath(from, to)}
                  fill="none"
                  stroke={c.color ?? "#0071E3"}
                  strokeWidth={2}
                  markerEnd="url(#ff-arrow)"
                />
              );
            })}

            {connectDraft && itemById.get(connectDraft.fromId) ? (
              <line
                x1={itemById.get(connectDraft.fromId)!.x + itemById.get(connectDraft.fromId)!.w / 2}
                y1={itemById.get(connectDraft.fromId)!.y + itemById.get(connectDraft.fromId)!.h / 2}
                x2={connectDraft.toPt.x}
                y2={connectDraft.toPt.y}
                stroke="#0071E3"
                strokeWidth={2}
                strokeDasharray="4 4"
              />
            ) : null}

            {[...visibleStrokes, ...(draftStroke ? [draftStroke] : [])].map((stk) => (
              <path
                key={stk.id}
                d={pointsToSmoothBezierPath(stk.points)}
                fill="none"
                stroke={stk.color}
                strokeWidth={stk.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity={stk.tool === "highlighter" ? 0.35 : 0.95}
              />
            ))}

            {lassoPts && lassoPts.length > 1 ? (
              <path
                d={`${pointsToSmoothBezierPath(lassoPts)} Z`}
                fill="rgba(0,113,227,0.06)"
                stroke="#0071E3"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            ) : null}
          </svg>

          {/* Lasso Shared Bounding Box */}
          {lassoGroup ? (
            <div
              style={{
                left: lassoGroup.box.x,
                top: lassoGroup.box.y,
                width: lassoGroup.box.w,
                height: lassoGroup.box.h,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                const origPositions: Record<string, { x: number; y: number }> = {};
                for (const id of lassoGroup.itemIds) {
                  const it = board.items.find((x) => x.id === id);
                  if (it && canModifyItem(it)) origPositions[id] = { x: it.x, y: it.y };
                }
                const origStrokes: Record<string, FreeformPoint[]> = {};
                for (const id of lassoGroup.strokeIds) {
                  const st = board.strokes.find((x) => x.id === id);
                  if (st && !(workflow === "student" && st.layer === "teacher")) {
                    origStrokes[id] = st.points;
                  }
                }
                dragRef.current = {
                  kind: "lassoMove",
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: lassoGroup.box.x,
                  origY: lassoGroup.box.y,
                  origW: lassoGroup.box.w,
                  origH: lassoGroup.box.h,
                  origPositions,
                  origStrokes,
                };
              }}
              className="absolute z-20 cursor-move rounded-xl border border-dashed border-[#0071E3] bg-[#0071E3]/[0.04]"
            >
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={deleteLassoGroup}
                className={`absolute -top-9 left-1/2 -translate-x-1/2 px-2.5 py-1 text-[11px] font-medium text-[#FF3B30] ${GLASS_PILL}`}
              >
                Delete Selection
              </button>
            </div>
          ) : null}

          {/* Frameless Draggable Objects */}
          {visibleItems.map((item, itemIndex) => {
            const isSelected = selectedId === item.id;
            const editable = canModifyItem(item);
            const justPasted = recentPasteId === item.id;

            return (
              <div
                key={item.id}
                style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedId(item.id);
                  setLassoGroup(null);
                  if (tool === "eraser" && editable) {
                    commitBoard((prev) => ({
                      ...prev,
                      items: prev.items.filter((x) => x.id !== item.id),
                    }));
                    return;
                  }
                  if (!editable || item.locked) return;
                  dragRef.current = {
                    kind: "move",
                    itemId: item.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: item.x,
                    origY: item.y,
                    origW: item.w,
                    origH: item.h,
                  };
                }}
                className={`group absolute transition-transform duration-200 ${justPasted ? "scale-95" : "scale-100"
                  } ${isSelected ? "ring-1 ring-[#0071E3]" : ""} ${item.kind === "node" || item.kind === "sticky" || item.kind === "youtube" || item.kind === "recording" || item.kind === "image"
                    ? "rounded-2xl"
                    : ""
                  }`}
              >
                {/* Floating Contextual Pill 12px above Selection */}
                {isSelected ? (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute -top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-0.5 px-2 py-1 ${GLASS_PILL}`}
                  >
                    {(item.kind === "sticky" || item.kind === "node" || item.kind === "shape") ? (
                      <button
                        type="button"
                        title="Color"
                        onClick={() => cycleItemColor(item)}
                        className="rounded-full p-1.5 text-[#1D1D1F] hover:bg-black/5"
                      >
                        <Palette className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      title={item.locked ? "Unlock" : "Lock"}
                      onClick={() =>
                        commitBoard((prev) => ({
                          ...prev,
                          items: prev.items.map((x) => (x.id === item.id ? { ...x, locked: !x.locked } : x)),
                        }))
                      }
                      className="rounded-full p-1.5 text-[#1D1D1F] hover:bg-black/5"
                    >
                      {item.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      title="Bring Front"
                      onClick={() =>
                        commitBoard((prev) => ({
                          ...prev,
                          items: [...prev.items.filter((x) => x.id !== item.id), item],
                        }))
                      }
                      className="rounded-full p-1.5 text-[#1D1D1F] hover:bg-black/5"
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Duplicate"
                      onClick={() =>
                        addItem({ ...item, id: `${item.kind}-${Date.now()}`, x: item.x + 28, y: item.y + 28, locked: false })
                      }
                      className="rounded-full p-1.5 text-[#1D1D1F] hover:bg-black/5"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                    </button>
                    {editable ? (
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => {
                          commitBoard((prev) => ({
                            ...prev,
                            items: prev.items.filter((x) => x.id !== item.id),
                            connectors: prev.connectors.filter((c) => c.fromId !== item.id && c.toId !== item.id),
                          }));
                          setSelectedId(null);
                        }}
                        className="rounded-full p-1.5 text-[#FF3B30] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {/* 4 Translucent Blue Connection Handles on Diagram Nodes */}
                {item.kind === "node"
                  ? NODE_HANDLES.map((h) => (
                    <button
                      key={h.key}
                      type="button"
                      title="Drag to connect"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setConnectDraft({ fromId: item.id, toPt: toWorld(e.clientX, e.clientY) });
                      }}
                      className={`absolute z-20 h-3 w-3 rounded-full border border-white bg-[#0071E3]/80 opacity-0 shadow-xs transition group-hover:opacity-100 ${h.pos}`}
                    />
                  ))
                  : null}

                {item.kind === "node" ? (
                  <div
                    className={`flex h-full w-full flex-col justify-center rounded-2xl border border-black/[0.06] px-4 shadow-xs ${STICKY_BG[item.tone ?? "blue"]
                      }`}
                  >
                    <input
                      type="text"
                      aria-label={`Concept node ${itemIndex + 1}`}
                      value={item.text ?? ""}
                      readOnly={!editable}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const v = e.target.value;
                        setBoard((prev) => ({
                          ...prev,
                          items: prev.items.map((x) => (x.id === item.id ? { ...x, text: v } : x)),
                        }));
                      }}
                      className="bg-transparent text-[13px] font-medium tracking-[-0.011em] text-[#1D1D1F] focus:outline-none"
                    />
                    {item.subtitle ? (
                      <span className="text-[12px] text-[#6E6E73]">{item.subtitle}</span>
                    ) : null}
                  </div>
                ) : null}

                {item.kind === "sticky" ? (
                  <div
                    className={`relative flex h-full w-full flex-col rounded-2xl border border-black/[0.05] p-3.5 shadow-[0_10px_24px_-6px_rgba(0,0,0,0.10)] ${item.layer === "feedback" ? "bg-[#FCE2E8]" : STICKY_BG[item.tone ?? "yellow"]
                      }`}
                  >
                    {typeof item.timestampSec === "number" ? (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => seekVideoFromNote(item)}
                        className="mb-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#0071E3] shadow-2xs transition hover:bg-white"
                      >
                        <Play className="h-2.5 w-2.5 fill-current" />
                        {formatTimestamp(item.timestampSec)}
                      </button>
                    ) : null}
                    <textarea
                      aria-label={`Sticky note ${itemIndex + 1}`}
                      value={item.text ?? ""}
                      readOnly={!editable}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const v = e.target.value;
                        setBoard((prev) => ({
                          ...prev,
                          items: prev.items.map((x) => (x.id === item.id ? { ...x, text: v } : x)),
                        }));
                      }}
                      className="h-full w-full flex-1 resize-none bg-transparent text-[14px] font-normal leading-[1.45] text-[#1D1D1F] focus:outline-none"
                    />
                  </div>
                ) : null}

                {item.kind === "text" ? (
                  <textarea
                    aria-label={`Text block ${itemIndex + 1}`}
                    value={item.text ?? ""}
                    readOnly={!editable}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBoard((prev) => ({
                        ...prev,
                        items: prev.items.map((x) => (x.id === item.id ? { ...x, text: v } : x)),
                      }));
                    }}
                    className="h-full w-full resize-none bg-transparent p-1.5 text-[14px] font-normal leading-[1.45] text-[#1D1D1F] focus:outline-none"
                  />
                ) : null}

                {item.kind === "youtube" ? (
                  <div className="relative h-full w-full overflow-hidden rounded-2xl border border-black/[0.08] bg-black shadow-[0_12px_32px_rgba(0,0,0,0.10)]">
                    <div className="absolute inset-x-2 top-2 z-10 flex items-center justify-between rounded-full bg-white/85 px-2.5 py-1 opacity-0 shadow-sm backdrop-blur-md transition group-hover:opacity-100">
                      <span className="inline-flex cursor-grab items-center gap-1 text-[11px] font-medium text-[#1D1D1F]">
                        <GripHorizontal className="h-3.5 w-3.5" />
                        Drag
                      </span>
                      <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            const sec = Math.floor(ytTimesRef.current[item.id] ?? 0);
                            addItem({
                              id: `stk-${Date.now()}`,
                              layer: activeLayerForMode(workflow),
                              kind: "sticky",
                              x: item.x + item.w + 16,
                              y: item.y,
                              w: 204,
                              h: 170,
                              tone: "yellow",
                              timestampSec: sec,
                              videoItemId: item.id,
                              text: "Key takeaway at this moment…",
                            });
                          }}
                          className="rounded-full bg-[#0071E3] px-2.5 py-0.5 text-[10px] font-medium text-white hover:bg-[#0077ED]"
                        >
                          + Pin Time
                        </button>
                      </div>
                    </div>
                    <iframe
                      ref={(el) => {
                        ytIframesRef.current[item.id] = el;
                      }}
                      onLoad={() => {
                        ytIframesRef.current[item.id]?.contentWindow?.postMessage(
                          JSON.stringify({ event: "listening" }),
                          "*",
                        );
                      }}
                      src={`https://www.youtube-nocookie.com/embed/${item.videoId}?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1`}
                      title="YouTube lesson"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                ) : null}

                {item.kind === "recording" && normalizeClassRecordingReference(item.recordingUrl) ? (
                  <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-black">
                    <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1 text-[11px] font-medium">
                      <span className="inline-flex cursor-grab items-center gap-1"><GripHorizontal className="h-3.5 w-3.5" /> Class recording</span>
                      {initialMode === "teacher" && workflow === "teacher" ? (
                        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => {
                          const url = normalizeClassRecordingReference(item.recordingUrl);
                          if (url) setPublishPayload({ contentType: "studio_video", defaultTitle: "Classroom recording", body: JSON.stringify({ source: "class_recording", url }) });
                        }} className="rounded-full bg-[#0071E3] px-2.5 py-0.5 text-[10px] text-white">Publish to Learn</button>
                      ) : null}
                      <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => {
                        const sec = Math.floor(recordingRefs.current[item.id]?.currentTime ?? 0);
                        addItem({ id: `stk-${crypto.randomUUID()}`, layer: activeLayerForMode(workflow), kind: "sticky",
                          x: item.x + item.w + 16, y: item.y, w: 204, h: 170, tone: "yellow",
                          timestampSec: sec, videoItemId: item.id, text: "Key takeaway at this moment…" });
                      }} className="rounded-full bg-[#0071E3] px-2.5 py-0.5 text-[10px] text-white">+ Pin Time</button>
                    </div>
                    <video ref={(el) => { recordingRefs.current[item.id] = el; }} src={normalizeClassRecordingReference(item.recordingUrl)}
                      aria-label="Classroom recording" controls playsInline preload="metadata"
                      onPointerDown={(e) => e.stopPropagation()} className="min-h-0 flex-1 w-full object-contain" />
                  </div>
                ) : null}

                {item.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.src}
                    alt="Board diagram"
                    draggable={false}
                    className="h-full w-full rounded-2xl bg-white object-contain shadow-md ring-1 ring-black/[0.06]"
                  />
                ) : null}

                {item.kind === "shape" ? (
                  <svg className="h-full w-full overflow-visible">
                    {item.shapeKind === "rect" ? (
                      <rect
                        x={2}
                        y={2}
                        width={Math.max(10, item.w - 4)}
                        height={Math.max(10, item.h - 4)}
                        rx={12}
                        fill="rgba(255,255,255,0.65)"
                        stroke={item.color ?? "#0071E3"}
                        strokeWidth={2}
                      />
                    ) : item.shapeKind === "circle" ? (
                      <ellipse
                        cx={item.w / 2}
                        cy={item.h / 2}
                        rx={Math.max(6, item.w / 2 - 2)}
                        ry={Math.max(6, item.h / 2 - 2)}
                        fill="rgba(255,255,255,0.65)"
                        stroke={item.color ?? "#0071E3"}
                        strokeWidth={2}
                      />
                    ) : (
                      <g stroke={item.color ?? "#0071E3"} strokeWidth={2.5} fill="none">
                        <line x1={6} y1={item.h / 2} x2={item.w - 10} y2={item.h / 2} />
                        <polyline points={`${item.w - 18},${item.h / 2 - 6} ${item.w - 8},${item.h / 2} ${item.w - 18},${item.h / 2 + 6}`} />
                      </g>
                    )}
                  </svg>
                ) : null}

                {item.kind === "stamp" ? (
                  <div
                    className={`flex h-full w-full items-center justify-center rounded-full border px-3 text-xs font-semibold shadow-xs ${item.stampKind === "correct"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-red-300 bg-red-50 text-[#FF3B30]"
                      }`}
                  >
                    {item.stampKind === "correct" ? "✓ Correct" : "✗ Needs Revision"}
                  </div>
                ) : null}

                {/* 8 Crisp White Circular Resize Handles with #0071E3 Border */}
                {isSelected && editable && !item.locked && item.kind !== "stamp"
                  ? RESIZE_HANDLES.map((rh) => (
                    <div
                      key={rh.dir}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          kind: "resize",
                          itemId: item.id,
                          dir: rh.dir,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: item.x,
                          origY: item.y,
                          origW: item.w,
                          origH: item.h,
                        };
                      }}
                      className={`absolute z-20 h-2 w-2 rounded-full border border-[#0071E3] bg-white shadow-2xs ${rh.pos} ${rh.cursor}`}
                    />
                  ))
                  : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact zoom pill on narrow phones so users see current zoom level cleanly */}
      <div className={`absolute right-2.5 bottom-[max(4.25rem,calc(env(safe-area-inset-bottom)+3.75rem))] z-30 flex items-center gap-0.5 px-2 py-1 sm:hidden ${GLASS_PILL}`}>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
          aria-label="Zoom out"
          className="rounded-full p-1.5 text-[#6E6E73] active:bg-black/10"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[34px] text-center text-[10px] font-semibold tabular-nums text-[#1D1D1F]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
          aria-label="Zoom in"
          className="rounded-full p-1.5 text-[#6E6E73] active:bg-black/10"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-Left Zoom & Scenes Pill (hidden on narrow phones to prevent dock collision) */}
      <div className={`absolute bottom-4 left-4 z-30 hidden items-center gap-1 px-2.5 py-1 sm:flex ${GLASS_PILL}`}>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}
          title="Zoom out"
          className="rounded-full p-1 text-[#6E6E73] hover:bg-black/5"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[38px] text-center text-[11px] font-medium tabular-nums text-[#1D1D1F]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}
          title="Zoom in"
          className="rounded-full p-1 text-[#6E6E73] hover:bg-black/5"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => glideToCamera(0, 0, 1)}
          title="Fit to screen"
          className="rounded-full p-1 text-[#6E6E73] hover:bg-black/5"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-black/10" />
        <button
          type="button"
          onClick={() => {
            setScenesOpen((o) => !o);
            setMoreMenuOpen(false);
          }}
          title="Guided Scenes"
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums transition ${scenesOpen ? "bg-[#0071E3] text-white" : "text-[#1D1D1F] hover:bg-black/5"
            }`}
        >
          <Bookmark className="h-3 w-3" />
          {scenes.length > 0 ? `${Math.min(activeSceneIdx + 1, scenes.length)}/${scenes.length}` : "0"}
        </button>
      </div>

      {/* Scenes Popover */}
      {scenesOpen ? (
        <div className={`absolute bottom-16 left-4 z-40 w-64 space-y-2 p-2.5 ${GLASS_CARD}`}>
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Scenes
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => goToScene(activeSceneIdx - 1)}
                title="Previous scene"
                className="rounded-full p-1 text-[#1D1D1F] hover:bg-black/5"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => goToScene(activeSceneIdx + 1)}
                title="Next scene"
                className="rounded-full p-1 text-[#1D1D1F] hover:bg-black/5"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {scenes.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToScene(idx)}
                className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition ${idx === activeSceneIdx
                    ? "bg-[#0071E3]/10 font-semibold text-[#0071E3]"
                    : "text-[#1D1D1F] hover:bg-black/5"
                  }`}
              >
                <span className="truncate">{s.title}</span>
                <span className="text-[10px] tabular-nums text-[#6E6E73]">
                  {Math.round(s.zoom * 100)}%
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={captureCurrentScene}
            className="flex w-full items-center justify-center gap-1 rounded-xl bg-[#0071E3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED]"
          >
            <Plus className="h-3.5 w-3.5" />
            Capture Current View
          </button>
        </div>
      ) : null}

      {/* Tactile Apple PencilKit Bottom Palette */}
      {markupOpen ? (
        <div className={`absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto px-2 py-1.5 transition-all duration-200 sm:bottom-4 sm:max-w-none sm:gap-1.5 sm:overflow-visible sm:px-3 ${GLASS_PILL}`}>
          {(
            [
              { id: "pen", title: "Fine Pen", Icon: Pen },
              { id: "highlighter", title: "Chisel Highlighter", Icon: Highlighter },
              { id: "eraser", title: "Eraser", Icon: Eraser },
              { id: "lasso", title: "Lasso Select", Icon: Lasso },
              { id: "select", title: "Select / Pan", Icon: MousePointer2 },
            ] as const
          ).map(({ id, title, Icon }) => {
            const active = tool === id;
            return (
              <button
                key={id}
                type="button"
                title={title}
                onClick={() => setTool(id)}
                className={`rounded-full p-2 transition-all duration-200 ${active
                    ? "-translate-y-1.5 bg-[#1D1D1F] text-white shadow-md"
                    : "text-[#1D1D1F] hover:bg-black/5"
                  }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}

          {workflow === "review" ? (
            <button
              type="button"
              title="Correction Stamps"
              onClick={() => {
                setTool("stamp");
                setStampKind((s) => (s === "correct" ? "revision" : "correct"));
              }}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${tool === "stamp" ? "-translate-y-1 bg-[#FF3B30] text-white shadow-sm" : "text-[#FF3B30] hover:bg-red-50"
                }`}
            >
              {stampKind === "correct" ? "✓ Correct" : "✗ Needs Revision"}
            </button>
          ) : null}

          <div className="mx-1 h-4 w-px bg-black/10" />

          {PEN_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.label}
              onClick={() => setPenColor(c.value)}
              className={`h-5 w-5 rounded-full border transition ${penColor === c.value ? "scale-110 ring-2 ring-[#0071E3] ring-offset-1" : "border-black/15"
                }`}
              style={{ backgroundColor: c.value }}
            />
          ))}

          <div className="mx-1 h-4 w-px bg-black/10" />

          {STROKE_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              title={`Stroke ${w}px`}
              onClick={() => setStrokeWidth(w)}
              className={`flex h-6 w-6 items-center justify-center rounded-full ${strokeWidth === w ? "bg-[#1D1D1F] text-white" : "text-[#6E6E73] hover:bg-black/5"
                }`}
            >
              <span className="rounded-full bg-current" style={{ width: w + 2, height: w + 2 }} />
            </button>
          ))}
        </div>
      ) : null}
      {initialMode === "teacher" && <PublishToTopicModal tenant={tenant} payload={publishPayload} onClose={() => setPublishPayload(null)} />}
    </div>
  );
}
