import { sanitizeIframeSrcUrl } from "@/shared/lib/html-sanitize";

/** Convert known HTTPS video URLs to an allowlisted iframe source. */
export function toEmbedVideoUrl(url: string): string | null {
  const direct = sanitizeIframeSrcUrl(url);
  if (direct) return direct;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
    const host = u.hostname.replace(/^www\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = /^\/([a-z0-9_-]{11})\/?$/i.exec(u.pathname)?.[1] ?? null;
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (u.pathname === "/watch") id = u.searchParams.get("v");
      else id = /^\/shorts\/([a-z0-9_-]{11})\/?$/i.exec(u.pathname)?.[1] ?? null;
    }
    if (id && /^[a-z0-9_-]{11}$/i.test(id)) return "https://www.youtube.com/embed/" + id;
    if (host === "vimeo.com") {
      const video = /^\/(\d{1,16})\/?$/.exec(u.pathname)?.[1];
      if (video) return "https://player.vimeo.com/video/" + video;
    }
  } catch {
    // Not a supported absolute video URL.
  }
  return null;
}
