import { requireSchoolAdmin } from "@/application/seniors/role-server";
import { SeniorsPortalLayout } from "@/presentation/components/templates/seniors/shared/SeniorsPortalLayout";

export const dynamic = "force-dynamic";

export default async function SchoolAdminPortalLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  await requireSchoolAdmin(tenant);
  return (
    <SeniorsPortalLayout role="school-admin">{children}</SeniorsPortalLayout>
  );
}
