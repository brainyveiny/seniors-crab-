"use client";

import { useSyncExternalStore } from "react";
import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";
import { registerSeniorsCacheReset } from "@/shared/lib/seniors-client-cache-purge";
import { useParams } from "next/navigation";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { FreeformBoard } from "./FreeformBoard";
import { STUDIO_STORAGE_PREFIX } from "./studio-board-storage";

let resetVersion = 0;
const getScope = () => `${resetVersion}:${readSeniorsViewerId()}`;

function subscribeScope(notify: () => void) {
  const unsubscribe = registerSeniorsCacheReset(() => {
    resetVersion++;
    notify();
  });
  window.addEventListener("focus", notify);
  window.addEventListener("pageshow", notify);
  const onStorage = (event: StorageEvent) => {
    if (event.key === "seniors-viewer-reset") {
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const key = sessionStorage.key(i);
          if (key?.startsWith(STUDIO_STORAGE_PREFIX)) sessionStorage.removeItem(key);
        }
      } catch { /* storage unavailable */ }
      resetVersion++;
    }
    notify();
  };
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", notify);
  return () => {
    unsubscribe();
    window.removeEventListener("focus", notify);
    window.removeEventListener("pageshow", notify);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", notify);
  };
}

export function ClassroomStudioPage({ mode = "teacher" }: { mode?: "teacher" | "student" }) {
  const params = useParams();
  const site = useSeniorsSite();
  const tenant = (typeof params.tenant === "string" ? params.tenant : "") || site.tenant || "default";

  const scope = useSyncExternalStore(subscribeScope, getScope, () => "0:");
  const viewer = scope.slice(scope.indexOf(":") + 1);
  return <FreeformBoard key={JSON.stringify([tenant, mode, scope])} initialMode={mode} tenant={tenant} viewer={viewer} />;
}
