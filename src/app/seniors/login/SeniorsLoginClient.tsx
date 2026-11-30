"use client";

import { useRouter } from "next/navigation";
import { SeniorsAuthDrawer } from "@/presentation/components/templates/seniors/SeniorsAuthDrawer";
import { SeniorsProvisionedNotice } from "@/presentation/components/templates/seniors/SeniorsProvisionedNotice";

export function SeniorsLoginClient({ showProvisionedNotice }: { showProvisionedNotice: boolean }) {
  const router = useRouter();

  return (
    <>
      {showProvisionedNotice ? <SeniorsProvisionedNotice /> : null}
      <SeniorsAuthDrawer
        open
        presentation="page"
        onClose={() => router.push("/seniors")}
        mode="login"
        platformMode
      />
    </>
  );
}
