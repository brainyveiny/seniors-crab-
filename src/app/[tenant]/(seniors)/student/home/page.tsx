export const dynamic = "force-dynamic";

import { loadStudentHomeEssentialsData } from "@/application/seniors/student-server";
import { StudentHomeClient } from "@/presentation/components/templates/seniors/SeniorsRouteClients";

export default async function StudentHomePage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const { data } = await loadStudentHomeEssentialsData(tenant);
  return <StudentHomeClient data={data} renderedAt={Date.now()} />;
}
