"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SeniorsContentSkeleton } from "@/presentation/components/templates/seniors/shared/SeniorsContentSkeleton";
import {
  clearAllSeniorsClientCaches,
  ensureActiveViewerScope,
  registerSeniorsCacheReset,
} from "@/shared/lib/seniors-client-cache-purge";

type CacheEntry = { data: unknown; ts: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const STORAGE_KEY = "seniors-portal-json-v4";
const LEGACY_SESSION_KEYS = ["seniors-portal-json-v3", "seniors-portal-json-v2"];
/** Serve from memory without network. */
const FRESH_MS = 5 * 60 * 1000;
/** Usable in this tab only; background revalidate. */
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
    checkViewerAndPurgeLegacy();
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

function ageMs(entry: CacheEntry) {
  return Date.now() - entry.ts;
}

function isFresh(entry: CacheEntry) {
  return ageMs(entry) <= FRESH_MS;
}

function isUsable(entry: CacheEntry) {
  return ageMs(entry) <= STALE_MS;
}

function checkViewerAndPurgeLegacy(): string {
  const viewer = ensureActiveViewerScope();
  if (!scrubbedLegacyStorage && typeof window !== "undefined") {
    scrubbedLegacyStorage = true;
    for (const name of ["localStorage", "sessionStorage"] as const) {
      try {
        for (const key of [STORAGE_KEY, ...LEGACY_SESSION_KEYS]) window[name].removeItem(key);
      } catch {
        // Browser storage can be unavailable.
      }
    }
  }
  return viewer;
}

function isIncompleteCachedPayload(url: string, data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  if (url.includes("view=announcements")) {
    const payload = data as {
      classes?: unknown;
      students?: unknown;
      teachers?: unknown;
      parents?: unknown;
    };
    return (
      !Array.isArray(payload.classes) ||
      !Array.isArray(payload.students) ||
      !Array.isArray(payload.teachers) ||
      !Array.isArray(payload.parents)
    );
  }
  if (url.includes("view=content")) {
    const payload = data as { classes?: unknown; teachers?: unknown };
    return !Array.isArray(payload.classes) || !Array.isArray(payload.teachers);
  }
  if (url.includes("view=settings")) {
    const payload = data as { settings?: { logoUrl?: unknown } };
    return typeof payload.settings?.logoUrl !== "string";
  }
  if (url.includes("view=school")) {
    const payload = data as { announcements?: unknown };
    if (!Array.isArray(payload.announcements)) return true;
    return payload.announcements.some(
      (row) =>
        !row ||
        typeof row !== "object" ||
        !("source" in row) ||
        ((row as { source?: unknown }).source !== "school" &&
          (row as { source?: unknown }).source !== "teacher"),
    );
  }
  if (url.endsWith("view=home") || url.includes("view=home&") || url.includes("view=home-details")) {
    const payload = data as {
      timetable?: { schoolPeriods?: unknown; periods?: unknown };
    };
    if (!payload.timetable) return true;
    return (
      !Array.isArray(payload.timetable.schoolPeriods) &&
      !Array.isArray(payload.timetable.periods)
    );
  }
  if (url.includes("view=timetable") && url.includes("school-admin")) {
    const payload = data as { classes?: { periods?: unknown }[] };
    if (!Array.isArray(payload.classes)) return true;
    return payload.classes.some((c) => !Array.isArray(c?.periods));
  }
  if (url.includes("view=timetable")) {
    const payload = data as {
      schoolPeriods?: unknown;
      personalPeriods?: unknown;
    };
    return (
      !Array.isArray(payload.schoolPeriods) || !Array.isArray(payload.personalPeriods)
    );
  }
  return false;
}

function readCacheEntry(url: string): CacheEntry | undefined {
  checkViewerAndPurgeLegacy();
  const entry = cache.get(url);
  if (!entry) return undefined;
  if (isIncompleteCachedPayload(url, entry.data) || !isUsable(entry)) {
    cache.delete(url);
    return undefined;
  }
  return entry;
}

function readCache(url: string): unknown | undefined {
  return readCacheEntry(url)?.data;
}

function writeCache(url: string, data: unknown) {
  cache.set(url, { data, ts: Date.now() });
  notifyCacheListeners();
}

function revalidateInBackground(url: string) {
  if (backgroundRefresh.has(url) || inflight.has(url)) return;
  backgroundRefresh.add(url);
  void fetchNetworkJson(url)
    .catch(() => {
      /* keep stale */
    })
    .finally(() => {
      backgroundRefresh.delete(url);
    });
}

async function fetchNetworkJson<T>(url: string): Promise<T> {
  const viewer = checkViewerAndPurgeLegacy();
  const epoch = cacheEpoch;
  const existing = inflight.get(url);
  if (existing) return existing as Promise<T>;

  const promise = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      if (res.status === 401) {
        clearAllSeniorsClientCaches();
      }
      const json = (await res.json()) as { ok?: boolean; data?: T; error?: string };
      if (!res.ok || json.data === undefined) {
        throw new Error(json.error ?? "Failed to load");
      }
      if (viewer !== checkViewerAndPurgeLegacy() || epoch !== cacheEpoch) {
        throw new Error("The session changed. Reload this page.");
      }
      writeCache(url, json.data);
      return json.data;
    })
    .finally(() => {
      if (inflight.get(url) === promise) inflight.delete(url);
    });

  inflight.set(url, promise);
  return promise;
}

async function fetchJson<T>(url: string, fresh = false): Promise<T> {
  checkViewerAndPurgeLegacy();
  const entry = readCacheEntry(url);
  if (entry && !fresh) {
    if (isFresh(entry)) return entry.data as T;
    // Stale-while-revalidate: return immediately, refresh quietly.
    revalidateInBackground(url);
    return entry.data as T;
  }

  return fetchNetworkJson<T>(url);
}

export function loadSeniorsCachedJson<T>(url: string, fresh = false) {
  return fetchJson<T>(url, fresh);
}

/** Update portal cache in place without a loading flash. */
export function writeSeniorsCachedJson(url: string, data: unknown) {
  if (!url) return;
  checkViewerAndPurgeLegacy();
  writeCache(url, data);
}

export function hasSeniorsCachedJson(url: string): boolean {
  return readCache(url) !== undefined;
}

/** Evict matching URLs from the in-memory cache. */
export function evictSeniorsCachedUrls(predicate?: (url: string) => boolean) {
  checkViewerAndPurgeLegacy();
  let changed = false;
  if (!predicate) {
    if (cache.size > 0) {
      cache.clear();
      changed = true;
    }
  } else {
    for (const key of Array.from(cache.keys())) {
      if (predicate(key)) {
        cache.delete(key);
        changed = true;
      }
    }
  }
  if (changed) {
      notifyCacheListeners();
  }
}

/** Complete purge of portal JSON cache on logout or tenant/user switch. */
export function clearSeniorsPortalCache() {
  cache.clear();
  inflight.clear();
  backgroundRefresh.clear();
  cacheEpoch++;
  clearAllSeniorsClientCaches();
  notifyCacheListeners();
}

export function prefetchSeniorsJsonUrl(url: string) {
  if (!url) return;
  checkViewerAndPurgeLegacy();
  const entry = readCacheEntry(url);
  if (entry && isFresh(entry)) return;
  if (inflight.has(url)) return;
  void fetchJson(url).catch(() => {
    /* ignore background prefetch errors */
  });
}

export function studentTopicApiUrl(tenant: string, topicSlug: string) {
  return `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/topic/${encodeURIComponent(topicSlug)}`;
}

export function prefetchStudentTopic(tenant: string, topicSlug: string) {
  if (!tenant || !topicSlug) return;
  prefetchSeniorsJsonUrl(studentTopicApiUrl(tenant, topicSlug));
}

/**
 * Warm portal APIs in parallel so sidebar navigation skips the Loading spinner.
 * First URL is highest priority (usually the active page).
 */
export function prefetchSeniorsJson(urls: string[]) {
  const unique = [...new Set(urls.filter(Boolean))];
  if (unique.length === 0) return;

  // Kick the first URL immediately (current page / dashboard).
  prefetchSeniorsJsonUrl(unique[0]);

  const rest = unique.slice(1);
  const concurrency = 3;
  let index = 0;

  void (async () => {
    async function worker() {
      while (index < rest.length) {
        const i = index++;
        const url = rest[i];
        try {
          await fetchJson(url);
        } catch {
          /* ignore background prefetch errors */
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(concurrency, rest.length) }, () => worker()),
    );
  })();
}

export function useSeniorsCachedJson<T>(url: string | null) {
  const viewerScope = useSyncExternalStore(subscribeToCache, checkViewerAndPurgeLegacy, () => "anon");
  // Server + hydration always see null; after hydration / client nav, cache hits are instant.
  const cached = useSyncExternalStore(
    subscribeToCache,
    () => {
      if (!url) return null;
      const hit = readCache(url);
      return hit !== undefined ? (hit as T) : null;
    },
    () => null,
  );

  const [error, setError] = useState<{ url: string; message: string } | null>(null);

  const data = cached;
  const activeError =
    error && url && error.url === url ? error.message : null;

  useEffect(() => {
    if (!url) {
      setError(null);
      return;
    }
    let cancelled = false;

    const entry = readCacheEntry(url);
    if (entry) {
      setError(null);
      if (!isFresh(entry)) revalidateInBackground(url);
      return;
    }

    void fetchJson<T>(url)
      .then(() => {
        if (!cancelled) {
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError({
            url,
            message: e instanceof Error ? e.message : "Failed to load",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [url, viewerScope]);

  return {
    data,
    // Keep loading until we have data or an error (SSR/hydration start with no cache).
    loading: !data && activeError == null,
    error: activeError,
  };
}

export function SeniorsPortalLoadingGate({
  loading,
  hasData,
  error,
  children,
  label,
}: {
  loading: boolean;
  hasData: boolean;
  error: string | null;
  children: React.ReactNode;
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

/** Map sidebar nav id → API url for hover prefetch (all roles). */
export function portalNavPrefetchUrl(
  tenant: string,
  role: "student" | "teacher" | "parent" | "school-admin",
  navId: string,
): string | null {
  if (!tenant) return null;
  const t = encodeURIComponent(tenant);
  if (role === "student") {
    const views: Record<string, string> = {
      home: "home-details",
      "exam-prep": "exam-prep",
      school: "school",
    };
    const view = views[navId];
    return view
      ? `/api/tenants/${t}/seniors/student/page?view=${view}`
      : null;
  }
  if (role === "teacher") {
    const views = new Set([
      "dashboard",
      "content",
      "assignments",
      "quizzes",
      "classwork",
      "attendance",
      "announcements",
      "students",
    ]);
    return views.has(navId)
      ? `/api/tenants/${t}/seniors/teacher/page?view=${navId}`
      : null;
  }
  if (role === "parent") {
    const views: Record<string, string> = {
      dashboard: "dashboard",
      profile: "profile",
      homework: "homework",
      "test-results": "test-results",
      attendance: "attendance",
      timetable: "timetable",
      calendar: "calendar",
      "lesson-plan": "lesson-plan",
      leave: "leave",
      fees: "fees",
      transport: "transport",
      "hobby-club": "hobby-club",
      books: "books",
      elective: "elective",
      uniform: "uniform",
      children: "children",
      announcements: "announcements",
    };
    const view = views[navId];
    return view
      ? `/api/tenants/${t}/seniors/parent/page?view=${view}`
      : null;
  }
  const views = new Set([
    "dashboard",
    "classes",
    "teachers",
    "students",
    "attendance",
    "parent-services",
    "enquiries",
    "parents",
    "exams",
    "timetable",
    "announcements",
    "content",
  ]);
  return views.has(navId)
    ? `/api/tenants/${t}/seniors/school-admin/page?view=${navId}`
    : null;
}
