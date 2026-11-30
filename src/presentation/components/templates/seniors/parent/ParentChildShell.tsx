"use client";

import type { SiteContext } from "@/application/hooks/use-site-context";
import { SeniorsHeaderActions } from "@/presentation/components/templates/seniors/shared/SeniorsHeaderActions";
import { SeniorsCard } from "@/presentation/components/templates/seniors/shared/SeniorsUi";
import { ParentChildSwitcher } from "./ParentChildSwitcher";

export type ParentChildOption = {
  id: string;
  name: string;
  className: string;
};

export function ParentChildShell({
  ctx,
  title,
  sessionName,
  children,
  activeChildId,
  childOptions,
  basePath,
}: {
  ctx: SiteContext;
  title: string;
  sessionName: string;
  children: React.ReactNode;
  activeChildId?: string | null;
  childOptions: ParentChildOption[];
  basePath: string;
}) {
  const activeId = activeChildId ?? childOptions[0]?.id;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-[24px] font-bold leading-tight tracking-tight text-[#111827]">
          {title}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <ParentChildSwitcher
            ctx={ctx}
            items={childOptions}
            activeId={activeId}
            basePath={basePath}
          />
          <SeniorsHeaderActions ctx={ctx} role="parent" displayName={sessionName} />
        </div>
      </div>

      {childOptions.length === 0 ? (
        <SeniorsCard className="p-5">
          <p className="font-semibold text-[#111827]">No linked children</p>
          <p className="mt-1 text-sm text-[#6B7280]">
            Ask the school admin to link your account to a student.
          </p>
        </SeniorsCard>
      ) : (
        children
      )}
    </div>
  );
}
