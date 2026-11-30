"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Circle,
  Crop,
  Download,
  Eraser,
  FileUp,
  Highlighter,
  Maximize2,
  Minimize2,
  Minus,
  Pen,
  Plus,
  Pointer,
  Redo2,
  Send,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";

type Tool =
  | "pen"
  | "highlighter"
  | "laser"
  | "line"
  | "rect"
  | "circle"
  | "arrow"
  | "text"
  | "eraser";
type BoardBg = "blank" | "grid" | "ruled" | "dark";

const COLORS = [
  "#18181B",
  "#2563EB",
  "#DC2626",
  "#16A34A",
  "#EA580C",
  "#7C3AED",
  "#0891B2",
  "#FFFFFF",
];

type CropRect = { x: number; y: number; w: number; h: number };
type SlideData = {
  id: string;
  bgImageDataUrl?: string;
  inkDataUrl?: string;
};

const CANVAS_W = 1280;
const CANVAS_H = 720;

export function ClassroomWhiteboard({
  onSaveSnapshot,
  onSaveCroppedDiagram,
  onPublishSnapshot,
  onPublishCroppedDiagram,
  pendingInsertImage,
  onConsumedInsertImage,
}: {
  onSaveSnapshot?: (title: string, dataUrl: string) => void;
  onSaveCroppedDiagram?: (title: string, dataUrl: string) => void;
  onPublishSnapshot?: (title: string, dataUrl: string) => void;
  onPublishCroppedDiagram?: (title: string, dataUrl: string) => void;
  pendingInsertImage?: string | null;
  onConsumedInsertImage?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>("#18181B");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [bg, setBg] = useState<BoardBg>("grid");
  const [fullscreen, setFullscreen] = useState(false);
  const [boardTitle, setBoardTitle] = useState("Class Board Notes");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  // Multi-slide state
  const [slides, setSlides] = useState<SlideData[]>([{ id: "slide_1" }]);
  const [slideIdx, setSlideIdx] = useState(0);
  const slidesRef = useRef(slides);
  slidesRef.current = slides;

  // Undo / Redo per current slide
  const historyRef = useRef<ImageData[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const drawingRef = useRef(false);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointsRef = useRef<{ x: number; y: number }[]>([]);
  const preShapeSnapshotRef = useRef<ImageData | null>(null);

  // Laser trail
  const laserPointsRef = useRef<{ x: number; y: number; ts: number }[]>([]);

  // Crop-to-Reuse modal
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropTitle, setCropTitle] = useState("Cropped Diagram");
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const cropDraggingRef = useRef<{ startX: number; startY: number } | null>(null);

  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1);
    trimmed.push(snap);
    if (trimmed.length > 30) trimmed.shift();
    historyRef.current = trimmed;
    historyIdxRef.current = trimmed.length - 1;
  }, []);

  const loadSlideIntoCanvas = useCallback(
    (slide: SlideData | undefined) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      historyRef.current = [];
      historyIdxRef.current = -1;

      if (slide?.inkDataUrl) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          pushHistory();
        };
        img.src = slide.inkDataUrl;
      } else {
        pushHistory();
      }
    },
    [pushHistory],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const laser = laserCanvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    if (laser) {
      laser.width = CANVAS_W;
      laser.height = CANVAS_H;
    }
    loadSlideIntoCanvas(slidesRef.current[0]);
  }, [loadSlideIntoCanvas]);

  // Laser animation loop
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const laser = laserCanvasRef.current;
      const lctx = laser?.getContext("2d");
      if (laser && lctx) {
        const now = Date.now();
        laserPointsRef.current = laserPointsRef.current.filter((p) => now - p.ts < 1100);
        lctx.clearRect(0, 0, laser.width, laser.height);
        const pts = laserPointsRef.current;
        if (pts.length > 1) {
          for (let i = 1; i < pts.length; i++) {
            const age = (now - pts[i].ts) / 1100;
            const alpha = Math.max(0, 1 - age);
            lctx.save();
            lctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
            lctx.shadowColor = `rgba(239, 68, 68, ${alpha * 0.9})`;
            lctx.shadowBlur = 12;
            lctx.lineWidth = 5 * (1 - age * 0.5);
            lctx.lineCap = "round";
            lctx.beginPath();
            lctx.moveTo(pts[i - 1].x, pts[i - 1].y);
            lctx.lineTo(pts[i].x, pts[i].y);
            lctx.stroke();
            lctx.restore();
          }
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const persistCurrentSlideInk = useCallback(
    (idx: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const inkDataUrl = canvas.toDataURL("image/png");
      setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, inkDataUrl } : s)));
    },
    [],
  );

  const switchSlide = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= slides.length || nextIdx === slideIdx) return;
    persistCurrentSlideInk(slideIdx);
    setSlideIdx(nextIdx);
    setTimeout(() => loadSlideIntoCanvas(slidesRef.current[nextIdx]), 0);
  };

  const addSlide = () => {
    persistCurrentSlideInk(slideIdx);
    const nextSlide: SlideData = { id: `slide_${Date.now()}` };
    const nextSlides = [...slidesRef.current, nextSlide];
    setSlides(nextSlides);
    const nextIdx = nextSlides.length - 1;
    setSlideIdx(nextIdx);
    setTimeout(() => loadSlideIntoCanvas(nextSlide), 0);
  };

  // External image insertion from Offline Library
  useEffect(() => {
    if (!pendingInsertImage) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const img = new Image();
    img.onload = () => {
      const maxW = canvas.width * 0.55;
      const scale = Math.min(1, maxW / img.width);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      pushHistory();
      onConsumedInsertImage?.();
    };
    img.src = pendingInsertImage;
  }, [pendingInsertImage, onConsumedInsertImage, pushHistory]);

  const undo = () => {
    if (historyIdxRef.current <= 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    historyIdxRef.current -= 1;
    ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0);
  };

  const redo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    historyIdxRef.current += 1;
    ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0);
  };

  const clearBoard = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pushHistory();
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    activeTool: Tool,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();

    if (activeTool === "line") {
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    } else if (activeTool === "rect") {
      ctx.strokeRect(sx, sy, ex - sx, ey - sy);
    } else if (activeTool === "circle") {
      const rx = (ex - sx) / 2;
      const ry = (ey - sy) / 2;
      ctx.ellipse(sx + rx, sy + ry, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (activeTool === "arrow") {
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      const angle = Math.atan2(ey - sy, ex - sx);
      const head = Math.max(10, strokeWidth * 3.5);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - head * Math.cos(angle - Math.PI / 6), ey - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - head * Math.cos(angle + Math.PI / 6), ey - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const pt = getCoords(e);
    if (tool === "laser") {
      canvas.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      laserPointsRef.current.push({ ...pt, ts: Date.now() });
      return;
    }

    if (tool === "text") {
      const text = window.prompt("Enter label or formula:");
      if (text?.trim()) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = `600 ${Math.max(18, strokeWidth * 5)}px system-ui, sans-serif`;
        ctx.fillText(text.trim(), pt.x, pt.y);
        ctx.restore();
        pushHistory();
      }
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    startPtRef.current = pt;
    pointsRef.current = [pt];

    if (tool === "pen" || tool === "highlighter" || tool === "eraser") {
      preShapeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } else {
      preShapeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const pt = getCoords(e);

    if (tool === "laser") {
      laserPointsRef.current.push({ ...pt, ts: Date.now() });
      return;
    }

    if (tool === "pen" || tool === "highlighter" || tool === "eraser") {
      pointsRef.current.push(pt);
      const pts = pointsRef.current;

      if (preShapeSnapshotRef.current && tool !== "eraser") {
        ctx.putImageData(preShapeSnapshotRef.current, 0, 0);
      }

      ctx.save();
      ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
      ctx.globalAlpha = tool === "highlighter" ? 0.32 : 1;
      ctx.strokeStyle = tool === "eraser" ? "rgba(0,0,0,1)" : color;
      ctx.lineWidth =
        tool === "highlighter" ? strokeWidth * 4 : tool === "eraser" ? strokeWidth * 5 : strokeWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (tool === "eraser") {
        const prev = pts[pts.length - 2] ?? pt;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      } else if (pts.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (pts[i].x + pts[i + 1].x) / 2;
          const midY = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (preShapeSnapshotRef.current) {
      ctx.putImageData(preShapeSnapshotRef.current, 0, 0);
      drawShape(ctx, tool, startPtRef.current.x, startPtRef.current.y, pt.x, pt.y);
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    preShapeSnapshotRef.current = null;
    pointsRef.current = [];
    if (tool !== "laser") {
      pushHistory();
    }
  };

  const exportBoardPng = async (): Promise<string | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext("2d");
    if (!octx) return null;

    octx.fillStyle = bg === "dark" ? "#0F172A" : "#FFFFFF";
    octx.fillRect(0, 0, out.width, out.height);

    if (bg === "grid") {
      octx.strokeStyle = "#E5E7EB";
      octx.lineWidth = 1;
      for (let x = 0; x < out.width; x += 32) {
        octx.beginPath();
        octx.moveTo(x, 0);
        octx.lineTo(x, out.height);
        octx.stroke();
      }
      for (let y = 0; y < out.height; y += 32) {
        octx.beginPath();
        octx.moveTo(0, y);
        octx.lineTo(out.width, y);
        octx.stroke();
      }
    } else if (bg === "ruled") {
      octx.strokeStyle = "#DBEAFE";
      octx.lineWidth = 1;
      for (let y = 40; y < out.height; y += 36) {
        octx.beginPath();
        octx.moveTo(0, y);
        octx.lineTo(out.width, y);
        octx.stroke();
      }
    }

    const bgUrl = slides[slideIdx]?.bgImageDataUrl;
    if (bgUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(out.width / img.width, out.height / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          octx.drawImage(img, (out.width - w) / 2, (out.height - h) / 2, w, h);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = bgUrl;
      });
    }

    octx.drawImage(canvas, 0, 0);
    return out.toDataURL("image/png");
  };

  const handleDownloadPng = async () => {
    const url = await exportBoardPng();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${boardTitle.trim().toLowerCase().replace(/\s+/g, "-") || "board"}-slide-${slideIdx + 1}.png`;
    a.click();
  };

  const handleSaveBoard = async () => {
    const url = await exportBoardPng();
    if (!url) return;
    onSaveSnapshot?.(`${boardTitle.trim() || "Class Board"} (Slide ${slideIdx + 1})`, url);
    setSaveNotice("Saved to Offline Library");
    setTimeout(() => setSaveNotice(null), 2500);
  };

  // Multi-page PDF or Image Import
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      setPdfLoading(true);
      try {
        // Load pdf.js dynamically from CDN so bundle size stays zero
        const pdfjsUrl = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs";
        const dynamicImport = new Function("u", "return import(u)") as (u: string) => Promise<unknown>;
        const pdfjs = (await dynamicImport(pdfjsUrl)) as {
          GlobalWorkerOptions: { workerSrc: string };
          getDocument: (opts: { data: ArrayBuffer }) => {
            promise: Promise<{
              numPages: number;
              getPage: (n: number) => Promise<{
                getViewport: (o: { scale: number }) => { width: number; height: number };
                render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => {
                  promise: Promise<void>;
                };
              }>;
            }>;
          };
        };
        pdfjs.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs";

        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: buf }).promise;
        const maxPages = Math.min(doc.numPages, 15);
        const importedSlides: SlideData[] = [];

        for (let p = 1; p <= maxPages; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 1.5 });
          const c = document.createElement("canvas");
          c.width = vp.width;
          c.height = vp.height;
          const cctx = c.getContext("2d");
          if (cctx) {
            await page.render({ canvasContext: cctx, viewport: vp }).promise;
            importedSlides.push({
              id: `pdf_${Date.now()}_${p}`,
              bgImageDataUrl: c.toDataURL("image/png"),
            });
          }
        }

        if (importedSlides.length > 0) {
          persistCurrentSlideInk(slideIdx);
          const startIdx = slidesRef.current.length;
          const next = [...slidesRef.current, ...importedSlides];
          setSlides(next);
          setSlideIdx(startIdx);
          setBoardTitle(file.name.replace(/\.pdf$/i, ""));
          setTimeout(() => loadSlideIntoCanvas(importedSlides[0]), 0);
          setSaveNotice(`Imported ${importedSlides.length} PDF pages as annotatable slides`);
          setTimeout(() => setSaveNotice(null), 3500);
        }
      } catch {
        setSaveNotice("Could not parse PDF in browser. Try importing a PNG/JPG diagram.");
        setTimeout(() => setSaveNotice(null), 3500);
      } finally {
        setPdfLoading(false);
      }
      return;
    }

    // Image -> Crop-to-Reuse modal
    setCropTitle(file.name.replace(/\.[^.]+$/, "") || "Cropped Diagram");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCropSrc(reader.result);
        setCropRect(null);
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!cropSrc || !cropCanvasRef.current) return;
    const canvas = cropCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      cropImgRef.current = img;
      const maxW = 760;
      const maxH = 440;
      const scale = Math.min(1, maxW / img.width, maxH / img.height);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = cropSrc;
  }, [cropSrc]);

  useEffect(() => {
    const canvas = cropCanvasRef.current;
    const img = cropImgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (cropRect && cropRect.w > 4 && cropRect.h > 4) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        img,
        (cropRect.x / canvas.width) * img.width,
        (cropRect.y / canvas.height) * img.height,
        (cropRect.w / canvas.width) * img.width,
        (cropRect.h / canvas.height) * img.height,
        cropRect.x,
        cropRect.y,
        cropRect.w,
        cropRect.h,
      );
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 2;
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
    }
  }, [cropRect]);

  const extractCroppedDataUrl = (): string | null => {
    const canvas = cropCanvasRef.current;
    const img = cropImgRef.current;
    if (!canvas || !img) return null;
    const rect =
      cropRect && cropRect.w > 8 && cropRect.h > 8
        ? cropRect
        : { x: 0, y: 0, w: canvas.width, h: canvas.height };
    const sx = (rect.x / canvas.width) * img.width;
    const sy = (rect.y / canvas.height) * img.height;
    const sw = (rect.w / canvas.width) * img.width;
    const sh = (rect.h / canvas.height) * img.height;
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sw));
    out.height = Math.max(1, Math.round(sh));
    const octx = out.getContext("2d");
    if (!octx) return null;
    octx.drawImage(img, sx, sy, sw, sh, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  };

  const placeCroppedOnBoard = () => {
    const dataUrl = extractCroppedDataUrl();
    const board = canvasRef.current;
    const bctx = board?.getContext("2d");
    if (!dataUrl || !board || !bctx) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, (board.width * 0.5) / img.width, (board.height * 0.6) / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      bctx.drawImage(img, (board.width - w) / 2, (board.height - h) / 2, w, h);
      pushHistory();
      setCropSrc(null);
    };
    img.src = dataUrl;
  };

  const saveCroppedToLibrary = () => {
    const dataUrl = extractCroppedDataUrl();
    if (!dataUrl) return;
    onSaveCroppedDiagram?.(cropTitle.trim() || "Cropped Diagram", dataUrl);
    setCropSrc(null);
    setSaveNotice("Diagram saved to Offline Library");
    setTimeout(() => setSaveNotice(null), 2500);
  };

  const bgStyle: React.CSSProperties =
    bg === "dark"
      ? { backgroundColor: "#0F172A" }
      : bg === "grid"
        ? {
            backgroundColor: "#FFFFFF",
            backgroundImage:
              "linear-gradient(to right, #F1F5F9 1px, transparent 1px), linear-gradient(to bottom, #F1F5F9 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }
        : bg === "ruled"
          ? {
              backgroundColor: "#FFFFFF",
              backgroundImage: "linear-gradient(to bottom, #DBEAFE 1px, transparent 1px)",
              backgroundSize: "100% 32px",
            }
          : { backgroundColor: "#FFFFFF" };

  const activeSlideBg = slides[slideIdx]?.bgImageDataUrl;

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-[#09090B] p-3"
          : "flex flex-col gap-3 rounded-2xl border border-[#E4E4E7] bg-white p-3.5 shadow-sm"
      }
    >
      {/* Compact Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={boardTitle}
            onChange={(e) => setBoardTitle(e.target.value)}
            aria-label="Board title"
            className="w-44 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 text-xs font-semibold text-[#18181B]"
          />

          {/* Multi-Slide / PDF Page Deck Controls */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 py-1">
            <button
              type="button"
              disabled={slideIdx === 0}
              onClick={() => switchSlide(slideIdx - 1)}
              className="rounded-lg p-1 text-[#52525B] hover:bg-white disabled:opacity-35"
              title="Previous slide"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-semibold text-[#18181B]">
              Slide {slideIdx + 1} / {slides.length}
            </span>
            <button
              type="button"
              disabled={slideIdx >= slides.length - 1}
              onClick={() => switchSlide(slideIdx + 1)}
              className="rounded-lg p-1 text-[#52525B] hover:bg-white disabled:opacity-35"
              title="Next slide"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={addSlide}
              className="ml-0.5 inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-[#18181B] shadow-2xs hover:bg-[#F4F4F5]"
              title="Add new slide"
            >
              <Plus className="h-3 w-3" />
              Slide
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            title="Undo"
            className="rounded-xl border border-[#E4E4E7] bg-white p-1.5 text-[#52525B] hover:bg-[#FAFAFA]"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            title="Redo"
            className="rounded-xl border border-[#E4E4E7] bg-white p-1.5 text-[#52525B] hover:bg-[#FAFAFA]"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={clearBoard}
            title="Clear slide ink"
            className="rounded-xl border border-[#E4E4E7] bg-white p-1.5 text-[#DC2626] hover:bg-[#FEF2F2]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#FAFAFA]">
            <FileUp className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>{pdfLoading ? "Loading PDF..." : "Import PDF / Image"}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => void handleFileUpload(e)}
            />
          </label>

          <button
            type="button"
            onClick={() => void handleSaveBoard()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27272A]"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>

          {onPublishSnapshot ? (
            <button
              type="button"
              onClick={() => {
                void exportBoardPng().then((url) => {
                  if (url) onPublishSnapshot(boardTitle.trim() || "Class Board Notes", url);
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Publish</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            title="Download PNG"
            className="rounded-xl border border-[#E4E4E7] bg-white p-1.5 text-[#18181B] hover:bg-[#FAFAFA]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen smart board"}
            className="rounded-xl border border-[#E4E4E7] bg-white p-1.5 text-[#18181B] hover:bg-[#FAFAFA]"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {saveNotice ? (
        <div className="rounded-xl bg-[#DCFCE7] px-3 py-1.5 text-xs font-medium text-[#166534]">
          {saveNotice}
        </div>
      ) : null}

      {/* Smart-Board Viewport + Floating Bottom Dock */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-[#E4E4E7] ${
          fullscreen ? "flex-1" : "aspect-[16/9]"
        }`}
        style={bgStyle}
      >
        {activeSlideBg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activeSlideBg}
            alt={`Slide ${slideIdx + 1}`}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
        ) : null}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative z-10 h-full w-full touch-none cursor-crosshair"
        />
        <canvas
          ref={laserCanvasRef}
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        />

        {/* Floating Glassmorphic Bottom Dock */}
        <div className="absolute bottom-3 left-1/2 z-30 flex max-w-[96%] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-black/10 bg-white/92 px-3 py-2 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-0.5 rounded-xl bg-[#F4F4F5] p-0.5">
            {(
              [
                { id: "pen", Icon: Pen, label: "Smooth Pen" },
                { id: "highlighter", Icon: Highlighter, label: "Highlighter" },
                { id: "laser", Icon: Pointer, label: "Laser Pointer" },
                { id: "line", Icon: Minus, label: "Line" },
                { id: "rect", Icon: Square, label: "Rectangle" },
                { id: "circle", Icon: Circle, label: "Circle" },
                { id: "arrow", Icon: ArrowUpRight, label: "Arrow" },
                { id: "text", Icon: Type, label: "Text" },
                { id: "eraser", Icon: Eraser, label: "Eraser" },
              ] as const
            ).map(({ id, Icon, label }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => setTool(id)}
                className={`rounded-lg p-1.5 transition ${
                  tool === id
                    ? id === "laser"
                      ? "bg-[#DC2626] text-white shadow-xs"
                      : "bg-[#18181B] text-white shadow-xs"
                    : "text-[#52525B] hover:bg-white hover:text-[#18181B]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-[#E4E4E7]" />

          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => {
                  setColor(c);
                  if (tool === "eraser" || tool === "laser") setTool("pen");
                }}
                className={`h-4 w-4 rounded-full border transition ${
                  color === c ? "scale-125 ring-2 ring-[#2563EB] ring-offset-1" : "border-[#D4D4D8]"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            <input
              type="range"
              min={1}
              max={12}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="ml-1 w-14 accent-[#18181B]"
              title={`Stroke ${strokeWidth}px`}
            />
          </div>

          <div className="h-5 w-px bg-[#E4E4E7]" />

          <div className="flex items-center rounded-xl bg-[#F4F4F5] p-0.5 text-[11px] font-medium">
            {(["blank", "grid", "ruled", "dark"] as BoardBg[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setBg(mode);
                  if (mode === "dark" && color === "#18181B") setColor("#FFFFFF");
                  if (mode !== "dark" && color === "#FFFFFF") setColor("#18181B");
                }}
                className={`rounded-lg px-2 py-1 capitalize ${
                  bg === mode ? "bg-white font-semibold text-[#18181B] shadow-2xs" : "text-[#71717A]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Crop-to-Reuse Modal */}
      {cropSrc ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crop className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-sm font-bold text-[#18181B]">
                  Crop Textbook Diagram &amp; Reuse
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="rounded-lg p-1 text-[#71717A] hover:bg-[#F4F4F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#71717A]">
              Drag across the image to select the exact diagram or formula you want to reuse.
            </p>
            <div className="mb-3 flex justify-center overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-2">
              <canvas
                ref={cropCanvasRef}
                className="max-h-[440px] cursor-crosshair"
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left;
                  const y = e.clientY - rect.top;
                  cropDraggingRef.current = { startX: x, startY: y };
                  setCropRect({ x, y, w: 0, h: 0 });
                }}
                onPointerMove={(e) => {
                  if (!cropDraggingRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                  const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
                  const { startX, startY } = cropDraggingRef.current;
                  setCropRect({
                    x: Math.min(startX, curX),
                    y: Math.min(startY, curY),
                    w: Math.abs(curX - startX),
                    h: Math.abs(curY - startY),
                  });
                }}
                onPointerUp={() => {
                  cropDraggingRef.current = null;
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={cropTitle}
                onChange={(e) => setCropTitle(e.target.value)}
                placeholder="Diagram label"
                className="w-60 rounded-lg border border-[#E4E4E7] px-3 py-1.5 text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={saveCroppedToLibrary}
                  className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#FAFAFA]"
                >
                  Save to Offline Library
                </button>
                {onPublishCroppedDiagram ? (
                  <button
                    type="button"
                    onClick={() => {
                      const dataUrl = extractCroppedDataUrl();
                      if (!dataUrl) return;
                      onPublishCroppedDiagram(cropTitle.trim() || "Cropped Diagram", dataUrl);
                      setCropSrc(null);
                    }}
                    className="rounded-lg border border-[#2563EB] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                  >
                    Publish to Topic
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={placeCroppedOnBoard}
                  className="rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  Place on Whiteboard
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
