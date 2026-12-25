"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Lock, ShieldCheck, Unlock } from "lucide-react";

export function ExamFocusGuard({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [tabSwitches, setTabSwitches] = useState(0);

  useEffect(() => {
    if (!active || !focusMode) return;

    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitches((n) => n + 1);
      }
    };
    const handleBlur = () => {
      setTabSwitches((n) => n + 1);
    };
    const preventCopy = (e: ClipboardEvent) => {
      e.preventDefault();
    };
    const preventContext = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("copy", preventCopy);
    document.addEventListener("contextmenu", preventContext);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("copy", preventCopy);
      document.removeEventListener("contextmenu", preventContext);
    };
  }, [active, focusMode]);

  const toggleFocus = async () => {
    if (!focusMode) {
      setFocusMode(true);
      try {
        await containerRef.current?.requestFullscreen();
      } catch {
        // Fullscreen may be blocked if browser denies; tab-switch + copy guard still runs
      }
    } else {
      setFocusMode(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exit errors
        }
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={focusMode ? "min-h-dvh overflow-y-auto bg-white p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]" : ""}
    >
      {active ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs">
            {focusMode ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            ) : (
              <Lock className="h-4 w-4 text-slate-500" />
            )}
            <span className="font-semibold text-[#18181B]">
              {focusMode ? "Exam Focus Mode Active" : "Exam Focus Mode Available"}
            </span>
            {focusMode ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  tabSwitches > 0
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {tabSwitches > 0 ? <AlertTriangle className="h-3 w-3" /> : null}
                {tabSwitches} tab {tabSwitches === 1 ? "switch" : "switches"}
              </span>
            ) : (
              <span className="text-[#71717A]">
                Fullscreen + tab-switch &amp; copy protection
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void toggleFocus()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              focusMode
                ? "border border-[#E4E4E7] bg-white text-[#18181B]"
                : "bg-[#18181B] text-white hover:bg-[#27272A]"
            }`}
          >
            {focusMode ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {focusMode ? "Exit Focus Mode" : "Enter Focus Mode"}
          </button>
        </div>
      ) : null}
      {children}
    </div>
  );
}
