"use client";

import { registerSeniorsCacheReset } from "@/shared/lib/seniors-client-cache-purge";
import { readSeniorsViewerId } from "@/shared/lib/seniors-viewer";

export type EncryptedMaterialPack = { id: string; iv: string; ciphertext: string };
type CacheRecord = EncryptedMaterialPack & { scope: string; cacheKey: string; savedAt: number };
const DB = "seniors-scheduled-ciphertext-v1";
const STORE = "packs";
let resetGeneration = 0;

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "cacheKey" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}
function key(scope: string, tenant: string, topic: string, id: string) { return JSON.stringify([scope, tenant, topic, id]); }
function validPack(pack: unknown, id: string): pack is EncryptedMaterialPack {
  const p = pack as EncryptedMaterialPack;
  return !!p && p.id === id && typeof p.iv === "string" && p.iv.length === 16 &&
    typeof p.ciphertext === "string" && p.ciphertext.length <= 2800000 &&
    p.ciphertext.length >= 24;
}
async function clear() {
  resetGeneration++;
  try { const db = await open(); const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).clear(); await done(tx); db.close(); }
  catch { /* ciphertext only; a new viewer cannot retrieve a previous scope */ }
}
if (typeof window !== "undefined") registerSeniorsCacheReset(() => { void clear(); });

async function readPack(scope: string, tenant: string, topic: string, id: string) {
  try {
    const db = await open();
    try {
      const tx = db.transaction(STORE, "readonly");
      const record = await new Promise<CacheRecord | undefined>((resolve, reject) => {
        const req = tx.objectStore(STORE).get(key(scope, tenant, topic, id));
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
      });
      return record && validPack(record, id) && record.savedAt > Date.now() - 8 * 86400000 ? record : null;
    } finally { db.close(); }
  } catch { return null; }
}
async function savePack(scope: string, tenant: string, topic: string, pack: EncryptedMaterialPack, generation: number) {
  try {
    const db = await open();
    try {
      if (generation !== resetGeneration || readSeniorsViewerId() !== scope) return false;
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const currentKey = key(scope, tenant, topic, pack.id);
      const retained: Array<{ cacheKey: string; savedAt: number }> = [];
      const records = store.openCursor();
      records.onsuccess = () => {
        const cursor = records.result;
        if (!cursor) {
          // Keep no more than 16 encrypted packs (~43 MiB encoded worst-case).
          retained.sort((a, b) => b.savedAt - a.savedAt);
          for (const stale of retained.slice(15)) store.delete(stale.cacheKey);
          store.put({ ...pack, scope, cacheKey: currentKey, savedAt: Date.now() });
          return;
        }
        const existing = cursor.value as CacheRecord;
        if (existing.scope !== scope || existing.savedAt < Date.now() - 8 * 86400000) cursor.delete();
        else if (existing.cacheKey !== currentKey) retained.push({ cacheKey: existing.cacheKey, savedAt: existing.savedAt });
        cursor.continue();
      };
      await done(tx);
      return true;
    } finally { db.close(); }
  } catch { return false; }
}
function endpoint(tenant: string, topic: string, id: string, action: "pack" | "unlock") {
  return `/api/tenants/${encodeURIComponent(tenant)}/seniors/student/scheduled-materials?${new URLSearchParams({ topicId: topic, id, action })}`;
}
async function getPack(tenant: string, topic: string, id: string) {
  const scope = readSeniorsViewerId();
  const generation = resetGeneration;
  if (!scope) throw new Error("Sign in to access this material.");
  const cached = await readPack(scope, tenant, topic, id);
  if (cached && generation === resetGeneration && readSeniorsViewerId() === scope) return { pack: cached, stored: true, generation, scope };
  const res = await fetch(endpoint(tenant, topic, id, "pack"), { cache: "no-store" });
  if (!res.ok) throw new Error("Material is not available to download yet.");
  const pack: unknown = await res.json();
  if (!validPack(pack, id) || readSeniorsViewerId() !== scope || generation !== resetGeneration) throw new Error("Material or sign-in changed.");
  const stored = await savePack(scope, tenant, topic, pack, generation);
  return { pack, stored, scope, generation };
}
/** Download only authenticated ciphertext; never persist a key or a plaintext PDF. */
export async function prefetchScheduledMaterial(tenant: string, topic: string, id: string) {
  return (await getPack(tenant, topic, id)).stored;
}

function bytes(encoded: string) { return Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)); }
/** Requires one fresh ONLINE authorization; once received, local decrypt needs no network. */
export async function downloadScheduledMaterial(tenant: string, topic: string, id: string) {
  const { pack, scope, generation } = await getPack(tenant, topic, id);
  const response = await fetch(endpoint(tenant, topic, id, "unlock"), { cache: "no-store" })
    .catch(() => { throw new Error("Connect briefly to unlock this material."); });
  if (!response.ok) throw new Error("Connect at the release time to unlock this material.");
  const token = await response.json() as { id: string; key: string; fileName: string };
  if (token.id !== id || readSeniorsViewerId() !== scope || generation !== resetGeneration || typeof token.key !== "string" || token.key.length !== 44) throw new Error("Material or sign-in changed.");
  const key = await crypto.subtle.importKey("raw", bytes(token.key), "AES-GCM", false, ["decrypt"]);
  const buffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(pack.iv), additionalData: new TextEncoder().encode(id), tagLength: 128 }, key, bytes(pack.ciphertext));
  if (readSeniorsViewerId() !== scope || generation !== resetGeneration) throw new Error("Sign-in changed.");
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }));
  return { url, fileName: token.fileName === "lesson-note.pdf" ? "lesson-note.pdf" : "question-paper.pdf" };
}
