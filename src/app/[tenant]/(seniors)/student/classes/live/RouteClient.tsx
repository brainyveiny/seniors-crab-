"use client";

import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  LiveClassRoom,
  type LiveClassInitialMeta,
} from "@/presentation/components/templates/seniors/student/LiveClassRoom";

export function LiveClassRouteClient({ initial }: { initial: LiveClassInitialMeta }) {
  const ctx = useSeniorsSite();
  return <LiveClassRoom ctx={ctx} initial={initial} />;
}
