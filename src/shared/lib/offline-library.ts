"use client";

export type OfflineMaterialKind = "whiteboard" | "diagram" | "video" | "model3d" | "note";

export type OfflineMaterialItem = {
  id: string;
  tenant: string;
  kind: OfflineMaterialKind;
  title: string;
  subject?: string;
  /** Data URL for images/snapshots, or clean URL for videos, or preset id for 3D */
  payload: string;
  meta?: {
    startSec?: number;
    endSec?: number;
    presetId?: string;
    notes?: string;
  };
  createdAt: string;
};

const DB_NAME = "seniors_offline_library";
const DB_VERSION = 1;
const STORE_NAME = "materials";
const FALLBACK_KEY = "seniors_offline_library_fallback_v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("tenant", "tenant", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function readFallback(tenant: string): OfflineMaterialItem[] {
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineMaterialItem[];
    return Array.isArray(parsed) ? parsed.filter((i) => i.tenant === tenant) : [];
  } catch {
    return [];
  }
}

function writeFallback(items: OfflineMaterialItem[]) {
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(items.slice(0, 80)));
  } catch {
    // Ignore quota errors on localStorage fallback
  }
}

export async function listOfflineMaterials(tenant: string): Promise<OfflineMaterialItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index("tenant");
      const req = idx.getAll(IDBKeyRange.only(tenant));
      req.onsuccess = () => {
        const rows = (req.result as OfflineMaterialItem[]) ?? [];
        rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readFallback(tenant).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function saveOfflineMaterial(
  item: Omit<OfflineMaterialItem, "id" | "createdAt"> & { id?: string },
): Promise<OfflineMaterialItem> {
  const full: OfflineMaterialItem = {
    ...item,
    id: item.id ?? `mat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(full);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = readFallback(item.tenant);
    writeFallback([full, ...existing.filter((x) => x.id !== full.id)]);
  }

  return full;
}

export async function deleteOfflineMaterial(tenant: string, id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = readFallback(tenant);
    writeFallback(existing.filter((x) => x.id !== id));
  }
}
