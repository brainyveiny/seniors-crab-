#!/usr/bin/env node
/**
 * Generates src/app/seniors-portal-dark.css: precise dark-mode remaps for every
 * hard-coded Tailwind colour utility used in the source (bg-white, bg-[#F8F8F6],
 * text-[#111827], border-[#E5E5E5], bg-red-50, ...).
 *
 * Rules only apply under `.seniors-portal.seniors-dark` and the body-mounted
 * `.seniors-theme-layer.seniors-dark` layers, so light mode is untouched.
 * Selectors use `[class~="token"]` (exact class token), so a `hover:bg-x` token never
 * paints the resting state and responsive/hover variants map to the right pseudo-class.
 *
 * Re-run after adding new hard-coded colours:  node scripts/generate-seniors-dark-css.mjs
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import colors from "tailwindcss/colors";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = join(ROOT, "src/app/[tenant]/(seniors)/seniors-portal-dark.css");
const SKIP_DIRS = new Set(["node_modules", ".next", "generated"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

const NAMED =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const TOKEN = new RegExp(
  String.raw`(?<![\w\-\[])((?:[a-z\-]+:)*)(bg|text|border|border-[trblxy]|divide|ring|outline|from|via|to|fill|stroke)-(\[#[0-9A-Fa-f]{3,8}\]|white|black|(?:${NAMED})-\d{2,3})(\/\d{1,3})?(?![\w\-\]\/])`,
  "g",
);

// ---------- colour maths ----------
function oklchToHex(str) {
  const m = /oklch\(([\d.]+)%\s+([\d.]+|none)\s+([\d.]+|none)/.exec(str);
  if (!m) return null;
  const L = +m[1] / 100;
  const C = m[2] === "none" ? 0 : +m[2];
  const H = ((m[3] === "none" ? 0 : +m[3]) * Math.PI) / 180;
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  const srgb = lin.map((v) => {
    const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, c)) * 255);
  });
  return "#" + srgb.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function hexOf(colorPart) {
  if (colorPart === "white") return "#ffffff";
  if (colorPart === "black") return "#000000";
  if (colorPart.startsWith("[#")) {
    let h = colorPart.slice(2, -1);
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return "#" + h.slice(0, 6).toLowerCase();
  }
  const [name, shade] = colorPart.split(/-(?=\d)/);
  const v = colors[name]?.[shade];
  return v ? (v.startsWith("#") ? v : oklchToHex(v)) : null;
}

function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function hsl(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}
const tint = (h, alpha) => {
  const [r, g, b] = rgb(hslToHex(h, 0.75, 0.55));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

// ---------- mapping ----------
/** @returns {Record<string,string>|null} CSS declarations for the dark theme */
function mapToken(kind, hex, alpha) {
  const [h, s, l] = hsl(hex);
  const [cr, cg, cb] = rgb(hex);
  const chroma = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);
  // Slate/zinc greys have high HSL saturation at high lightness but read as neutral.
  // Slate greys (#F8FAFC, #E2E8F0, #111827, #0F172A) read as neutral; soft tints such as
  // #FEF2F2 / #F0FDF4 / #DBEAFE keep a (dark) tint.
  const slateish = h >= 195 && h <= 235 && chroma <= 30;
  const neutral = chroma <= 8 || slateish;
  const a = alpha == null ? 1 : alpha;

  if (kind === "bg" || kind === "from" || kind === "via" || kind === "to") {
    const prop =
      kind === "bg"
        ? "background-color"
        : kind === "from"
          ? "--tw-gradient-from"
          : kind === "via"
            ? "--tw-gradient-via"
            : "--tw-gradient-to";
    const extra = kind === "from" || kind === "to" || kind === "via";
    let val = null;
    if (l >= 0.86) {
      // Light surfaces and light tints.
      if (neutral) {
        val = l >= 0.995 ? "var(--sp-surface)" : l >= 0.965 ? "var(--sp-surface-2)" : l >= 0.93 ? "var(--sp-surface-3)" : "var(--sp-surface-4)";
        if (a < 1) val = a <= 0.3 ? null : `color-mix(in srgb, ${val} ${Math.round(a * 100)}%, transparent)`;
      } else {
        val = tint(h, +(0.16 * Math.max(a, 0.6)).toFixed(3));
      }
    } else if (l >= 0.8 && !neutral) {
      val = tint(h, 0.28); // mid pastel (e.g. #BFDBFE)
    } else if (l >= 0.75 && neutral) {
      val = a < 1 ? null : "var(--sp-surface-4)"; // light greys like #D1D5DB / #CBD5E1
    } else if (l < 0.16 && neutral && a >= 0.9) {
      // Hard-coded near-black buttons/pills: lift so they read on dark surfaces.
      val = "#3f3f46";
    }
    if (!val) return null;
    return extra ? { [prop]: val, "--tw-gradient-stops": "var(--tw-gradient-via-stops, var(--tw-gradient-position), var(--tw-gradient-from) var(--tw-gradient-from-position), var(--tw-gradient-to) var(--tw-gradient-to-position))" } : { [prop]: val };
  }

  if (kind === "text" || kind === "fill" || kind === "stroke") {
    const prop = kind === "text" ? "color" : kind;
    if (a < 1 && l > 0.9) return null; // text-white/70 etc. stay as authored
    if (l > 0.9) return null; // white / near-white text: keep
    let val = null;
    if (neutral || s < 0.2 || (l < 0.3 && s < 0.35)) {
      // neutrals
      if (l < 0.12) val = "var(--sp-text-strong)";
      else if (l < 0.33) val = "var(--sp-text)";
      else if (l < 0.5) val = "var(--sp-muted)";
      else if (l < 0.7) val = "var(--sp-muted-2)";
      else val = null; // light greys (#D1D5DB) are decorative; leave
    } else if (l < 0.62) {
      // saturated dark/mid colours (#B91C1C, #15803D, #C1121F, #2563EB): lighten
      val = hslToHex(h, Math.min(s, 0.78), 0.74);
    }
    return val ? { [prop]: val } : null;
  }

  // borders, dividers, rings, outlines
  const prop =
    kind === "divide"
      ? "border-color"
      : kind === "ring"
        ? "--tw-ring-color"
        : kind === "outline"
          ? "outline-color"
          : kind === "border"
            ? "border-color"
            : `border-${{ t: "top", r: "right", b: "bottom", l: "left", x: "inline", y: "block" }[kind.slice(-1)]}-color`;
  let val = null;
  if (l >= 0.88 && (neutral || l > 0.985)) val = a < 0.35 ? null : "var(--sp-border)";
  else if (l >= 0.75 && neutral) val = "var(--sp-border-2)";
  else if (l >= 0.78) val = tint(h, 0.4);
  else if (l < 0.3 && neutral) val = "#d4d4d8"; // dark selection outlines -> light
  return val ? { [prop]: val } : null;
}

const VARIANT_PSEUDO = {
  hover: ":hover",
  focus: ":focus",
  "focus-visible": ":focus-visible",
  "focus-within": ":focus-within",
  active: ":active",
  disabled: ":disabled",
  "group-hover": "GROUP_HOVER",
  placeholder: "::placeholder",
};
const RESPONSIVE = new Set(["sm", "md", "lg", "xl", "2xl"]);

function selectorFor(scope, token, variants, kind) {
  let sel = `${scope} [class~="${token.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`;
  for (const v of variants) {
    if (RESPONSIVE.has(v)) continue;
    const p = VARIANT_PSEUDO[v];
    if (!p) return null; // dark:, aria-*, data-* ... skip
    if (p === "GROUP_HOVER") sel = sel.replace(`${scope} `, `${scope} .group:hover `);
    else sel += p;
  }
  if (sel.includes("::placeholder")) sel = sel.replace(/(::placeholder)(.*)$/, "$2$1");
  // divide-* colours the borders of the children, not the element itself.
  if (kind === "divide") sel += " > :not(:last-child)";
  return sel;
}

// Every dark root (portal shell, profile drawer, confirm dialog) carries the .seniors-dark class.
const SCOPES = [".seniors-portal.seniors-dark", ".seniors-theme-layer.seniors-dark"];

const tokens = new Map();
for (const file of walk(join(ROOT, "src"))) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(TOKEN)) {
    const [full, variantStr, kind, colorPart, alphaStr] = m;
    tokens.set(full, { variants: variantStr ? variantStr.slice(0, -1).split(":") : [], kind, colorPart, alpha: alphaStr ? +alphaStr.slice(1) / 100 : null });
  }
}

const rules = new Map(); // decl block -> { order, selectors[] }
const sorted = [...tokens.entries()].sort(([a, x], [b, y]) => x.variants.length - y.variants.length || a.localeCompare(b));
for (const [token, t] of sorted) {
  if (t.variants.includes("dark")) continue;
  const hex = hexOf(t.colorPart);
  if (!hex) continue;
  const decl = mapToken(t.kind, hex, t.alpha);
  if (!decl) continue;
  const body = Object.entries(decl).map(([k, v]) => `  ${k}: ${v} !important;`).join("\n");
  const tier = t.variants.filter((v) => !RESPONSIVE.has(v)).length;
  const key = `${tier}|${body}`;
  for (const scope of SCOPES) {
    const sel = selectorFor(scope, token, t.variants, t.kind);
    if (!sel) continue;
    if (!rules.has(key)) rules.set(key, { tier, body, selectors: [] });
    rules.get(key).selectors.push(sel);
  }
}

// Inline styles (style={{ backgroundColor: "#FEE2E2" }}) can't be matched by class. React
// serialises them as `background-color:#FEE2E2` on the server and as
// `background-color: rgb(254, 226, 226);` after a client render, so match both forms.
const inlineHex = new Set();
for (const file of walk(join(ROOT, "src"))) {
  if (!file.endsWith(".tsx")) continue;
  for (const m of readFileSync(file, "utf8").matchAll(/["'](#[0-9A-Fa-f]{6})["']/g)) inlineHex.add(m[1].toLowerCase());
}
const INLINE_PROPS = [
  { kind: "bg", css: "background-color", starts: false },
  { kind: "text", css: "color", starts: true },
  { kind: "border", css: "border-color", starts: false },
];
for (const hex of [...inlineHex].sort()) {
  const [r, g, b] = rgb(hex);
  for (const p of INLINE_PROPS) {
    const decl = mapToken(p.kind, hex, null);
    if (!decl) continue;
    const prop = p.kind === "bg" ? "background-color" : p.kind === "text" ? "color" : "border-color";
    const body = `  ${prop}: ${Object.values(decl)[0]} !important;`;
    const pats = [`${p.css}: rgb(${r}, ${g}, ${b})`, `${p.css}:${hex}`];
    const sels = [];
    for (const scope of SCOPES) {
      for (const pat of pats) {
        const flag = pat.includes("#") ? " i" : "";
        if (p.starts) {
          sels.push(`${scope} [style^="${pat}"${flag}]`, `${scope} [style*="; ${pat}"${flag}]`, `${scope} [style*=";${pat}"${flag}]`);
        } else {
          sels.push(`${scope} [style*="${pat}"${flag}]`);
        }
      }
    }
    const key = `inline|${body}`;
    if (!rules.has(key)) rules.set(key, { tier: 0.5, body, selectors: [] });
    rules.get(key).selectors.push(...sels);
  }
}

const blocks = [...rules.values()].sort((a, b) => a.tier - b.tier);
const css = [
  "/* AUTO-GENERATED by scripts/generate-seniors-dark-css.mjs - do not edit by hand. */",
  "/* Dark-mode remaps for hard-coded colour utilities in the logged-in Seniors app. */",
  "",
  ...blocks.map((b) => `${b.selectors.join(",\n")} {\n${b.body}\n}\n`),
].join("\n");
writeFileSync(OUT, css);
console.log(`seniors-portal-dark.css: ${tokens.size} colour tokens scanned, ${blocks.length} rule blocks written`);
