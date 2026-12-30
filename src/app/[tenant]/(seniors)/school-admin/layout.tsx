import { cookies } from "next/headers";
import { SENIORS_VIEWER_COOKIE } from "@/shared/lib/seniors-viewer";
import { StudentViewerBoundary } from "@/presentation/components/templates/seniors/student/StudentViewerBoundary";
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
  const viewerId = (await cookies()).get(SENIORS_VIEWER_COOKIE)?.value ?? "";
  return (
    <StudentViewerBoundary viewerId={viewerId}><SeniorsPortalLayout role="school-admin">{children}</SeniorsPortalLayout></StudentViewerBoundary>
  );
}
