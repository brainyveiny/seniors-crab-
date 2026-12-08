/**
 * Strict URL validation and state-machine HTML sanitizer for stored content,
 * rich-text curriculum notes, homework attachments, and payment links.
 *
 * Replaces regex blacklists (which are bypassed by nested tags, malformed
 * attributes, entity-encoded javascript: URIs, and SVG/MathML payloads).
 */

const CONTROL_OR_SPACE_RE = /[\u0000-\u0020\u007f]+/g;

function decodeNumericHtmlEntities(value: string): string {
  return value
    .replace(/&#(\d+);?/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&newline;/gi, "\n")
    .replace(/&tab;/gi, "\t")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/\x27/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizeCandidateUrl(raw: string | undefined | null): string {
  if (typeof raw !== "string") return "";
  const decoded = decodeNumericHtmlEntities(raw).trim();
  if (!decoded || /[\u0000-\u001f\u007f\\]/.test(decoded)) return "";
  const stripped = decoded.replace(CONTROL_OR_SPACE_RE, "");
  if (!stripped) return "";
  return decoded;
}

/** Allows safe http(s) URLs or single-slash app-relative URLs (rejects //, javascript:, data:, etc.). */
export function sanitizeHrefUrl(raw: string | undefined | null): string {
  const candidate = normalizeCandidateUrl(raw);
  if (!candidate) return "";
  const compact = candidate.replace(CONTROL_OR_SPACE_RE, "").toLowerCase();
  if (compact.startsWith("/") && !compact.startsWith("//") && !compact.startsWith("/\\")) {
    return candidate;
  }
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && !parsed.username && !parsed.password) {
      return candidate;
    }
  } catch {
    return "";
  }
  return "";
}

/** Allows http(s), relative `/...`, and raster base64 data images (blocks SVG/HTML data URIs). */
export function sanitizeImageSrcUrl(raw: string | undefined | null): string {
  const href = sanitizeHrefUrl(raw);
  if (href) return href;
  const candidate = normalizeCandidateUrl(raw);
  if (!candidate) return "";
  const compact = candidate.replace(CONTROL_OR_SPACE_RE, "");
  if (/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(compact)) {
    return compact;
  }
  return "";
}

const YOUTUBE_EMBED_HOSTS = new Set(["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"]);

/** Only same-site media endpoints may be framed as a document. */
export function sanitizeInlineDocumentUrl(raw: string | undefined | null): string {
  const candidate = sanitizeHrefUrl(raw);
  if (!candidate.startsWith("/")) return "";
  const url = new URL(candidate, "https://internal.invalid");
  const mediaPath = /^\/api\/(?:public\/seniors-media|tenants\/[a-z0-9_-]+\/seniors\/media)\/[a-z0-9_-]+(?:\.pdf)?$/i;
  return url.origin === "https://internal.invalid" && mediaPath.test(url.pathname) ? candidate : "";
}

/** Only scoped media endpoints and HTTPS video embeds, not generic web pages. */
export function sanitizeIframeSrcUrl(raw: string | undefined | null): string {
  const internal = sanitizeInlineDocumentUrl(raw);
  if (internal) return internal;
  const candidate = sanitizeHrefUrl(raw);
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || url.port) return "";
    if (YOUTUBE_EMBED_HOSTS.has(url.hostname) && /^\/embed\/[a-z0-9_-]{11}$/i.test(url.pathname)) return url.toString();
    if (url.hostname === "player.vimeo.com" && /^\/video\/\d{1,16}$/.test(url.pathname)) return url.toString();
  } catch {
    // Invalid or non-embed URL.
  }
  return "";
}

function sanitizeInlineStyle(raw: string): string {
  const decoded = decodeNumericHtmlEntities(raw);
  if (/expression\s*\(|javascript:|vbscript:|data:|url\s*\(|@import|-moz-binding|behavior\s*:/i.test(decoded)) {
    return "";
  }
  const safeDecls: string[] = [];
  for (const part of decoded.split(";")) {
    const idx = part.indexOf(":");
    if (idx <= 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (!prop || !val) continue;
    if (
      /^(color|background-color|font-size|font-weight|font-style|text-align|text-decoration|width|height|max-width|max-height|margin|margin-[a-z]+|padding|padding-[a-z]+|border|border-[a-z-]+|border-radius|display|gap|align-items|justify-content|line-height|vertical-align)$/.test(
        prop,
      ) &&
      !/[{}<>]/.test(val)
    ) {
      safeDecls.push(`${prop}:${val}`);
    }
  }
  return safeDecls.join("; ");
}

const VOID_TAGS = new Set(["br", "hr", "img", "source"]);
const DROP_WITH_CONTENT_TAGS = new Set([
  "script",
  "style",
  "svg",
  "math",
  "object",
  "embed",
  "applet",
  "template",
  "textarea",
  "title",
  "noscript",
  "form",
]);

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "hr",
  "div",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "sub",
  "sup",
  "blockquote",
  "pre",
  "code",
  "mark",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "a",
  "img",
  "video",
  "source",
  "iframe",
]);

function parseAttributes(attrText: string): Array<[string, string]> {
  const attrs: Array<[string, string]> = [];
  let i = 0;
  const len = attrText.length;
  while (i < len) {
    while (i < len && /\s/.test(attrText[i])) i += 1;
    if (i >= len) break;
    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(attrText[i])) i += 1;
    const name = attrText.slice(nameStart, i).toLowerCase();
    if (!name) {
      i += 1;
      continue;
    }
    while (i < len && /\s/.test(attrText[i])) i += 1;
    let value = "";
    if (i < len && attrText[i] === "=") {
      i += 1;
      while (i < len && /\s/.test(attrText[i])) i += 1;
      if (i < len && (attrText[i] === '"' || attrText[i] === "'")) {
        const q = attrText[i];
        i += 1;
        const valStart = i;
        while (i < len && attrText[i] !== q) i += 1;
        value = attrText.slice(valStart, i);
        if (i < len && attrText[i] === q) i += 1;
      } else {
        const valStart = i;
        while (i < len && !/[\s>]/.test(attrText[i])) i += 1;
        value = attrText.slice(valStart, i);
      }
    }
    attrs.push([name, value]);
  }
  return attrs;
}

function sanitizeAttributes(tag: string, rawAttrs: string): string | null {
  const parsed = parseAttributes(rawAttrs);
  const out: string[] = [];
  let hasIframeSrc = false;
  let hasImgSrc = false;
  let hasTargetBlank = false;
  let isExternalHttpsIframe = false;

  for (const [name, rawVal] of parsed) {
    if (!name || name.startsWith("on") || name === "srcdoc" || name === "formaction") {
      continue;
    }

    if (name === "class") {
      const safeCls = rawVal.replace(/[^a-zA-Z0-9_\-\s]/g, "").trim();
      if (safeCls) out.push(`class="${escapeHtmlAttr(safeCls)}"`);
      continue;
    }

    if (name === "style") {
      const safeCss = sanitizeInlineStyle(rawVal);
      if (safeCss) out.push(`style="${escapeHtmlAttr(safeCss)}"`);
      continue;
    }

    if (name === "data-tkr-video" && tag === "span") {
      const safeUrl = sanitizeHrefUrl(rawVal);
      if (safeUrl) out.push(`data-tkr-video="${escapeHtmlAttr(safeUrl)}"`);
      continue;
    }

    if (name === "data-tkr-kind" && tag === "span") {
      if (rawVal === "external" || rawVal === "file") {
        out.push(`data-tkr-kind="${rawVal}"`);
      }
      continue;
    }

    if (tag === "a") {
      if (name === "href") {
        const safe = sanitizeHrefUrl(rawVal);
        if (safe) out.push(`href="${escapeHtmlAttr(safe)}"`);
      } else if (name === "target" && (rawVal === "_blank" || rawVal === "_self")) {
        out.push(`target="${rawVal}"`);
        if (rawVal === "_blank") hasTargetBlank = true;
      } else if (name === "title") {
        out.push(`title="${escapeHtmlAttr(rawVal)}"`);
      }
      continue;
    }

    if (tag === "img") {
      if (name === "src") {
        const safe = sanitizeImageSrcUrl(rawVal);
        if (safe) {
          hasImgSrc = true;
          out.push(`src="${escapeHtmlAttr(safe)}"`);
        }
      } else if (name === "alt" || name === "title") {
        out.push(`${name}="${escapeHtmlAttr(rawVal)}"`);
      } else if ((name === "width" || name === "height") && /^\d{1,5}(?:px|%)?$/.test(rawVal.trim())) {
        out.push(`${name}="${escapeHtmlAttr(rawVal.trim())}"`);
      } else if (name === "loading" && (rawVal === "lazy" || rawVal === "eager")) {
        out.push(`loading="${rawVal}"`);
      }
      continue;
    }

    if (tag === "video") {
      if (name === "src") {
        const safe = sanitizeHrefUrl(rawVal);
        if (safe) out.push(`src="${escapeHtmlAttr(safe)}"`);
      } else if (name === "poster") {
        const safe = sanitizeImageSrcUrl(rawVal);
        if (safe) out.push(`poster="${escapeHtmlAttr(safe)}"`);
      } else if (name === "controls") {
        out.push("controls");
      } else if ((name === "width" || name === "height") && /^\d{1,5}(?:px|%)?$/.test(rawVal.trim())) {
        out.push(`${name}="${escapeHtmlAttr(rawVal.trim())}"`);
      }
      continue;
    }

    if (tag === "source") {
      if (name === "src") {
        const safe = sanitizeHrefUrl(rawVal);
        if (safe) out.push(`src="${escapeHtmlAttr(safe)}"`);
      } else if (name === "type" && /^video\/[a-z0-9.+-]+$/i.test(rawVal.trim())) {
        out.push(`type="${escapeHtmlAttr(rawVal.trim())}"`);
      }
      continue;
    }

    if (tag === "img" && !hasImgSrc) {
    return null;
  }
  if (tag === "iframe") {
      if (name === "src") {
        const safe = sanitizeIframeSrcUrl(rawVal);
        if (safe) {
          hasIframeSrc = true;
          isExternalHttpsIframe = safe.toLowerCase().startsWith("https://");
          out.push(`src="${escapeHtmlAttr(safe)}"`);
        }
      } else if (name === "title") {
        out.push(`title="${escapeHtmlAttr(rawVal)}"`);
      } else if ((name === "width" || name === "height") && /^\d{1,5}(?:px|%)?$/.test(rawVal.trim())) {
        out.push(`${name}="${escapeHtmlAttr(rawVal.trim())}"`);
      } else if (name === "allowfullscreen") {
        out.push("allowfullscreen");
      } else if (name === "frameborder" && /^(0|1)$/.test(rawVal.trim())) {
        out.push(`frameborder="${rawVal.trim()}"`);
      }
      continue;
    }

    if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan")) {
      if (/^\d{1,3}$/.test(rawVal.trim())) {
        out.push(`${name}="${rawVal.trim()}"`);
      }
    }
  }

  if (tag === "img" && !hasImgSrc) {
    return null;
  }
  if (tag === "iframe") {
    if (!hasIframeSrc) return null;
    if (isExternalHttpsIframe) {
      out.push('sandbox="allow-scripts allow-same-origin allow-presentation"');
    }
  }
  if (tag === "a" && hasTargetBlank) {
    out.push('rel="noopener noreferrer"');
  }

  return out.length > 0 ? ` ${out.join(" ")}` : "";
}

/**
 * State-machine HTML sanitizer preserving formatting, tables, safe media embeds,
 * and plain text while eliminating active/scriptable XSS constructs.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return "";
  const cleaned = input.replace(/<!--[\s\S]*?-->/g, "");
  let result = "";
  let i = 0;
  const len = cleaned.length;
  let dropDepth = 0;
  let dropTagName = "";

  while (i < len) {
    const lt = cleaned.indexOf("<", i);
    if (lt === -1) {
      if (dropDepth === 0) result += cleaned.slice(i);
      break;
    }

    if (dropDepth === 0 && lt > i) {
      result += cleaned.slice(i, lt);
    }

    // Parse tag end respecting quoted attributes
    let quote: string | null = null;
    let gt = -1;
    for (let j = lt + 1; j < len; j += 1) {
      const ch = cleaned[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        gt = j;
        break;
      }
    }

    if (gt === -1) {
      // Unterminated tag `<...` -> escape `<` instead of letting browser parse malformed HTML
      if (dropDepth === 0) result += "&lt;";
      i = lt + 1;
      continue;
    }

    const inner = cleaned.slice(lt + 1, gt).trim();
    i = gt + 1;

    if (!inner || inner.startsWith("!") || inner.startsWith("?")) {
      continue;
    }

    const isClosing = inner.startsWith("/");
    const body = isClosing ? inner.slice(1).trim() : inner;
    const match = /^([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*)$/.exec(body);
    if (!match) continue;

    const tag = match[1].toLowerCase();
    let attrPart = match[2] ?? "";
    if (!isClosing && attrPart.endsWith("/")) {
      attrPart = attrPart.slice(0, -1);
    }

    if (dropDepth > 0) {
      if (tag === dropTagName) {
        if (isClosing) {
          dropDepth -= 1;
          if (dropDepth === 0) dropTagName = "";
        } else {
          dropDepth += 1;
        }
      }
      continue;
    }

    if (DROP_WITH_CONTENT_TAGS.has(tag)) {
      if (!isClosing && !VOID_TAGS.has(tag)) {
        dropDepth = 1;
        dropTagName = tag;
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      continue;
    }

    if (isClosing) {
      if (!VOID_TAGS.has(tag)) {
        result += `</${tag}>`;
      }
      continue;
    }

    const safeAttrs = sanitizeAttributes(tag, attrPart);
    if (safeAttrs === null) {
      // Dropped tag (e.g. iframe with unsafe/missing src) — drop its inner content cleanly
      if (!VOID_TAGS.has(tag)) {
        dropDepth = 1;
        dropTagName = tag;
      }
      continue;
    }

    result += `<${tag}${safeAttrs}>`;
  }

  return result;
}
