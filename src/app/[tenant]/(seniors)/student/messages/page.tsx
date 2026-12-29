import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
import { notFound } from "next/navigation";
import { requireStudent } from "@/application/seniors/student-server";
import { isStudentDemoPreview } from "@/application/seniors/student-demo-preview";
import { SeniorsMessagesClient } from "@/presentation/components/templates/seniors/messages/SeniorsMessagesClient";
import { SeniorsMessagesPreview } from "@/presentation/components/templates/seniors/messages/SeniorsMessagesPreview";

export const dynamic = "force-dynamic";

export default async function MessagesPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const enabled = messagesReleaseEnabled();
  if (!enabled && tenant !== "riverside-demo") notFound();
  const { session } = await requireStudent(tenant);
  if (!enabled) {
    if (!isStudentDemoPreview(tenant, session)) notFound();
    return <SeniorsMessagesPreview />;
  }
  return <SeniorsMessagesClient tenant={tenant} role="student" actorId={session.userId} />;
}
