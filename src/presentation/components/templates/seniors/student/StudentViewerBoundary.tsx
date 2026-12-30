"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";

/**
 * An open tab can outlive its authenticated server-rendered document.
 * Compare the opaque viewer scope, not the auth token or user identity.
 * A document reload always lets the server perform authorization again.
 */
export function StudentViewerBoundary({
  viewerId,
  cookieName,
  children,
}: {
  viewerId: string;
  cookieName?: string;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    let invalidated = false;

    function checkViewer() {
      if (invalidated || readSeniorsViewerId(cookieName) === viewerId) return;
      invalidated = true;
      // Remove stale private information immediately, even while offline or
      // while the next server-authorized document is loading.
      if (content.current) content.current.style.display = "none";
      window.location.reload();
    }

    function onStorage(event: StorageEvent) {
      if (event.key === "seniors-viewer-reset" || event.key === null) checkViewer();
    }

    checkViewer();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", checkViewer);
    window.addEventListener("pageshow", checkViewer);
    document.addEventListener("visibilitychange", checkViewer);
    // A browser may deny localStorage events. Check only a visible document;
    // this does not issue any network requests when the viewer is unchanged.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") checkViewer();
    }, 2000);

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", checkViewer);
      window.removeEventListener("pageshow", checkViewer);
      document.removeEventListener("visibilitychange", checkViewer);
      window.clearInterval(timer);
    };
  }, [viewerId, cookieName]);

  return <div ref={content} style={{ display: "contents" }}>{children}</div>;
}
