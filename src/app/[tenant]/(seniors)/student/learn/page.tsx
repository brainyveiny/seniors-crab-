export const dynamic = "force-dynamic";

import { Suspense } from "react";
import { loadStudentLearnData } from "@/application/seniors/student-server";
import { StudentLearnClient } from "@/presentation/components/templates/seniors/SeniorsRouteClients";
import { SeniorsContentSkeleton } from "@/presentation/components/templates/seniors/shared/SeniorsContentSkeleton";

export default async function StudentLearnPage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const { subjects, student } = await loadStudentLearnData(tenant);

  return (
    <Suspense fallback={<SeniorsContentSkeleton label="Opening Learn." />}>
      <StudentLearnClient subjects={subjects} student={student} />
    </Suspense>
  );
}
