import { loadStudentTimetableData } from "@/application/seniors/student-server";
import { StudentTimetableRouteClient } from "./RouteClient";

export const dynamic = "force-dynamic";

export default async function StudentTimetableRoute({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const data = await loadStudentTimetableData(tenant);
  return <StudentTimetableRouteClient data={data} />;
}
