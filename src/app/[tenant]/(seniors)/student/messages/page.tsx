import { messagesReleaseEnabled } from "@/infrastructure/seniors/seniors-messages-release";
import {notFound} from "next/navigation";
import {requireStudent} from "@/application/seniors/student-server";
import {SeniorsMessagesClient} from "@/presentation/components/templates/seniors/messages/SeniorsMessagesClient";
export const dynamic="force-dynamic";
export default async function MessagesPage({params}:{params:Promise<{tenant:string}>}){
  // Independent release gate. Never expose unfinished enrollment or cryptography
  // merely because the DB policy is enabled.
  if(!messagesReleaseEnabled()) notFound();
  const {tenant}=await params;
  const {session}=await requireStudent(tenant);
  return <SeniorsMessagesClient tenant={tenant} role="student" actorId={session.userId}/>;
}
