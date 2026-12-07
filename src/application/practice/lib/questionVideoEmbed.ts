import { escapeHtmlAttr, sanitizeHrefUrl } from "@/shared/lib/html-sanitize";

export function normalizeQuestionVideoEmbeds(html: string): string {
  return html;
}

export function expandVideosForDisplay(html: string): string {
  return html;
}

export function collapseVideosForEditor(html: string): string {
  return html;
}

export function buildVideoPlaceholderFromUrl(url: string): string {
  const safe = sanitizeHrefUrl(url);
  if (!safe) return "";
  const escaped = escapeHtmlAttr(safe);
  return "<p><a href=\"" + escaped + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + escaped + "</a></p>";
}
