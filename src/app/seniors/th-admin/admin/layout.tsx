import { cookies } from "next/headers";
import { SENIORS_CONTROL_VIEWER_COOKIE } from "@/shared/lib/seniors-viewer";
import { StudentViewerBoundary } from "@/presentation/components/templates/seniors/student/StudentViewerBoundary";

export const dynamic = "force-dynamic";

export default async function ControlViewerLayout({ children }: { children: React.ReactNode }) {
  const viewerId = (await cookies()).get(SENIORS_CONTROL_VIEWER_COOKIE)?.value ?? "";
  // Each enclosed page retains its server-side requireSuperAdminPage guard.
  return <StudentViewerBoundary viewerId={viewerId} cookieName={SENIORS_CONTROL_VIEWER_COOKIE}>{children}</StudentViewerBoundary>;
}
