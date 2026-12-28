import { requireTeacher } from "@/application/seniors/role-server";
import { SeniorsPortalLayout } from "@/presentation/components/templates/seniors/shared/SeniorsPortalLayout";

export const dynamic = "force-dynamic";

export default async function TeacherPortalLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  await requireTeacher(tenant);
  return <SeniorsPortalLayout role="teacher" messagesEnabled={process.env.SENIORS_MESSAGES_RELEASE_APPROVED==="1" && process.env.SENIORS_MESSAGES_POLICY_ENABLED==="1" && process.env.SENIORS_MATRIX_GATEWAY_ENABLED==="1"}>{children}</SeniorsPortalLayout>;
}
