import { getPrismaClient, isDatabaseConfigured } from "@/infrastructure/database/prisma";

export class SessionRevocationStoreError extends Error {
  constructor(message = "Session version store is unavailable") {
    super(message);
    this.name = "SessionRevocationStoreError";
  }
}

export type SessionVersionClient = Pick<
  ReturnType<typeof getPrismaClient>,
  "seniorsSessionVersion"
>;

export function userSessionSubjectKey(userId: string): string {
  return `user:${userId}`;
}

export function superAdminSessionSubjectKey(adminId: string): string {
  return `super:${adminId}`;
}

function resolveClient(txClient?: SessionVersionClient): SessionVersionClient {
  if (txClient) return txClient;
  if (!isDatabaseConfigured()) {
    throw new SessionRevocationStoreError("Database not configured");
  }
  return getPrismaClient();
}

/**
 * Read the current server-side session tokenVersion for a subject.
 * Fails closed (`SessionRevocationStoreError`) if DB or `SeniorsSessionVersion`
 * cannot be queried.
 */
export async function getSessionVersion(
  subjectKey: string,
  txClient?: SessionVersionClient,
): Promise<number> {
  const client = resolveClient(txClient);
  try {
    const row = await client.seniorsSessionVersion.findUnique({
      where: { subjectKey },
      select: { version: true },
    });
    return row?.version ?? 1;
  } catch (error) {
    throw new SessionRevocationStoreError(
      error instanceof Error ? error.message : "Failed to read session version",
    );
  }
}

export function getUserSessionVersion(
  userId: string,
  txClient?: SessionVersionClient,
): Promise<number> {
  return getSessionVersion(userSessionSubjectKey(userId), txClient);
}

export function getSuperAdminSessionVersion(
  adminId: string,
  txClient?: SessionVersionClient,
): Promise<number> {
  return getSessionVersion(superAdminSessionSubjectKey(adminId), txClient);
}

/**
 * Atomically increment a subject's session tokenVersion, invalidating all
 * previously issued JWT sessions for that account immediately.
 * Accepts an optional Prisma transaction client so password updates and
 * epoch bumps commit atomically together.
 */
export async function bumpSessionVersion(
  subjectKey: string,
  txClient?: SessionVersionClient,
): Promise<number> {
  const client = resolveClient(txClient);
  try {
    const row = await client.seniorsSessionVersion.upsert({
      where: { subjectKey },
      create: { subjectKey, version: 2 },
      update: { version: { increment: 1 } },
      select: { version: true },
    });
    return row.version;
  } catch (error) {
    throw new SessionRevocationStoreError(
      error instanceof Error ? error.message : "Failed to bump session version",
    );
  }
}

export function bumpUserSessionVersion(
  userId: string,
  txClient?: SessionVersionClient,
): Promise<number> {
  return bumpSessionVersion(userSessionSubjectKey(userId), txClient);
}

export async function bumpUsersSessionVersion(
  userIds: string[],
  txClient?: SessionVersionClient,
): Promise<void> {
  const unique = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))];
  for (const id of unique) {
    await bumpUserSessionVersion(id, txClient);
  }
}

export function bumpSuperAdminSessionVersion(
  adminId: string,
  txClient?: SessionVersionClient,
): Promise<number> {
  return bumpSessionVersion(superAdminSessionSubjectKey(adminId), txClient);
}
