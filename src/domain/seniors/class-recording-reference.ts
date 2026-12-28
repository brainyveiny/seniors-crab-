// The URL is a reference to school-approved media, not an upload or a bearer
// credential. Access control for a recording must be provided by its origin.
export function normalizeClassRecordingReference(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const url = raw.trim();
  if (!url || url.length > 2048 || /[?#\\\x00-\x20]/.test(url)) return "";
  if (!/\.(mp4|webm|ogg)$/i.test(url)) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : "";
  } catch { return ""; }
}

export function validateClassRecordingBody(body: unknown, fileUrl?: unknown): boolean {
  if (typeof body !== "string") return false;
  try {
    const value = JSON.parse(body);
    if (!value || value.source !== "class_recording") return true; // existing legacy studio clips
    return !fileUrl && Object.keys(value).every((k) => ["source", "url"].includes(k)) && Boolean(normalizeClassRecordingReference(value.url));
  } catch { return true; } // legacy studio clips are not changed by this validation
}
