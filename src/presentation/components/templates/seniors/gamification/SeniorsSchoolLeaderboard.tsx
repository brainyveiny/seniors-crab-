"use client";

import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { istDateString, type LeaderboardEntry } from "@/domain/seniors/gamification-types";
import { CoinGlyph } from "@/presentation/components/templates/seniors/gamification/SeniorsCoinBurst";
import {
  getCachedLeaderboard,
  loadLeaderboard,
} from "@/presentation/components/templates/seniors/gamification/seniors-leaderboard-cache";
import {
  APP_THEMES,
  SeniorsThemeStoreModal,
  applyAppThemeCss,
  type AppThemeSpec,
} from "@/presentation/components/templates/seniors/gamification/SeniorsThemeStoreModal";
import { cn } from "@/shared/lib/utils";
import { ensureActiveViewerScope } from "@/shared/lib/seniors-client-cache-purge";

const DAILY_GOAL_MINS = 30;

function rankBadgeStyle(rank: number) {
  if (rank === 1) return "bg-amber-100 text-amber-800";
  if (rank === 2) return "bg-zinc-200/80 text-zinc-700";
  if (rank === 3) return "bg-orange-100 text-orange-800";
  return "text-[#6E6E73]";
}

function DailyActivityRing({ mins, goal }: { mins: number; goal: number }) {
  const size = 68;
  const stroke = 6.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, mins / goal));
  const offset = c - pct * c;

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="apple-fitness-flame" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF9500" />
            <stop offset="100%" stopColor="#FF5E3A" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,149,0,0.16)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#apple-fitness-flame)"
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <span className="absolute text-[11px] font-semibold tabular-nums text-[#1D1D1F]">
        {mins}/{goal}m
      </span>
    </div>
  );
}

export function SeniorsSchoolLeaderboard({
  tenant,
}: {
  tenant: string;
  hideIntro?: boolean;
}) {
  const cached = getCachedLeaderboard(tenant);
  const [entries, setEntries] = useState<LeaderboardEntry[]>(cached?.entries ?? []);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(Boolean(cached));

  const [storeOpen, setStoreOpen] = useState(false);
  const [unlockedIds, setUnlockedIds] = useState<string[]>(["classic-paper"]);
  const [activeThemeId, setActiveThemeId] = useState("classic-paper");
  const [spentCoins, setSpentCoins] = useState(0);
  const [activeMins, setActiveMins] = useState(0);

  const viewerId = ensureActiveViewerScope();
  const themeKey = `seniors-theme-store:${tenant}:${viewerId}`;
  // Ignore earlier local counters that were initialized with invented minutes.
  const minsKey = `seniors-active-mins:v2:${tenant}:${viewerId}:${istDateString()}`;

  // Hydrate theme store & daily active minutes
  useEffect(() => {
    try {
      const rawTheme = localStorage.getItem(themeKey);
      if (rawTheme) {
        const parsed = JSON.parse(rawTheme) as {
          unlockedIds?: string[];
          activeThemeId?: string;
          spentCoins?: number;
        };
        if (Array.isArray(parsed.unlockedIds)) setUnlockedIds(parsed.unlockedIds);
        if (typeof parsed.spentCoins === "number") setSpentCoins(parsed.spentCoins);
        if (typeof parsed.activeThemeId === "string") {
          setActiveThemeId(parsed.activeThemeId);
          const found = APP_THEMES.find((t) => t.id === parsed.activeThemeId);
          if (found) applyAppThemeCss(found);
        }
      }
      const rawMins = localStorage.getItem(minsKey);
      const n = Number(rawMins ?? 0);
      setActiveMins(Number.isFinite(n) && n >= 0 ? Math.min(60, Math.floor(n)) : 0);
    } catch {
      // ignore storage errors
    }
  }, [themeKey, minsKey]);

  // This is a local page-time indicator, not measured study time or a teacher-set target.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || viewerId === "anon" ||
          ensureActiveViewerScope() !== viewerId) return;
      setActiveMins((prev) => {
        const next = Math.min(60, prev + 1);
        try {
          localStorage.setItem(minsKey, String(next));
        } catch {
          // ignore
        }
        return next;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [minsKey, viewerId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await loadLeaderboard(tenant);
        if (cancelled) return;
        setEntries(data.entries);
        setError("");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load leaderboard");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenant]);

  const persistThemeState = (nextUnlocked: string[], nextActive: string, nextSpent: number) => {
    setUnlockedIds(nextUnlocked);
    setActiveThemeId(nextActive);
    setSpentCoins(nextSpent);
    try {
      localStorage.setItem(
        themeKey,
        JSON.stringify({ unlockedIds: nextUnlocked, activeThemeId: nextActive, spentCoins: nextSpent }),
      );
    } catch {
      // ignore
    }
  };

  const me = entries.find((e) => e.isYou);
  const myStreak = me?.streak;
  const availableCoins = Math.max(0, (me?.coins ?? 0) - spentCoins);
  const minsRemaining = Math.max(0, DAILY_GOAL_MINS - activeMins);

  const handleUnlockTheme = (theme: AppThemeSpec) => {
    if (!me || availableCoins < theme.price) return;
    const nextUnlocked = [...new Set([...unlockedIds, theme.id])];
    persistThemeState(nextUnlocked, theme.id, spentCoins + theme.price);
    applyAppThemeCss(theme);
  };

  const handleApplyTheme = (theme: AppThemeSpec) => {
    persistThemeState(unlockedIds, theme.id, spentCoins);
    applyAppThemeCss(theme);
  };

  return (
    <div id="leaderboard" className="space-y-8">
      {/* Apple Fitness-Style Personal Consistency Hero Card */}
      <section className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-[#F5F5F7] p-6">
        <div className="flex items-center gap-4">
          <DailyActivityRing mins={activeMins} goal={DAILY_GOAL_MINS} />
          <div>
            <p className="text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-[#1D1D1F]">
              {myStreak === undefined ? "Streak unavailable" : `${myStreak} ${myStreak === 1 ? "Day" : "Days"} Streak`}
            </p>
            <p className="mt-1 text-[13px] text-[#6E6E73]">
              {minsRemaining > 0
                ? `${minsRemaining} mins left in local page-time goal · This device only`
                : "Local page-time goal reached · This device only"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStoreOpen(true)}
          disabled={!me}
          className="inline-flex items-center gap-2.5 rounded-full bg-white px-4 py-2.5 shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition hover:bg-black/[0.02]"
        >
          <span className="h-4 w-4">
            <CoinGlyph />
          </span>
          <span className="text-sm font-semibold tabular-nums text-[#1D1D1F]">
            {me ? `${availableCoins} Coins` : "Coins unavailable"}
          </span>
          <span className="text-xs font-semibold text-[#0071E3]">Themes →</span>
        </button>
      </section>

      {/* Ultra-Clean Unified Leaderboard List */}
      {error && ready && entries.length === 0 ? (
        <p className="py-8 text-sm text-[#FF3B30]">{error}</p>
      ) : ready && entries.length === 0 ? (
        <p className="py-8 text-sm text-[#6E6E73]">No students on the board yet.</p>
      ) : (
        <ul>
          {entries.map((entry) => {
            const displayCoins = entry.isYou ? availableCoins : entry.coins;
            return (
              <li
                key={entry.studentId}
                className={cn(
                  "flex items-center justify-between gap-4 rounded-2xl border-b border-black/[0.05] px-4 py-3.5 transition",
                  entry.isYou && "bg-[#0071E3]/[0.06]",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      rankBadgeStyle(entry.rank),
                    )}
                  >
                    {entry.rank}
                  </span>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="truncate text-[15px] font-medium text-[#1D1D1F]">
                      {entry.name}
                    </p>
                    {entry.isYou ? (
                      <span className="rounded-full bg-[#0071E3] px-2 py-0.5 text-[11px] font-medium text-white">
                        You
                      </span>
                    ) : null}
                    <span className="text-[12px] text-[#86868B]">{entry.className}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold tabular-nums text-[#1D1D1F]">
                    <Flame
                      className={cn(
                        "h-3.5 w-3.5 text-[#FF9500]",
                        entry.streak > 0 && "fill-[#FF9500]",
                      )}
                    />
                    {entry.streak}d
                  </span>
                  <span className="inline-flex min-w-[3.25rem] items-center justify-end gap-1 text-[13px] font-medium tabular-nums text-[#6E6E73]">
                    <span className="h-3.5 w-3.5">
                      <CoinGlyph />
                    </span>
                    {displayCoins}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <SeniorsThemeStoreModal
        open={storeOpen}
        onClose={() => setStoreOpen(false)}
        availableCoins={availableCoins}
        unlockedIds={unlockedIds}
        activeThemeId={activeThemeId}
        onUnlock={handleUnlockTheme}
        onApply={handleApplyTheme}
      />
    </div>
  );
}
