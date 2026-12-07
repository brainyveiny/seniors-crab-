import type { LeaderboardEntry } from "@/domain/seniors/gamification-types";
import {
  ensureActiveViewerScope,
  registerSeniorsCacheReset,
} from "@/shared/lib/seniors-client-cache-purge";

export type LeaderboardPayload = {
  entries: LeaderboardEntry[];
  total: number;
};

const cache = new Map<string, LeaderboardPayload>();
const inflight = new Map<string, Promise<LeaderboardPayload>>();

registerSeniorsCacheReset(() => {
  cache.clear();
  inflight.clear();
});

function urlFor(tenant: string) {
  return `/api/tenants/${encodeURIComponent(tenant)}/seniors/gamification?view=leaderboard`;
}

function cacheKey(tenant: string) {
  return `${ensureActiveViewerScope()}::${urlFor(tenant)}`;
}

export function getCachedLeaderboard(tenant: string): LeaderboardPayload | null {
  return cache.get(cacheKey(tenant)) ?? null;
}

export async function loadLeaderboard(
  tenant: string,
  fresh = false,
): Promise<LeaderboardPayload> {
  const key = cacheKey(tenant);
  const url = urlFor(tenant);
  if (fresh) cache.delete(key);
  if (cache.has(key)) return cache.get(key)!;

  const existing = inflight.get(key);
  if (existing && !fresh) return existing;

  const promise = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      const json = (await res.json()) as {
        entries?: LeaderboardEntry[];
        total?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Could not load leaderboard");
      const payload: LeaderboardPayload = {
        entries: json.entries ?? [],
        total: json.total ?? 0,
      };
      cache.set(key, payload);
      return payload;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

export function prefetchLeaderboard(tenant: string) {
  void loadLeaderboard(tenant).catch(() => {
    /* background prefetch */
  });
}

export function invalidateLeaderboard(tenant: string) {
  cache.delete(cacheKey(tenant));
}
