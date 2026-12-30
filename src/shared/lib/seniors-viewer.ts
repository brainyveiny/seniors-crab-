/**
 * Viewer scope for client-side portal caches.
 *
 * Every Seniors login issues a fresh random, non-secret viewer id in a readable
 * cookie. Client caches (localStorage / memory) are namespaced by this id, so a
 * different account signing in on the same browser can never be served the
 * previous account's cached payloads (SEC-01 / BUG-01).
 *
 * The id is opaque (random UUID) - it does not encode the user id, tenant or role
 * and is never trusted by the server for authorization.
 */
export const SENIORS_VIEWER_COOKIE = "seniors_viewer";
export const SENIORS_CONTROL_VIEWER_COOKIE = "seniors_control_viewer";

/** Read the current viewer id in the browser ("" when signed out / unknown). */
export function readSeniorsViewerId(cookieName = SENIORS_VIEWER_COOKIE): string {
  if (typeof document === "undefined") return "";
  const raw = document.cookie || "";
  for (const part of raw.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === cookieName) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return rest.join("=");
      }
    }
  }
  return "";
}
