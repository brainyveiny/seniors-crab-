"use client";

import { useCallback, useEffect, useState } from "react";
import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";
import { loadSeniorsCachedJson } from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";

export const SENIORS_ANNOUNCEMENTS_CHANGED_EVENT = "seniors:announcements-changed";

type AnnouncementRow = { id: string };

function storageKey(tenant: string, viewer: string) {
  return `seniors-announcement-seen:${encodeURIComponent(tenant)}:${encodeURIComponent(viewer)}`;
}

function readSeenIds(tenant: string, viewer: string): Set<string> {
  if (typeof window === "undefined" || !tenant || !viewer) return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey(tenant, viewer));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { ids?: string[] };
    return new Set(Array.isArray(parsed.ids) ? parsed.ids : []);
  } catch {
    return new Set();
  }
}

function writeSeenIds(tenant: string, viewer: string, ids: Iterable<string>) {
  if (typeof window === "undefined" || !tenant || !viewer) return;
  try {
    const unique = [...new Set(ids)];
    window.localStorage.setItem(storageKey(tenant, viewer), JSON.stringify({ ids: unique }));
  } catch {
    // Storage restrictions must not prevent reading announcements.
  }
}

export function notifySeniorsAnnouncementsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SENIORS_ANNOUNCEMENTS_CHANGED_EVENT));
}

/** Mark announcement IDs as seen and clear the nav badge. */
export function markStudentAnnouncementsSeen(tenant: string, ids: string[]) {
  if (!tenant || ids.length === 0) {
    notifySeniorsAnnouncementsChanged();
    return;
  }
  const viewer = readSeniorsViewerId();
  const seen = readSeenIds(tenant, viewer);
  for (const id of ids) seen.add(id);
  writeSeenIds(tenant, viewer, seen);
  notifySeniorsAnnouncementsChanged();
}

export function useStudentAnnouncementUnreadCount(tenant: string, enabled: boolean) {
  const [count, setCount] = useState({ viewer: "", value: 0 });

  const refresh = useCallback(async (force = false) => {
    const viewer = readSeniorsViewerId();
    if (!enabled || !tenant || !viewer) {
      setCount({ viewer, value: 0 });
      return;
    }
    setCount(previous => previous.viewer === viewer ? previous : { viewer, value: 0 });
    try {
      const url = `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/page?view=school`;
      const data = await loadSeniorsCachedJson<{ announcements: AnnouncementRow[] }>(
        url,
        force,
      );
      const announcements = Array.isArray(data?.announcements) ? data.announcements : [];
      if (viewer !== readSeniorsViewerId()) return;
      const seen = readSeenIds(tenant, viewer);
      setCount({ viewer, value: announcements.filter((row) => row.id && !seen.has(row.id)).length });
    } catch {
      // keep last known count
    }
  }, [enabled, tenant]);

  useEffect(() => {
    if (!enabled) {
      setCount({ viewer: "", value: 0 });
      return;
    }
    void refresh(false);
    const id = window.setInterval(() => void refresh(false), 120_000);
    const onFocus = () => {
      if (document.visibilityState === "hidden") return;
      void refresh(true);
    };
    const onChanged = () => void refresh(true);
    const onViewerReset = (event: StorageEvent) => {
      if (event.key === "seniors-viewer-reset") {
        setCount({ viewer: "", value: 0 });
      }
    };
    window.addEventListener("storage", onViewerReset);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener(SENIORS_ANNOUNCEMENTS_CHANGED_EVENT, onChanged);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("storage", onViewerReset);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener(SENIORS_ANNOUNCEMENTS_CHANGED_EVENT, onChanged);
    };
  }, [enabled, refresh]);

  return count.viewer === readSeniorsViewerId() ? count.value : 0;
}
