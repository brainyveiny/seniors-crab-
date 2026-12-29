import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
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
  return <SeniorsPortalLayout role="teacher" messagesEnabled={messagesReleaseEnabled()}>{children}</SeniorsPortalLayout>;
}
