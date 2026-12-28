import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";

export const STUDIO_STORAGE_PREFIX = "seniors-freeform-v4:";

function key(tenant: string, role: string, viewer: string): string | null {
  // Never restore a board without the current authenticated viewer. Older v3
  // school-wide boards have no owner metadata and cannot be migrated safely.
  return viewer && viewer === readSeniorsViewerId()
    ? STUDIO_STORAGE_PREFIX + JSON.stringify([tenant, role, viewer])
    : null;
}

export function readStudioBoard(tenant: string, role: string, viewer: string): string | null {
  const storageKey = key(tenant, role, viewer);
  return storageKey ? sessionStorage.getItem(storageKey) : null;
}

export function writeStudioBoard(tenant: string, role: string, viewer: string, value: string): void {
  const storageKey = key(tenant, role, viewer);
  if (storageKey) sessionStorage.setItem(storageKey, value);
}
