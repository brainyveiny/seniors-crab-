export type WorkflowMode = "teacher" | "student" | "review";

export type BoardLayer = "teacher" | "student" | "feedback";

export type FreeformTool =
  | "select"
  | "pen"
  | "highlighter"
  | "eraser"
  | "lasso"
  | "stamp";

export type ShapeKind = "rect" | "circle" | "arrow";
export type StampKind = "correct" | "revision";
export type StickyTone = "yellow" | "blue" | "mint" | "pink";

export interface FreeformPoint {
  x: number;
  y: number;
}

export interface FreeformStroke {
  id: string;
  layer: BoardLayer;
  tool: "pen" | "highlighter";
  color: string;
  width: number;
  points: FreeformPoint[];
}

export interface FreeformConnector {
  id: string;
  layer: BoardLayer;
  fromId: string;
  toId: string;
  color?: string;
}

export interface FreeformScene {
  id: string;
  title: string;
  panX: number;
  panY: number;
  zoom: number;
}

export interface FreeformItem {
  id: string;
  layer: BoardLayer;
  kind: "image" | "youtube" | "recording" | "sticky" | "text" | "node" | "shape" | "stamp";
  x: number;
  y: number;
  w: number;
  h: number;
  locked?: boolean;
  /** image */
  src?: string;
  /** Direct classroom recording, validated at render. */
  recordingUrl?: string;
  /** youtube */
  videoId?: string;
  /** sticky / text / node */
  text?: string;
  subtitle?: string;
  tone?: StickyTone;
  timestampSec?: number;
  videoItemId?: string;
  /** shape */
  shapeKind?: ShapeKind;
  color?: string;
  /** stamp */
  stampKind?: StampKind;
}

export interface FreeformBoardState {
  title: string;
  strokes: FreeformStroke[];
  items: FreeformItem[];
  connectors: FreeformConnector[];
  scenes: FreeformScene[];
  sharedWithClass: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export const PEN_COLORS = [
  { label: "Black", value: "#1D1D1F" },
  { label: "Blue", value: "#0071E3" },
  { label: "Red", value: "#FF3B30" },
  { label: "Green", value: "#34C759" },
  { label: "Yellow", value: "#FFCC00" },
] as const;

export const STROKE_WIDTHS = [2.5, 4.5, 8] as const;

export const STICKY_BG: Record<StickyTone, string> = {
  yellow: "bg-[#FFF4B8]",
  blue: "bg-[#D8ECFF]",
  mint: "bg-[#D7F5E3]",
  pink: "bg-[#FCE2E8]",
};

export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const INITIAL_FREEFORM_BOARD: FreeformBoardState = {
  title: "Bioenergetics · Light Reactions",
  strokes: [],
  sharedWithClass: true,
  submittedAt: null,
  reviewedAt: null,
  scenes: [
    { id: "scene-1", title: "Scene 1: Light Reactions Diagram", panX: 0, panY: 0, zoom: 1 },
    { id: "scene-2", title: "Scene 2: Video & Notes", panX: -320, panY: -20, zoom: 1 },
  ],
  connectors: [
    { id: "conn-1", layer: "teacher", fromId: "node-h2o", toId: "node-ps2", color: "#0071E3" },
    { id: "conn-2", layer: "teacher", fromId: "node-ps2", toId: "node-atp", color: "#34C759" },
  ],
  items: [
    {
      id: "node-h2o",
      layer: "teacher",
      kind: "node",
      x: 56,
      y: 120,
      w: 156,
      h: 72,
      locked: false,
      tone: "blue",
      text: "H₂O + Light",
      subtitle: "Photolysis",
    },
    {
      id: "node-ps2",
      layer: "teacher",
      kind: "node",
      x: 268,
      y: 120,
      w: 164,
      h: 72,
      locked: false,
      tone: "mint",
      text: "Photosystem II",
      subtitle: "e⁻ Excitation",
    },
    {
      id: "node-atp",
      layer: "teacher",
      kind: "node",
      x: 162,
      y: 256,
      w: 168,
      h: 72,
      locked: false,
      tone: "yellow",
      text: "ATP Synthase",
      subtitle: "ATP + NADPH",
    },
    {
      id: "item-sticky-1",
      layer: "teacher",
      kind: "sticky",
      x: 56,
      y: 376,
      w: 224,
      h: 184,
      locked: false,
      tone: "yellow",
      timestampSec: 9,
      videoItemId: "item-yt-1",
      text: "Watch how H₂O splitting feeds electrons into Photosystem II. Paste diagrams with Ctrl+V.",
    },
    {
      id: "item-yt-1",
      layer: "teacher",
      kind: "youtube",
      x: 492,
      y: 120,
      w: 380,
      h: 224,
      locked: false,
      videoId: "sQK3Yr4Sc_k",
    },
  ],
};

export function parseYouTubeId(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s.startsWith("http") ? s : `https://${s}`);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && id.length >= 11 ? id.slice(0, 11) : null;
    }
    const v = u.searchParams.get("v");
    if (v && v.length >= 11) return v.slice(0, 11);
    const parts = u.pathname.split("/").filter(Boolean);
    const idx = parts.findIndex((p) => p === "embed" || p === "shorts");
    if (idx >= 0 && parts[idx + 1]) return parts[idx + 1].slice(0, 11);
  } catch {
    return null;
  }
  return null;
}
