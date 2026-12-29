"use client";

import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";

const resetCallbacks = new Set<() => void>();
let lastObservedViewer: string | null = null;

const EXACT_STORAGE_KEYS = [
  "seniors-portal-json-v4",
  "seniors-portal-json-v3",
  "seniors-portal-json-v2",
  "seniors-teacher-portal-v2",
  "seniors-teacher-portal-v1",
];

const PREFIX_STORAGE_KEYS = [
  "seniors-live-class-notes:",
  "seniors-freeform-v4:",
  "seniors-notif-dismissed:",
  "seniors-announcement-seen:",
  "seniors-wellbeing-threads:",
  "seniors-student-notes-",
  "seniors-theme-store:",
  "seniors-active-mins:",
  "learnhub-student-",
];

/** Register an in-memory cache reset handler to run on viewer switch or logout. */
export function registerSeniorsCacheReset(cb: () => void): () => void {
  resetCallbacks.add(cb);
  return () => {
    resetCallbacks.delete(cb);
  };
}

/** Purge every client-side Seniors cache (memory, localStorage, sessionStorage). */
export function clearAllSeniorsClientCaches() {
  if (typeof window !== "undefined") {
    // Browsers may deny access to either store independently. Never let one
    // unavailable store prevent purging the other or notifying other tabs.
    for (const storeName of ["localStorage", "sessionStorage"] as const) {
      try {
        const storage = window[storeName];
        for (const key of EXACT_STORAGE_KEYS) storage.removeItem(key);
        const keysToDelete: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const k = storage.key(i);
          if (k && PREFIX_STORAGE_KEYS.some((prefix) => k.startsWith(prefix))) {
            keysToDelete.push(k);
          }
        }
        for (const k of keysToDelete) storage.removeItem(k);
      } catch {
        // Storage can be unavailable due to browser privacy restrictions.
      }
    }
    try {
      // Signal other open tabs to check the active viewer on account changes.
      window.localStorage.setItem("seniors-viewer-reset", crypto.randomUUID());
    } catch {
      // Cross-tab notification is best effort.
    }
  }
  for (const cb of resetCallbacks) {
    try {
      cb();
    } catch {
      // ignore individual reset failures
    }
  }
}

/**
 * Returns the active browser viewer scope (`seniors_viewer` cookie), and if the
 * viewer changed since the previous read, immediately clears cross-account caches.
 */
export function ensureActiveViewerScope(): string {
  const viewer = readSeniorsViewerId() || "anon";
  if (lastObservedViewer !== null && lastObservedViewer !== viewer) {
    for (const cb of resetCallbacks) {
      try {
        cb();
      } catch {
        // ignore
      }
    }
    if (viewer === "anon") {
      clearAllSeniorsClientCaches();
    }
  }
  lastObservedViewer = viewer;
  return viewer;
}
