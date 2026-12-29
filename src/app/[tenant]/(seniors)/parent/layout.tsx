import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
import { requireParent } from "@/application/seniors/role-server";
import { SeniorsPortalLayout } from "@/presentation/components/templates/seniors/shared/SeniorsPortalLayout";

export const dynamic = "force-dynamic";

export default async function ParentPortalLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  await requireParent(tenant);
  return <SeniorsPortalLayout role="parent" messagesEnabled={messagesReleaseEnabled()}>{children}</SeniorsPortalLayout>;
}
