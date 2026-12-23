"use client";

import type { SeniorsStudentTimetableData } from "@/domain/seniors/types";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { StudentClassesPage } from "@/presentation/components/templates/seniors/student/StudentClassesPage";

export function StudentClassesRouteClient({ data }: { data: SeniorsStudentTimetableData }) {
  const ctx = useSeniorsSite();
  return <StudentClassesPage ctx={ctx} data={data} />;
}
