import {notFound} from "next/navigation";
import {requireTeacher} from "@/application/seniors/role-server";
import {SeniorsMessagesClient} from "@/presentation/components/templates/seniors/messages/SeniorsMessagesClient";
export const dynamic="force-dynamic";
export default async function MessagesPage({params}:{params:Promise<{tenant:string}>}){
  // Independent release gate. Never expose unfinished enrollment or cryptography
  // merely because the DB policy is enabled.
  if(process.env.SENIORS_MESSAGES_RELEASE_APPROVED!=="1" || process.env.SENIORS_MESSAGES_POLICY_ENABLED!=="1" || process.env.SENIORS_MATRIX_GATEWAY_ENABLED!=="1") notFound();
  const {tenant}=await params;
  const {session}=await requireTeacher(tenant);
  return <SeniorsMessagesClient tenant={tenant} role="teacher" actorId={session.userId}/>;
}
