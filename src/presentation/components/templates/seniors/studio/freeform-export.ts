import { formatTimestamp, type FreeformBoardState, type FreeformItem } from "./freeform-types";

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function strokePath(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i].x + pts[i + 1].x) / 2).toFixed(1);
    const my = ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
}

function stickyFill(tone?: string) {
  if (tone === "blue") return "#D8ECFF";
  if (tone === "mint") return "#D7F5E3";
  if (tone === "pink") return "#FCE2E8";
  return "#FFF4B8";
}

export function exportBoardToPdf({
  board,
  includeDotGrid,
  bounds,
}: {
  board: FreeformBoardState;
  includeDotGrid: boolean;
  bounds?: { minX: number; minY: number; width: number; height: number };
}) {
  const items = board.items;
  const minX =
    bounds?.minX ??
    Math.min(0, ...items.map((i) => i.x - 24));
  const minY =
    bounds?.minY ??
    Math.min(0, ...items.map((i) => i.y - 24));
  const maxX =
    bounds !== undefined
      ? bounds.minX + bounds.width
      : Math.max(960, ...items.map((i) => i.x + i.w + 32));
  const maxY =
    bounds !== undefined
      ? bounds.minY + bounds.height
      : Math.max(640, ...items.map((i) => i.y + i.h + 32));

  const w = Math.max(400, maxX - minX);
  const h = Math.max(300, maxY - minY);
  const byId = new Map<string, FreeformItem>(items.map((i) => [i.id, i]));

  const connectorsSvg = board.connectors
    .map((c) => {
      const a = byId.get(c.fromId);
      const b = byId.get(c.toId);
      if (!a || !b) return "";
      const x1 = a.x + a.w / 2 - minX;
      const y1 = a.y + a.h / 2 - minY;
      const x2 = b.x + b.w / 2 - minX;
      const y2 = b.y + b.h / 2 - minY;
      return `<path d="M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}" fill="none" stroke="${esc(c.color ?? "#0071E3")}" stroke-width="2" marker-end="url(#arrow)" />`;
    })
    .join("");

  const strokesSvg = board.strokes
    .map((s) => {
      const shifted = s.points.map((p) => ({ x: p.x - minX, y: p.y - minY }));
      return `<path d="${strokePath(shifted)}" fill="none" stroke="${esc(s.color)}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${s.tool === "highlighter" ? 0.35 : 0.95}" />`;
    })
    .join("");

  const itemsHtml = items
    .map((it) => {
      const left = it.x - minX;
      const top = it.y - minY;
      const base = `position:absolute;left:${left}px;top:${top}px;width:${it.w}px;height:${it.h}px;box-sizing:border-box;`;
      if (it.kind === "recording") {
        return `<div style="${base}border-radius:16px;background:#111;color:#fff;padding:12px;font-size:12px;">Classroom recording (play in Studio)</div>`;
      }
      if (it.kind === "youtube") {
        const thumb = `https://i.ytimg.com/vi/${esc(it.videoId ?? "")}/hqdefault.jpg`;
        return `<div style="${base}border-radius:16px;overflow:hidden;border:1px solid rgba(0,0,0,0.1);background:#111;color:#fff;display:flex;flex-direction:column;justify-content:flex-end;">
          <img src="${thumb}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.8;" />
          <div style="position:relative;padding:8px 12px;background:rgba(0,0,0,0.65);font-size:11px;font-weight:600;">▶ YouTube Video (${esc(it.videoId ?? "")})</div>
        </div>`;
      }
      if (it.kind === "image") {
        return `<img src="${esc(it.src ?? "")}" style="${base}border-radius:16px;object-fit:contain;background:#fff;border:1px solid rgba(0,0,0,0.08);" />`;
      }
      if (it.kind === "sticky") {
        const badge =
          typeof it.timestampSec === "number"
            ? `<div style="margin-bottom:6px;display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.8);color:#0071E3;font-size:11px;font-weight:600;">▶ ${formatTimestamp(it.timestampSec)}</div>`
            : "";
        return `<div style="${base}border-radius:16px;padding:14px;background:${stickyFill(it.tone)};border:1px solid rgba(0,0,0,0.06);font-size:13px;line-height:1.45;color:#1D1D1F;">${badge}<div>${esc(it.text ?? "")}</div></div>`;
      }
      if (it.kind === "node") {
        return `<div style="${base}border-radius:16px;padding:10px 14px;background:${stickyFill(it.tone ?? "blue")};border:1px solid rgba(0,0,0,0.08);display:flex;flex-direction:column;justify-content:center;">
          <div style="font-size:13px;font-weight:600;color:#1D1D1F;">${esc(it.text ?? "")}</div>
          ${it.subtitle ? `<div style="font-size:11px;color:#6E6E73;">${esc(it.subtitle)}</div>` : ""}
        </div>`;
      }
      if (it.kind === "text") {
        return `<div style="${base}padding:6px;font-size:14px;color:#1D1D1F;">${esc(it.text ?? "")}</div>`;
      }
      if (it.kind === "stamp") {
        const ok = it.stampKind === "correct";
        return `<div style="${base}border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;border:1px solid ${ok ? "#34C759" : "#FF3B30"};color:${ok ? "#15803D" : "#FF3B30"};background:${ok ? "#ECFDF5" : "#FEF2F2"};">${ok ? "✓ Correct" : "✗ Needs Revision"}</div>`;
      }
      return "";
    })
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(board.title)}</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif; background: #FBFBFD; color: #1D1D1F; }
    .hdr { display:flex; justify-content:space-between; align-items:center; padding:8px 4px 12px; font-size:14px; font-weight:600; }
    .board { position:relative; width:${w}px; height:${h}px; border-radius:16px; overflow:hidden; background:#FBFBFD; ${
      includeDotGrid ? "background-image:radial-gradient(#D1D1D6 1.2px, transparent 1.2px);background-size:24px 24px;" : ""
    } }
  </style>
</head>
<body>
  <div class="hdr"><span>${esc(board.title)}</span><span style="font-size:11px;color:#6E6E73;">Seniors Studio Export</span></div>
  <div class="board">
    <svg width="${w}" height="${h}" style="position:absolute;inset:0;pointer-events:none;">
      <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#0071E3"/></marker></defs>
      ${connectorsSvg}
      ${strokesSvg}
    </svg>
    ${itemsHtml}
  </div>
  <script>window.onload = () => { setTimeout(() => { window.print(); }, 250); };</script>
</body>
</html>`;

  const win = window.open("", "_blank", "noopener,noreferrer");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
