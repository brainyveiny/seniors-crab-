"use client";

import Link from "next/link";
import type { SiteContext } from "@/application/hooks/use-site-context";
import { cn } from "@/shared/lib/utils";

export type ParentSwitcherChild = { id: string; name: string; className: string };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Child switcher for parents linked to two or more students. The list comes
 * from the server (only this parent's linked children) and the API rejects any
 * other `child` id with 403, so switching can never reveal another family.
 */
export function ParentChildSwitcher({
  ctx,
  items,
  activeId,
  basePath,
}: {
  ctx: SiteContext;
  items: ParentSwitcherChild[];
  activeId?: string | null;
  basePath: string;
}) {
  if (items.length === 0) return null;
  const current = activeId ?? items[0]?.id;
  if (items.length === 1) {
    const only = items[0];
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E5] bg-white py-1 pl-1 pr-3.5 text-sm font-medium text-[#111111]">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FDF2F2] text-[11px] font-semibold text-[#C1121F]">
          {initials(only.name)}
        </span>
        {only.name}
        <span className="text-[#6B7280]">· {only.className}</span>
      </span>
    );
  }
  return (
    <div
      role="tablist"
      aria-label="Choose child"
      className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#E5E5E5] bg-white p-1"
    >
      {items.map((c) => {
        const active = c.id === current;
        return (
          <Link
            key={c.id}
            role="tab"
            aria-selected={active}
            href={ctx.sitePath(`${basePath}?child=${encodeURIComponent(c.id)}`)}
            className={cn(
              "inline-flex min-h-[36px] items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-medium transition",
              active ? "bg-[#111111] text-white" : "text-[#374151] hover:bg-[#F3F3F0]",
            )}
          >
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold",
                active ? "bg-white/15 text-white" : "bg-[#FDF2F2] text-[#C1121F]",
              )}
            >
              {initials(c.name)}
            </span>
            <span>{c.name.split(" ")[0]}</span>
            <span className={active ? "text-white/70" : "text-[#6B7280]"}>{c.className}</span>
          </Link>
        );
      })}
    </div>
  );
}
