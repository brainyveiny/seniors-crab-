import { requireStudent } from "@/application/seniors/student-server";
import { LiveClassRouteClient } from "./RouteClient";

export const dynamic = "force-dynamic";

function firstParam(val: string | string[] | undefined): string | undefined {
  if (typeof val === "string") return val.trim() || undefined;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0].trim() || undefined;
  return undefined;
}

export default async function StudentLiveClassRoute({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenant } = await params;
  await requireStudent(tenant);
  const sp = await searchParams;

  return (
    <LiveClassRouteClient
      initial={{
        periodId: firstParam(sp.periodId),
        subject: firstParam(sp.subject) ?? "Science",
        teacher: firstParam(sp.teacher),
        room: firstParam(sp.room),
        startTime: firstParam(sp.start),
        endTime: firstParam(sp.end),
        initialVideoUrl: firstParam(sp.video),
      }}
    />
  );
}
