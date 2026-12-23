"use client";

import type { SeniorsStudentTimetableData } from "@/domain/seniors/types";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { StudentTimetablePage } from "@/presentation/components/templates/seniors/student/StudentTimetablePage";

export function StudentTimetableRouteClient({ data }: { data: SeniorsStudentTimetableData }) {
  const ctx = useSeniorsSite();
  return <StudentTimetablePage ctx={ctx} data={data} />;
}
