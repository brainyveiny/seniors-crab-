"use client";

import { useParams } from "next/navigation";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { FreeformBoard } from "./FreeformBoard";

export function ClassroomStudioPage({ mode = "teacher" }: { mode?: "teacher" | "student" }) {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant || "default";

  return <FreeformBoard initialMode={mode} tenant={tenant} />;
}
