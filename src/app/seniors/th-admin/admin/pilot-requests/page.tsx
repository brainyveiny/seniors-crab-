import { requireSuperAdminPage } from "@/infrastructure/auth/super-admin-guard";
import { listPilotRequests } from "@/infrastructure/seniors/seniors-pilot-requests";
import { SeniorsProductAdminShell } from "@/presentation/components/templates/seniors/admin/SeniorsProductAdminShell";
import { SuperAdminPilotRequests } from "@/presentation/components/templates/seniors/admin/SuperAdminPilotRequests";

export const dynamic = "force-dynamic";

export default async function SeniorsProductAdminPilotRequestsPage() {
  await requireSuperAdminPage();
  const { setUp, requests } = await listPilotRequests();
  return (
    <SeniorsProductAdminShell title="Pilot requests">
      <SuperAdminPilotRequests initialRequests={requests} setUp={setUp} />
    </SeniorsProductAdminShell>
  );
}
