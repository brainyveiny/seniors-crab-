"use client";

import { useParams } from "next/navigation";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import {
  SeniorsPortalLoadingGate,
  useSeniorsCachedJson,
} from "@/presentation/components/templates/seniors/shared/useSeniorsCachedJson";
import { SchoolAdminCurriculumPanel } from "@/presentation/components/templates/seniors/school-admin/SchoolAdminCurriculumPanel";
import type { CurriculumAdminData } from "@/infrastructure/seniors/seniors-curriculum-admin";

export default function SchoolAdminCurriculumPage() {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant;
  const url = tenant
    ? `/api/tenants/${encodeURIComponent(tenant)}/seniors/school-admin/curriculum`
    : null;
  const { data, loading, error } = useSeniorsCachedJson<CurriculumAdminData>(url);

  return (
    <SeniorsPortalLoadingGate loading={loading} hasData={Boolean(data)} error={error}>
      {data ? <SchoolAdminCurriculumPanel data={data} /> : null}
    </SeniorsPortalLoadingGate>
  );
}
