"use client";

export const dynamic = "force-dynamic";

import { useParams } from "next/navigation";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  SeniorsPortalLoadingGate,
  useSeniorsCachedJson,
} from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import { StudentPreviousPaperDetailPage } from "@/presentation/components/templates/seniors/student/StudentPreviousPaperDetailPage";
import type { StudentPreviousPaperDetail } from "@/domain/seniors/types";

type PaperDetailPayload = { paper: StudentPreviousPaperDetail };

export default function StudentPaperDetailRoute() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant =
    (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;
  const contentId =
    typeof params.contentId === "string" ? params.contentId : "";
  const url =
    tenant && contentId
      ? `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/papers?contentId=${encodeURIComponent(contentId)}`
      : null;
  const { data, loading, error } = useSeniorsCachedJson<PaperDetailPayload>(url);
  const backHref = site.sitePath("student/papers");

  return (
    <SeniorsPortalLoadingGate loading={loading} hasData={Boolean(data?.paper)} error={error}>
      {data?.paper ? (
        <StudentPreviousPaperDetailPage paper={data.paper} backHref={backHref} />
      ) : null}
    </SeniorsPortalLoadingGate>
  );
}
