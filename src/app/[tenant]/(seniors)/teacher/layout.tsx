import { cookies } from "next/headers";
import { SENIORS_VIEWER_COOKIE } from "@/shared/lib/seniors-viewer";
import { StudentViewerBoundary } from "@/presentation/components/templates/seniors/student/StudentViewerBoundary";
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
  const viewerId = (await cookies()).get(SENIORS_VIEWER_COOKIE)?.value ?? "";
  return <StudentViewerBoundary viewerId={viewerId}><SeniorsPortalLayout role="teacher" messagesEnabled={messagesReleaseEnabled()}>{children}</SeniorsPortalLayout></StudentViewerBoundary>;
}
