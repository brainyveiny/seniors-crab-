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
  "seniors-notif-dismissed:",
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
  for (const cb of resetCallbacks) {
    try {
      cb();
    } catch {
      // ignore individual reset failures
    }
  }
  if (typeof window === "undefined") return;
  try {
    for (const key of EXACT_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    }
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && PREFIX_STORAGE_KEYS.some((prefix) => k.startsWith(prefix))) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage quota/privacy restrictions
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
