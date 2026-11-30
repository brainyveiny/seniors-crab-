"use client";

import { Check, Lock, Sparkles, X } from "lucide-react";
import { CoinGlyph } from "@/presentation/components/templates/seniors/gamification/SeniorsCoinBurst";

export type AppThemeSpec = {
  id: string;
  name: string;
  description: string;
  price: number;
  bgCanvas: string;
  bgSurface: string;
  accentPrimary: string;
  isDark?: boolean;
};

export const APP_THEMES: AppThemeSpec[] = [
  {
    id: "classic-paper",
    name: "Classic Paper",
    description: "Crisp white & soft gray",
    price: 0,
    bgCanvas: "#F5F5F7",
    bgSurface: "#FFFFFF",
    accentPrimary: "#0071E3",
  },
  {
    id: "midnight-oled",
    name: "Midnight OLED",
    description: "True black dark workspace",
    price: 100,
    bgCanvas: "#000000",
    bgSurface: "#1C1C1E",
    accentPrimary: "#0A84FF",
    isDark: true,
  },
  {
    id: "matcha-calm",
    name: "Matcha Calm",
    description: "Soft sage study canvas",
    price: 150,
    bgCanvas: "#F4F7F4",
    bgSurface: "#FFFFFF",
    accentPrimary: "#2E7D32",
  },
  {
    id: "warm-ivory",
    name: "Warm Ivory",
    description: "Eye-comfort warm paper",
    price: 150,
    bgCanvas: "#FAF7F2",
    bgSurface: "#FFFFFF",
    accentPrimary: "#D97706",
  },
  {
    id: "cobalt-studio",
    name: "Cobalt Studio",
    description: "Cool slate-blue focus",
    price: 250,
    bgCanvas: "#F2F6FC",
    bgSurface: "#FFFFFF",
    accentPrimary: "#1D4ED8",
  },
];

export function applyAppThemeCss(theme: AppThemeSpec) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--bg-canvas", theme.bgCanvas);
  root.style.setProperty("--bg-surface", theme.bgSurface);
  root.style.setProperty("--accent-primary", theme.accentPrimary);
  root.style.setProperty("--sp-page-bg", theme.bgCanvas);
  root.style.setProperty("--sp-surface", theme.bgSurface);
  root.style.setProperty("--sp-accent", theme.accentPrimary);
  const portal = document.querySelector(".seniors-portal");
  if (portal) {
    portal.setAttribute("data-theme", theme.isDark ? "dark" : "light");
  }
}

export function SeniorsThemeStoreModal({
  open,
  onClose,
  availableCoins,
  unlockedIds,
  activeThemeId,
  onUnlock,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  availableCoins: number;
  unlockedIds: string[];
  activeThemeId: string;
  onUnlock: (theme: AppThemeSpec) => void;
  onApply: (theme: AppThemeSpec) => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-black/[0.06] bg-white/90 p-6 shadow-2xl backdrop-blur-2xl"
        style={{
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", sans-serif',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              App Themes
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-semibold tabular-nums text-[#1D1D1F]">
              <span className="h-3.5 w-3.5">
                <CoinGlyph />
              </span>
              {availableCoins} Available
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme store"
            className="rounded-full p-1.5 text-[#6E6E73] transition hover:bg-black/5 hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[#6E6E73]">
          Spend study streak coins to customize your workspace colors live.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {APP_THEMES.map((theme) => {
            const isUnlocked = theme.price === 0 || unlockedIds.includes(theme.id);
            const isActive = activeThemeId === theme.id;
            const canAfford = availableCoins >= theme.price;

            return (
              <div
                key={theme.id}
                className={`flex flex-col justify-between rounded-2xl bg-[#F5F5F7] p-4 transition ${
                  isActive ? "ring-2 ring-[#0071E3]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: theme.bgCanvas }}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: theme.bgSurface }}
                      />
                      <span
                        className="h-5 w-5 rounded-full"
                        style={{ backgroundColor: theme.accentPrimary }}
                      />
                    </div>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0071E3] px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Check className="h-2.5 w-2.5" />
                        Active
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-3 text-sm font-semibold text-[#1D1D1F]">{theme.name}</p>
                  <p className="text-xs text-[#6E6E73]">{theme.description}</p>
                </div>

                <div className="mt-4">
                  {isUnlocked ? (
                    <button
                      type="button"
                      onClick={() => onApply(theme)}
                      disabled={isActive}
                      className={`w-full rounded-full py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "bg-black/5 text-[#6E6E73]"
                          : "bg-white text-[#1D1D1F] shadow-2xs hover:bg-black/[0.03]"
                      }`}
                    >
                      {isActive ? "Applied" : "Apply"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUnlock(theme)}
                      disabled={!canAfford}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0071E3] py-1.5 text-xs font-semibold text-white transition hover:bg-[#0077ED] disabled:bg-black/10 disabled:text-[#6E6E73]"
                    >
                      {canAfford ? (
                        <Sparkles className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      Unlock · {theme.price} Coins
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
