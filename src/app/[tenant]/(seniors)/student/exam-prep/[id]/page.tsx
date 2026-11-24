export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { loadStudentExamBriefData } from "@/application/seniors/student-server";
import { StudentExamBriefPage } from "@/presentation/components/templates/seniors/student/StudentExamBriefPage";

export default async function StudentExamBriefRoute({
  params,
}: {
  params: Promise<{ tenant: string; id: string }>;
}) {
  const { tenant, id } = await params;
  const brief = await loadStudentExamBriefData(tenant, id);
  if (!brief) notFound();
  return <StudentExamBriefPage brief={brief} />;
}
