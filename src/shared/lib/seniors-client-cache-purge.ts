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
    try {
      for (const key of EXACT_STORAGE_KEYS) {
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(key);
      }
      for (const storage of [window.localStorage, window.sessionStorage]) {
        const keysToDelete: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const k = storage.key(i);
          if (k && PREFIX_STORAGE_KEYS.some((prefix) => k.startsWith(prefix))) {
            keysToDelete.push(k);
          }
        }
        for (const k of keysToDelete) storage.removeItem(k);
      }
      // Signal other open tabs to check the active viewer on account changes.
      window.localStorage.setItem("seniors-viewer-reset", crypto.randomUUID());
    } catch {
      // ignore storage quota/privacy restrictions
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
