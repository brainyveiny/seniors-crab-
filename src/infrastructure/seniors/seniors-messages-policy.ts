import { getPrismaClient } from "@/infrastructure/database/prisma";
import type { Prisma } from "@prisma/client";
import { messagesReleaseEnabled } from "./seniors-messages-release";

type Query = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export type MessageActor = { tenantId: string; userId: string; role: "student" | "teacher" | "parent" };
export type Contact = { id: string; name: string; role: MessageActor["role"] };
export type RoomBinding = { roomId: string; peerId: string; blocked: boolean; blockedAt?: Date | null };

// This is a prerequisite authorization gate, NOT a Matrix transport.
// Do not enable until the authenticated Matrix gateway and its direct-access
// deny/revocation/sync filtering tests are independently approved.
export function messagesPolicyEnabled(): boolean {
  return messagesReleaseEnabled();
}
export async function mayContact(actor: MessageActor, peerId: string, db: Query = getPrismaClient()) {
  const rows = await db.$queryRaw<Array<{ allowed: boolean }>>`
    SELECT public.seniors_message_pair_allowed(${actor.tenantId}, ${actor.userId}, ${peerId}) AND EXISTS (
      SELECT 1 FROM public."PlatformUser" WHERE "tenantId"=${actor.tenantId} AND "id"=${actor.userId} AND "userType"=${actor.role}
    ) AS allowed`;
  return rows[0]?.allowed === true;
}
export async function listContacts(actor: MessageActor, search: string, db: Query = getPrismaClient()): Promise<Contact[]> {
  if (search.length > 100) return [];
  // Literal search, not SQL LIKE wildcard expansion; no email/phone exposure.
  return db.$queryRaw<Contact[]>`
    SELECT u."id", u."fullName" AS name, u."userType" AS role
    FROM public."PlatformUser" u
    WHERE u."tenantId"=${actor.tenantId}
      AND char_length(${search}) >= 2
      AND (position(lower(${search}) in lower(u."fullName")) > 0 OR position(lower(${search}) in lower(u."id")) > 0)
      AND public.seniors_message_pair_allowed(${actor.tenantId}, ${actor.userId}, u."id")
      AND EXISTS (SELECT 1 FROM public."PlatformUser" me WHERE me."id"=${actor.userId} AND me."tenantId"=${actor.tenantId} AND me."userType"=${actor.role})
    ORDER BY u."fullName",u."id" LIMIT 30`;
}
export async function mayShareTopic(actor: MessageActor, peerId: string, topicId: string, db: Query = getPrismaClient()) {
  const rows = await db.$queryRaw<Array<{ allowed: boolean }>>`
    SELECT public.seniors_message_pair_allowed(${actor.tenantId},${actor.userId},${peerId})
      AND public.seniors_message_topic_allowed(${actor.tenantId},${actor.userId},${topicId})
      AND public.seniors_message_topic_allowed(${actor.tenantId},${peerId},${topicId})
      AND EXISTS (SELECT 1 FROM public."PlatformUser" WHERE "tenantId"=${actor.tenantId} AND "id"=${actor.userId} AND "userType"=${actor.role})
      AND NOT EXISTS (SELECT 1 FROM public."SeniorsMessageBlock" WHERE "tenantId"=${actor.tenantId} AND (("actorId"=${actor.userId} AND "peerId"=${peerId}) OR ("actorId"=${peerId} AND "peerId"=${actor.userId}))) AS allowed`;
  return rows[0]?.allowed === true;
}
// The gateway calls this for every room operation (including /sync filtering).
// Membership is never inferred from a client's Matrix room ID.
export async function getAuthorizedRoom(actor: MessageActor, roomId: string, db: Query = getPrismaClient()): Promise<RoomBinding | null> {
  const rows = await db.$queryRaw<RoomBinding[]>`
    SELECT q."roomId", q.peer AS "peerId", EXISTS (
      SELECT 1 FROM public."SeniorsMessageBlock" b WHERE b."tenantId"=${actor.tenantId} AND ((b."actorId"=${actor.userId} AND b."peerId"=q.peer) OR (b."actorId"=q.peer AND b."peerId"=${actor.userId}))) AS blocked, (SELECT min(b."createdAt") FROM public."SeniorsMessageBlock" b WHERE b."tenantId"=${actor.tenantId} AND ((b."actorId"=${actor.userId} AND b."peerId"=q.peer) OR (b."actorId"=q.peer AND b."peerId"=${actor.userId}))) AS "blockedAt"
    FROM (SELECT r."roomId", CASE WHEN r."memberA"=${actor.userId} THEN r."memberB" ELSE r."memberA" END AS peer
      FROM public."SeniorsMessageRoom" r WHERE r."tenantId"=${actor.tenantId} AND r."roomId"=${roomId}
      AND (r."memberA"=${actor.userId} OR r."memberB"=${actor.userId})) q
    WHERE public.seniors_message_pair_allowed(${actor.tenantId},${actor.userId},q.peer)
      AND EXISTS (SELECT 1 FROM public."PlatformUser" WHERE "tenantId"=${actor.tenantId} AND "id"=${actor.userId} AND "userType"=${actor.role})`;
  return rows[0] ?? null;
}
// Trusted provisioning service only; no public endpoint for binding Matrix IDs.
// The provider must verify exact membership and encryption before invoking this.
export async function bindProvisionedRoom(actor: MessageActor, peerId: string, roomId: string, db: Query = getPrismaClient()) {
  if (!/^![^\s]{1,253}$/.test(roomId)) return false;
  const existing = await db.$queryRaw<Array<{ roomId: string }>>`
    INSERT INTO public."SeniorsMessageRoom" ("tenantId","memberA","memberB","roomId")
    SELECT ${actor.tenantId}, least(${actor.userId}::text,${peerId}::text), greatest(${actor.userId}::text,${peerId}::text), ${roomId}
    WHERE public.seniors_message_pair_allowed(${actor.tenantId},${actor.userId},${peerId})
      AND EXISTS (SELECT 1 FROM public."PlatformUser" WHERE "tenantId"=${actor.tenantId} AND "id"=${actor.userId} AND "userType"=${actor.role})
      AND NOT EXISTS (SELECT 1 FROM public."SeniorsMessageBlock" WHERE "tenantId"=${actor.tenantId} AND (("actorId"=${actor.userId} AND "peerId"=${peerId}) OR ("actorId"=${peerId} AND "peerId"=${actor.userId})))
    ON CONFLICT ("tenantId","memberA","memberB") DO NOTHING RETURNING "roomId"`;
  if(existing.length) return true;
  const registered=await getAuthorizedRoom(actor,roomId,db);
  return registered?.peerId===peerId && !registered.blocked;
}
export async function setOwnBlock(actor: MessageActor, peerId: string, block: boolean): Promise<boolean> {
  return getPrismaClient().$transaction(async db => {
    if (!await mayContact(actor,peerId,db)) return false;
    if (block) await db.$executeRaw`INSERT INTO public."SeniorsMessageBlock" ("tenantId","actorId","peerId") VALUES (${actor.tenantId},${actor.userId},${peerId}) ON CONFLICT DO NOTHING`;
    else await db.$executeRaw`DELETE FROM public."SeniorsMessageBlock" WHERE "tenantId"=${actor.tenantId} AND "actorId"=${actor.userId} AND "peerId"=${peerId}`;
    return true;
  }, { isolationLevel: "Serializable" });
}
// Only returns a currently authorized server-side room binding.
export async function getRoomForPeer(actor: MessageActor, peerId: string, db: Query = getPrismaClient()): Promise<RoomBinding | null> {
  const rows = await db.$queryRaw<Array<{ roomId: string }>>`SELECT "roomId" FROM public."SeniorsMessageRoom"
    WHERE "tenantId"=${actor.tenantId} AND "memberA"=least(${actor.userId}::text,${peerId}::text) AND "memberB"=greatest(${actor.userId}::text,${peerId}::text)`;
  return rows[0] ? getAuthorizedRoom(actor,rows[0].roomId,db) : null;
}
export async function recentAuthorizedRooms(actor: MessageActor, afterRoomId: string, db:Query=getPrismaClient()) {
  return db.$queryRaw<Array<{roomId:string;peerId:string;name:string;role:MessageActor["role"];blocked:boolean}>>`
    SELECT q."roomId",q.peer AS "peerId",u."fullName" AS name,u."userType" AS role, EXISTS (
      SELECT 1 FROM public."SeniorsMessageBlock" b WHERE b."tenantId"=${actor.tenantId} AND ((b."actorId"=${actor.userId} AND b."peerId"=q.peer) OR (b."actorId"=q.peer AND b."peerId"=${actor.userId}))) AS blocked
    FROM (SELECT r."roomId",CASE WHEN r."memberA"=${actor.userId} THEN r."memberB" ELSE r."memberA" END AS peer FROM public."SeniorsMessageRoom" r
      WHERE r."tenantId"=${actor.tenantId} AND (r."memberA"=${actor.userId} OR r."memberB"=${actor.userId}) AND r."roomId" > ${afterRoomId}) q
    JOIN public."PlatformUser" u ON u."id"=q.peer AND u."tenantId"=${actor.tenantId}
    WHERE public.seniors_message_pair_allowed(${actor.tenantId},${actor.userId},q.peer)
      AND EXISTS(SELECT 1 FROM public."PlatformUser" WHERE "tenantId"=${actor.tenantId} AND "id"=${actor.userId} AND "userType"=${actor.role})
    ORDER BY q."roomId" LIMIT 30`;
}
export async function authorizedTopicHref(actor:MessageActor,topicId:string,tenantSlug:string,db:Query=getPrismaClient()){
  if(actor.role!=="student")return null; // teacher/parent route not assumed
  const rows=await db.$queryRaw<Array<{slug:string}>>`SELECT "slug" FROM public."SeniorsTopic" WHERE "tenantId"=${actor.tenantId} AND "id"=${topicId} AND public.seniors_message_topic_allowed(${actor.tenantId},${actor.userId},${topicId})`;
  return rows[0]?"/"+encodeURIComponent(tenantSlug)+"/student/learn/"+encodeURIComponent(rows[0].slug):null;
}
