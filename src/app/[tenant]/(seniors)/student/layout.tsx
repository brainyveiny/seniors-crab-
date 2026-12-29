import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
import { requireStudent } from "@/application/seniors/student-server";
import { isStudentDemoPreview } from "@/application/seniors/student-demo-preview";
import { SeniorsPortalLayout } from "@/presentation/components/templates/seniors/shared/SeniorsPortalLayout";
import { StudentDemoPreviewProvider } from "@/presentation/components/templates/seniors/student/StudentDemoPreviewContext";

export const dynamic = "force-dynamic";

export default async function StudentPortalLayout({ children, params }: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const { session } = await requireStudent(tenant);
  const preview = isStudentDemoPreview(tenant, session);
  return <StudentDemoPreviewProvider enabled={preview}><SeniorsPortalLayout role="student" messagesEnabled={messagesReleaseEnabled() || preview}>{children}</SeniorsPortalLayout></StudentDemoPreviewProvider>;
}
