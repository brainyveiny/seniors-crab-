"use client";

export const dynamic = "force-dynamic";

import { useParams } from "next/navigation";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  SeniorsPortalLoadingGate,
  useSeniorsCachedJson,
} from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import { StudentPreviousPapersPage } from "@/presentation/components/templates/seniors/student/StudentPreviousPapersPage";
import type { StudentPreviousPapersData } from "@/domain/seniors/types";

type PapersPayload = { data: StudentPreviousPapersData };

export default function StudentPapersRoute() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant =
    (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;
  const url = tenant
    ? `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/papers`
    : null;
  const { data, loading, error } = useSeniorsCachedJson<PapersPayload>(url);

  return (
    <SeniorsPortalLoadingGate loading={loading} hasData={Boolean(data?.data)} error={error}>
      {data?.data ? <StudentPreviousPapersPage data={data.data} /> : null}
    </SeniorsPortalLoadingGate>
  );
}
