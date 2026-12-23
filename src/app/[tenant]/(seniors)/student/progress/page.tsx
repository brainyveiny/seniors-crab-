export const dynamic = "force-dynamic";

import { loadStudentProgressData } from "@/application/seniors/student-server";
import { StudentProgressClient } from "@/presentation/components/templates/seniors/SeniorsRouteClients";

export default async function StudentProgressPage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const { subjects, report } = await loadStudentProgressData(tenant);

  return <StudentProgressClient subjects={subjects} report={report} />;
}
