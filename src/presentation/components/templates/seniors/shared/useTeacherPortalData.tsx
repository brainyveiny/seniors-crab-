"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { SeniorsContentSkeleton } from "@/presentation/components/templates/seniors/shared/SeniorsContentSkeleton";
import {
  clearAllSeniorsClientCaches,
  ensureActiveViewerScope,
  registerSeniorsCacheReset,
} from "@/shared/lib/seniors-client-cache-purge";

type TeacherView =
  | "dashboard"
  | "content"
  | "assignments"
  | "quizzes"
  | "classwork"
  | "attendance"
  | "announcements"
  | "students";

type CacheEntry = { data: unknown; ts: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const STORAGE_KEY = "seniors-teacher-portal-v2";
const LEGACY_SESSION_KEY = "seniors-teacher-portal-v1";
const FRESH_MS = 5 * 60 * 1000;
const STALE_MS = 24 * 60 * 60 * 1000;
const cacheListeners = new Set<() => void>();
const backgroundRefresh = new Set<string>();
let scrubbedLegacyStorage = false;
let cacheEpoch = 0;

registerSeniorsCacheReset(() => {
  cache.clear();
  inflight.clear();
  backgroundRefresh.clear();
  cacheEpoch++;
});

function subscribeToCache(onStoreChange: () => void) {
  cacheListeners.add(onStoreChange);
  const checkViewer = () => {
    ensureActiveViewerScope();
    onStoreChange();
  };
  window.addEventListener("focus", checkViewer);
  document.addEventListener("visibilitychange", checkViewer);
  return () => {
    cacheListeners.delete(onStoreChange);
    window.removeEventListener("focus", checkViewer);
    document.removeEventListener("visibilitychange", checkViewer);
  };
}

function notifyCacheListeners() {
  for (const listener of cacheListeners) listener();
}

function cacheKey(tenant: string, view: TeacherView) {
  return `${ensureActiveViewerScope()}::${tenant}::teacher::${view}`;
}

function apiUrl(tenant: string, view: TeacherView) {
  return `/api/tenants/${encodeURIComponent(tenant)}/seniors/teacher/page?view=${view}`;
}

function ageMs(entry: CacheEntry) {
  return Date.now() - entry.ts;
}

function isFresh(entry: CacheEntry) {
  return ageMs(entry) <= FRESH_MS;
}

function isUsable(entry: CacheEntry) {
  return ageMs(entry) <= STALE_MS;
}

function purgeLegacyTeacherStorage() {
  if (scrubbedLegacyStorage || typeof window === "undefined") return;
  scrubbedLegacyStorage = true;
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      window[name].removeItem(STORAGE_KEY);
      window[name].removeItem(LEGACY_SESSION_KEY);
    } catch {
      // Browser storage can be disabled.
    }
  }
}

function writeCache(key: string, data: unknown) {
  cache.set(key, { data, ts: Date.now() });
  notifyCacheListeners();
}

export function invalidateTeacherPortalCache(tenant?: string) {
  if (!tenant) {
    cache.clear();
    inflight.clear();
    backgroundRefresh.clear();
    cacheEpoch++;
    purgeLegacyTeacherStorage();
    notifyCacheListeners();
    return;
  }
  const viewer = ensureActiveViewerScope();
  for (const key of [...cache.keys()]) {
    if (key.startsWith(`${viewer}::${tenant}::teacher::`)) cache.delete(key);
  }
  notifyCacheListeners();
}

async function fetchNetworkTeacherView<T>(tenant: string, view: TeacherView): Promise<T> {
  const key = cacheKey(tenant, view);
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;

  const epoch = cacheEpoch;
  const promise = fetch(apiUrl(tenant, view), { cache: "no-store" })
    .then(async (res) => {
      if (res.status === 401) {
        clearAllSeniorsClientCaches();
      }
      const json = (await res.json()) as { ok?: boolean; data?: T; error?: string };
      if (!res.ok || !json.data) {
        throw new Error(json.error ?? "Failed to load");
      }
      if (key !== cacheKey(tenant, view) || epoch !== cacheEpoch) {
        throw new Error("The session changed. Reload this page.");
      }
      writeCache(key, json.data);
      return json.data;
    })
    .finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

function revalidateTeacherInBackground(tenant: string, view: TeacherView) {
  const key = cacheKey(tenant, view);
  if (backgroundRefresh.has(key) || inflight.has(key)) return;
  backgroundRefresh.add(key);
  void fetchNetworkTeacherView(tenant, view)
    .catch(() => {
      /* keep stale */
    })
    .finally(() => {
      backgroundRefresh.delete(key);
    });
}

async function fetchTeacherView<T>(tenant: string, view: TeacherView): Promise<T> {
  purgeLegacyTeacherStorage();
  const key = cacheKey(tenant, view);
  const entry = cache.get(key);
  if (entry && isUsable(entry)) {
    if (isFresh(entry)) return entry.data as T;
    revalidateTeacherInBackground(tenant, view);
    return entry.data as T;
  }

  return fetchNetworkTeacherView<T>(tenant, view);
}

/** Warm cache for other tabs in parallel so clicks feel instant. */
export function prefetchTeacherViews(tenant: string, views: TeacherView[]) {
  if (!tenant || views.length === 0) return;
  purgeLegacyTeacherStorage();
  const pending = views.filter((view) => {
    const key = cacheKey(tenant, view);
    const entry = cache.get(key);
    return !(entry && isFresh(entry)) && !inflight.has(key);
  });
  if (pending.length === 0) return;

  const concurrency = 2;
  let index = 0;
  void (async () => {
    async function worker() {
      while (index < pending.length) {
        const i = index++;
        try {
          await fetchTeacherView(tenant, pending[i]);
        } catch {
          /* ignore */
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()),
    );
  })();
}

export function useTeacherPortalData<T>(tenant: string, view: TeacherView) {
  const key = cacheKey(tenant, view);
  const cached = useSyncExternalStore(
    subscribeToCache,
    () => {
      purgeLegacyTeacherStorage();
      const entry = cache.get(key);
      if (!entry || !isUsable(entry)) return null;
      return entry.data as T;
    },
    () => null,
  );

  const [error, setError] = useState<{ key: string; message: string } | null>(null);

  const data = cached;
  const activeError = error?.key === key ? error.message : null;

  const reload = useCallback(async () => {
    const k = cacheKey(tenant, view);
    cache.delete(k);
    notifyCacheListeners();
    setError(null);
    try {
      await fetchNetworkTeacherView<T>(tenant, view);
    } catch (e) {
      setError({
        key: k,
        message: e instanceof Error ? e.message : "Failed to load",
      });
    }
  }, [tenant, view]);

  useEffect(() => {
    let cancelled = false;
    purgeLegacyTeacherStorage();
    const k = cacheKey(tenant, view);
    const entry = cache.get(k);
    if (entry && isUsable(entry)) {
      setError(null);
      if (!isFresh(entry)) revalidateTeacherInBackground(tenant, view);
      return;
    }

    void fetchTeacherView<T>(tenant, view)
      .then(() => {
        if (!cancelled) setError(null);
      })
      .catch((e) => {
        if (!cancelled) {
          setError({
            key: k,
            message: e instanceof Error ? e.message : "Failed to load",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [key, tenant, view]);

  return {
    data,
    loading: !data && activeError == null,
    error: activeError,
    reload,
  };
}

export function TeacherPortalLoadingGate({
  loading,
  hasData,
  error,
  children,
  label,
}: {
  loading: boolean;
  hasData: boolean;
  error: string | null;
  children?: React.ReactNode;
  label?: string;
}) {
  if (error && !hasData) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700">
        {error}
      </div>
    );
  }
  if (loading && !hasData) {
    return <SeniorsContentSkeleton label={label} />;
  }
  return <>{children}</>;
}
