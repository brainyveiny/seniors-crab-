"use client";

import type { SiteContext } from "@/application/hooks/use-site-context";
import { SeniorsSchoolLeaderboard } from "@/presentation/components/templates/seniors/gamification/SeniorsSchoolLeaderboard";

export function StudentLeaderboardPage({ ctx }: { ctx: SiteContext }) {
  return (
    <div
      className="mx-auto max-w-3xl space-y-6 pb-12 antialiased"
      style={{
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", sans-serif',
      }}
    >
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.022em] text-[#1D1D1F] sm:text-3xl">
          Streak Leaderboard
        </h1>
        <p className="mt-1 text-[14px] leading-[1.45] text-[#6E6E73]">
          Daily active study consistency across your school.
        </p>
      </header>

      <SeniorsSchoolLeaderboard tenant={ctx.tenant} />
    </div>
  );
}
