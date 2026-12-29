import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
import { requireStudent } from "@/application/seniors/student-server";
import { SeniorsPortalLayout } from "@/presentation/components/templates/seniors/shared/SeniorsPortalLayout";

export const dynamic = "force-dynamic";

export default async function StudentPortalLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  await requireStudent(tenant);
  return <SeniorsPortalLayout role="student" messagesEnabled={messagesReleaseEnabled()}>{children}</SeniorsPortalLayout>;
}
