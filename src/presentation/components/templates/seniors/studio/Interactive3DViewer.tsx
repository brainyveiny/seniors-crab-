"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Box,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export type Model3DPresetId =
  | "water"
  | "methane"
  | "dna"
  | "cell"
  | "solar"
  | "geometry";

type Vec3 = { x: number; y: number; z: number };
type Node3D = {
  pos: Vec3;
  r: number;
  color: string;
  label?: string;
  detail?: string;
};
type Edge3D = { a: number; b: number; color?: string; width?: number };

export const MODEL_3D_PRESETS: {
  id: Model3DPresetId;
  title: string;
  subject: string;
  summary: string;
}[] = [
  {
    id: "water",
    title: "Water Molecule (H₂O)",
    subject: "Chemistry",
    summary: "Bent geometry with 104.5° H-O-H bond angle and polar covalent bonds.",
  },
  {
    id: "methane",
    title: "Methane (CH₄) Tetrahedral",
    subject: "Chemistry",
    summary: "Sp³ hybridized carbon at center with 109.5° tetrahedral bond angles.",
  },
  {
    id: "dna",
    title: "DNA Double Helix",
    subject: "Biology",
    summary: "Antiparallel sugar-phosphate backbones joined by complementary base pairs.",
  },
  {
    id: "cell",
    title: "Plant Cell Organelles",
    subject: "Biology",
    summary: "3D spatial arrangement of Nucleus, Vacuole, Chloroplasts & Mitochondria.",
  },
  {
    id: "solar",
    title: "Solar System Orbits",
    subject: "Physics",
    summary: "Heliocentric orbital planes showing inner rocky planets and outer giants.",
  },
  {
    id: "geometry",
    title: "Cube & Inscribed Pyramid",
    subject: "Mathematics",
    summary: "3D solid geometry showing vertices, faces, and apex-to-base projection.",
  },
];

function buildPresetScene(id: Model3DPresetId): { nodes: Node3D[]; edges: Edge3D[] } {
  if (id === "water") {
    const angle = (104.5 * Math.PI) / 180;
    const d = 105;
    return {
      nodes: [
        {
          pos: { x: 0, y: -15, z: 0 },
          r: 28,
          color: "#EF4444",
          label: "Oxygen (O)",
          detail: "Atomic number 8 · Strongly electronegative, pulls shared electrons closer (δ⁻).",
        },
        {
          pos: { x: -Math.sin(angle / 2) * d, y: -15 + Math.cos(angle / 2) * d, z: 0 },
          r: 17,
          color: "#E2E8F0",
          label: "Hydrogen (H₁)",
          detail: "Shares 1 electron via polar covalent bond with Oxygen (δ⁺).",
        },
        {
          pos: { x: Math.sin(angle / 2) * d, y: -15 + Math.cos(angle / 2) * d, z: 0 },
          r: 17,
          color: "#E2E8F0",
          label: "Hydrogen (H₂)",
          detail: "104.5° H-O-H bond angle due to 2 lone pairs on Oxygen.",
        },
      ],
      edges: [
        { a: 0, b: 1, color: "#94A3B8", width: 5 },
        { a: 0, b: 2, color: "#94A3B8", width: 5 },
      ],
    };
  }

  if (id === "methane") {
    const s = 95;
    return {
      nodes: [
        {
          pos: { x: 0, y: 0, z: 0 },
          r: 26,
          color: "#334155",
          label: "Carbon (C)",
          detail: "Sp³ hybridized central atom forming 4 equal sigma (σ) covalent bonds.",
        },
        {
          pos: { x: s, y: s, z: s },
          r: 16,
          color: "#E2E8F0",
          label: "H₁",
          detail: "109.5° tetrahedral angle from all other C–H bonds.",
        },
        { pos: { x: -s, y: -s, z: s }, r: 16, color: "#E2E8F0", label: "H₂" },
        { pos: { x: -s, y: s, z: -s }, r: 16, color: "#E2E8F0", label: "H₃" },
        { pos: { x: s, y: -s, z: -s }, r: 16, color: "#E2E8F0", label: "H₄" },
      ],
      edges: [
        { a: 0, b: 1, color: "#94A3B8", width: 4 },
        { a: 0, b: 2, color: "#94A3B8", width: 4 },
        { a: 0, b: 3, color: "#94A3B8", width: 4 },
        { a: 0, b: 4, color: "#94A3B8", width: 4 },
      ],
    };
  }

  if (id === "dna") {
    const nodes: Node3D[] = [];
    const edges: Edge3D[] = [];
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const y = (i - steps / 2) * 22;
      const theta = i * 0.55;
      const r = 68;
      const idxA = nodes.length;
      nodes.push({
        pos: { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r },
        r: 9,
        color: "#3B82F6",
        label: i === 2 ? "Sugar-Phosphate Strand A" : undefined,
        detail: i === 2 ? "5' → 3' antiparallel deoxyribose-phosphate backbone." : undefined,
      });
      const idxB = nodes.length;
      nodes.push({
        pos: { x: Math.cos(theta + Math.PI) * r, y, z: Math.sin(theta + Math.PI) * r },
        r: 9,
        color: "#8B5CF6",
        label: i === 2 ? "Sugar-Phosphate Strand B" : undefined,
        detail: i === 2 ? "Complementary 3' → 5' backbone joined by hydrogen bonds." : undefined,
      });
      edges.push({ a: idxA, b: idxB, color: i % 2 === 0 ? "#10B981" : "#F59E0B", width: 3 });
      if (i > 0) {
        edges.push({ a: idxA - 2, b: idxA, color: "#60A5FA", width: 2.5 });
        edges.push({ a: idxB - 2, b: idxB, color: "#A78BFA", width: 2.5 });
      }
    }
    return { nodes, edges };
  }

  if (id === "cell") {
    return {
      nodes: [
        {
          pos: { x: 0, y: 0, z: 0 },
          r: 30,
          color: "#7C3AED",
          label: "Nucleus",
          detail: "Control center containing DNA and coordinating cell growth & division.",
        },
        {
          pos: { x: -55, y: 20, z: 30 },
          r: 34,
          color: "#38BDF8",
          label: "Central Vacuole",
          detail: "Maintains turgor pressure and stores water, salts, and nutrients.",
        },
        {
          pos: { x: 65, y: -35, z: 40 },
          r: 16,
          color: "#16A34A",
          label: "Chloroplast",
          detail: "Contains chlorophyll; converts sunlight into glucose via photosynthesis.",
        },
        { pos: { x: -60, y: -55, z: -30 }, r: 16, color: "#16A34A", label: "Chloroplast" },
        {
          pos: { x: 55, y: 50, z: -40 },
          r: 15,
          color: "#F97316",
          label: "Mitochondria",
          detail: "Generates ATP energy through aerobic cellular respiration.",
        },
        { pos: { x: -110, y: -85, z: -70 }, r: 5, color: "#15803D" },
        { pos: { x: 110, y: -85, z: -70 }, r: 5, color: "#15803D" },
        { pos: { x: 110, y: 85, z: -70 }, r: 5, color: "#15803D" },
        { pos: { x: -110, y: 85, z: -70 }, r: 5, color: "#15803D" },
        { pos: { x: -110, y: -85, z: 70 }, r: 5, color: "#15803D" },
        { pos: { x: 110, y: -85, z: 70 }, r: 5, color: "#15803D" },
        { pos: { x: 110, y: 85, z: 70 }, r: 5, color: "#15803D" },
        {
          pos: { x: -110, y: 85, z: 70 },
          r: 5,
          color: "#15803D",
          label: "Cellulose Cell Wall",
          detail: "Rigid outer layer providing structural support and protection.",
        },
      ],
      edges: [
        { a: 5, b: 6, color: "#22C55E", width: 2 },
        { a: 6, b: 7, color: "#22C55E", width: 2 },
        { a: 7, b: 8, color: "#22C55E", width: 2 },
        { a: 8, b: 5, color: "#22C55E", width: 2 },
        { a: 9, b: 10, color: "#22C55E", width: 2 },
        { a: 10, b: 11, color: "#22C55E", width: 2 },
        { a: 11, b: 12, color: "#22C55E", width: 2 },
        { a: 12, b: 9, color: "#22C55E", width: 2 },
        { a: 5, b: 9, color: "#22C55E", width: 2 },
        { a: 6, b: 10, color: "#22C55E", width: 2 },
        { a: 7, b: 11, color: "#22C55E", width: 2 },
        { a: 8, b: 12, color: "#22C55E", width: 2 },
      ],
    };
  }

  if (id === "solar") {
    return {
      nodes: [
        {
          pos: { x: 0, y: 0, z: 0 },
          r: 28,
          color: "#F59E0B",
          label: "Sun",
          detail: "G-type main-sequence star holding 99.86% of the Solar System's mass.",
        },
        { pos: { x: 52, y: 0, z: 12 }, r: 7, color: "#94A3B8", label: "Mercury" },
        { pos: { x: -75, y: 5, z: 45 }, r: 10, color: "#FDBA74", label: "Venus" },
        {
          pos: { x: 100, y: -5, z: -55 },
          r: 11,
          color: "#3B82F6",
          label: "Earth",
          detail: "1 AU from the Sun · 365.25-day orbital period.",
        },
        { pos: { x: -128, y: 8, z: -72 }, r: 9, color: "#EF4444", label: "Mars" },
        { pos: { x: 150, y: -8, z: 90 }, r: 19, color: "#D97706", label: "Jupiter" },
      ],
      edges: [
        { a: 0, b: 1, color: "#334155", width: 1 },
        { a: 0, b: 2, color: "#334155", width: 1 },
        { a: 0, b: 3, color: "#334155", width: 1 },
        { a: 0, b: 4, color: "#334155", width: 1 },
        { a: 0, b: 5, color: "#334155", width: 1 },
      ],
    };
  }

  const s = 85;
  return {
    nodes: [
      { pos: { x: -s, y: s, z: -s }, r: 7, color: "#2563EB", label: "A" },
      { pos: { x: s, y: s, z: -s }, r: 7, color: "#2563EB", label: "B" },
      { pos: { x: s, y: s, z: s }, r: 7, color: "#2563EB", label: "C" },
      { pos: { x: -s, y: s, z: s }, r: 7, color: "#2563EB", label: "D" },
      { pos: { x: -s, y: -s, z: -s }, r: 6, color: "#94A3B8" },
      { pos: { x: s, y: -s, z: -s }, r: 6, color: "#94A3B8" },
      { pos: { x: s, y: -s, z: s }, r: 6, color: "#94A3B8" },
      { pos: { x: -s, y: -s, z: s }, r: 6, color: "#94A3B8" },
      {
        pos: { x: 0, y: -s, z: 0 },
        r: 10,
        color: "#EF4444",
        label: "Apex",
        detail: "Pyramid volume = 1/3 × Base Area × Height (1/3 of the enclosing cube).",
      },
    ],
    edges: [
      { a: 0, b: 1, color: "#64748B", width: 2 },
      { a: 1, b: 2, color: "#64748B", width: 2 },
      { a: 2, b: 3, color: "#64748B", width: 2 },
      { a: 3, b: 0, color: "#64748B", width: 2 },
      { a: 4, b: 5, color: "#475569", width: 1.5 },
      { a: 5, b: 6, color: "#475569", width: 1.5 },
      { a: 6, b: 7, color: "#475569", width: 1.5 },
      { a: 7, b: 4, color: "#475569", width: 1.5 },
      { a: 0, b: 4, color: "#475569", width: 1.5 },
      { a: 1, b: 5, color: "#475569", width: 1.5 },
      { a: 2, b: 6, color: "#475569", width: 1.5 },
      { a: 3, b: 7, color: "#475569", width: 1.5 },
      { a: 8, b: 0, color: "#EF4444", width: 2.5 },
      { a: 8, b: 1, color: "#EF4444", width: 2.5 },
      { a: 8, b: 2, color: "#EF4444", width: 2.5 },
      { a: 8, b: 3, color: "#EF4444", width: 2.5 },
    ],
  };
}

export function Interactive3DViewer({
  initialPreset = "water",
  onSaveModel,
  onPublishModel,
}: {
  initialPreset?: Model3DPresetId;
  onSaveModel?: (title: string, presetId: Model3DPresetId, subject: string) => void;
  onPublishModel?: (title: string, presetId: Model3DPresetId, subject: string) => void;
}) {
  const [presetId, setPresetId] = useState<Model3DPresetId>(initialPreset);
  const [autoSpin, setAutoSpin] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<{ label: string; detail: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ rx: 0.35, ry: 0.45 });
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const hitNodesRef = useRef<{ sx: number; sy: number; r: number; label?: string; detail?: string }[]>([]);

  const activePreset = MODEL_3D_PRESETS.find((p) => p.id === presetId) ?? MODEL_3D_PRESETS[0];

  useEffect(() => {
    setSelectedNode(null);
  }, [presetId]);

  useEffect(() => {
    let raf = 0;
    const scene = buildPresetScene(presetId);

    const render = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        if (autoSpin && !dragRef.current) {
          rotRef.current.ry += 0.007;
        }
        const { rx, ry } = rotRef.current;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Deep studio radial background
        const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.65);
        grad.addColorStop(0, "#1E293B");
        grad.addColorStop(1, "#090D16");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Subtle studio grid horizon
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
        ctx.lineWidth = 1;
        for (let gx = 0; gx < w; gx += 48) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        for (let gy = 0; gy < h; gy += 48) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
        ctx.restore();

        const cosX = Math.cos(rx);
        const sinX = Math.sin(rx);
        const cosY = Math.cos(ry);
        const sinY = Math.sin(ry);
        const fov = 440 * zoom;

        const projected = scene.nodes.map((node, index) => {
          const x1 = node.pos.x * cosY - node.pos.z * sinY;
          const z1 = node.pos.x * sinY + node.pos.z * cosY;
          const y2 = node.pos.y * cosX - z1 * sinX;
          const z2 = node.pos.y * sinX + z1 * cosX;
          const scale = fov / (fov + z2 + 230);
          return {
            index,
            node,
            sx: w / 2 + x1 * scale,
            sy: h / 2 + y2 * scale,
            z: z2,
            scale,
          };
        });

        for (const edge of scene.edges) {
          const pa = projected[edge.a];
          const pb = projected[edge.b];
          if (!pa || !pb) continue;
          ctx.beginPath();
          ctx.strokeStyle = edge.color ?? "#64748B";
          ctx.lineWidth = (edge.width ?? 2) * ((pa.scale + pb.scale) / 2);
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
        }

        const sorted = [...projected].sort((a, b) => b.z - a.z);
        hitNodesRef.current = [];
        for (const p of sorted) {
          const rad = Math.max(2, p.node.r * p.scale);
          hitNodesRef.current.push({
            sx: p.sx,
            sy: p.sy,
            r: Math.max(14, rad),
            label: p.node.label,
            detail: p.node.detail,
          });

          ctx.save();
          ctx.shadowColor = p.node.color;
          ctx.shadowBlur = rad > 10 ? 14 : 4;
          const sphereGrad = ctx.createRadialGradient(
            p.sx - rad * 0.32,
            p.sy - rad * 0.32,
            rad * 0.08,
            p.sx,
            p.sy,
            rad,
          );
          sphereGrad.addColorStop(0, "#FFFFFF");
          sphereGrad.addColorStop(0.28, p.node.color);
          sphereGrad.addColorStop(1, "#090D16");

          ctx.beginPath();
          ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
          ctx.fillStyle = sphereGrad;
          ctx.fill();
          ctx.restore();

          if (showLabels && p.node.label) {
            ctx.font = "600 12px system-ui, sans-serif";
            ctx.fillStyle = "#F8FAFC";
            ctx.fillText(p.node.label, p.sx + rad + 7, p.sy + 4);
          }
        }
      }
      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [presetId, autoSpin, showLabels, zoom]);

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const hits = [...hitNodesRef.current].reverse();
    const hit = hits.find(
      (n) => n.label && Math.hypot(cx - n.sx, cy - n.sy) <= n.r + 6,
    );
    if (hit?.label) {
      setSelectedNode({
        label: hit.label,
        detail: hit.detail || `${activePreset.subject} structure component.`,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Apple-style horizontal model switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {MODEL_3D_PRESETS.map((p) => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPresetId(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-[#1D1D1F] text-white shadow-xs"
                  : "bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED] hover:text-[#1D1D1F]"
              }`}
            >
              {p.title}
            </button>
          );
        })}
      </div>

      {notice ? (
        <div className="rounded-xl bg-[#ECFDF5] px-3.5 py-2 text-xs font-medium text-[#166534]">
          {notice}
        </div>
      ) : null}

      {/* Dark Apple Pro-App Stage */}
      <div className="relative overflow-hidden rounded-[24px] bg-[#09090B] ring-1 ring-black/10 shadow-lg">
        {/* Top floating frosted toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.04] px-4 py-3 backdrop-blur-md">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {activePreset.subject}
            </p>
            <h3 className="truncate text-sm font-semibold tracking-tight text-white">
              {activePreset.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/20"
            >
              {autoSpin ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {autoSpin ? "Pause" : "Spin"}
            </button>
            <button
              type="button"
              onClick={() => setShowLabels((l) => !l)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/20"
            >
              {showLabels ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              Labels
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              title="Zoom in"
              className="rounded-full bg-white/10 p-1.5 text-white backdrop-blur-md transition hover:bg-white/20"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              title="Zoom out"
              className="rounded-full bg-white/10 p-1.5 text-white backdrop-blur-md transition hover:bg-white/20"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                rotRef.current = { rx: 0.35, ry: 0.45 };
                setZoom(1);
              }}
              title="Reset view"
              className="rounded-full bg-white/10 p-1.5 text-white backdrop-blur-md transition hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            {onSaveModel ? (
              <button
                type="button"
                onClick={() => {
                  onSaveModel(activePreset.title, activePreset.id, activePreset.subject);
                  setNotice("Saved to Library");
                  setTimeout(() => setNotice(null), 2500);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-zinc-200"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Save
              </button>
            ) : null}
            {onPublishModel ? (
              <button
                type="button"
                onClick={() => onPublishModel(activePreset.title, activePreset.id, activePreset.subject)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0077ED]"
              >
                <Send className="h-3.5 w-3.5" />
                Publish
              </button>
            ) : null}
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={960}
          height={460}
          className="h-[400px] w-full touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = { x: e.clientX, y: e.clientY, moved: false };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true;
            dragRef.current.x = e.clientX;
            dragRef.current.y = e.clientY;
            rotRef.current.ry += dx * 0.01;
            rotRef.current.rx += dy * 0.01;
          }}
          onPointerUp={(e) => {
            const wasClick = dragRef.current && !dragRef.current.moved;
            dragRef.current = null;
            if (wasClick) handleCanvasClick(e);
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
        />

        {/* Bottom inspector bar */}
        {selectedNode ? (
          <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs text-zinc-200 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-white">{selectedNode.label}:</strong> {selectedNode.detail}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="text-[11px] font-semibold text-zinc-400 hover:text-white"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs text-zinc-400 backdrop-blur-md">
            <span>{activePreset.summary}</span>
            <span className="hidden shrink-0 text-[11px] text-zinc-500 sm:inline">
              Drag to orbit · Click a label to inspect
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
