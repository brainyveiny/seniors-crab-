import { loadStudentTimetableData } from "@/application/seniors/student-server";
import { StudentClassesRouteClient } from "./RouteClient";

export const dynamic = "force-dynamic";

export default async function StudentClassesRoute({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const data = await loadStudentTimetableData(tenant);
  return <StudentClassesRouteClient data={data} />;
}
