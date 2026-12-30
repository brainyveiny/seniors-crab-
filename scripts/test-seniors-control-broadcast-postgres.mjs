/** Actual disposable PostgreSQL transaction/idempotency checks; never run against a live school. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import ts from "typescript";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const url = new URL(process.env.DATABASE_URL || "");
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB, "1");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(new URL(process.env.DIRECT_URL || "").href, url.href);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
const dependency = {
  "node:crypto": { createHash },
  "next/cache": { revalidateTag() {} },
  "@/domain/entities/super-admin": {},
  "@/application/tenant/tenant-server": {},
  "@/infrastructure/auth/password": {},
  "@/infrastructure/database/prisma": { getPrismaClient: () => prisma },
  "@/infrastructure/seniors/seniors-dashboard-cache": { revalidateSeniorsDashboards() {} },
  "@/infrastructure/seniors/seniors-mutations": {},
  "@/shared/lib/seniors-brand": {},
};
const source = ts.transpileModule(readFileSync("src/infrastructure/seniors/seniors-platform-mutations.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
new Function("require", "module", "exports", source)((id) => {
  assert.ok(Object.hasOwn(dependency, id), id); return dependency[id];
}, module, module.exports);
const { broadcastAnnouncement } = module.exports;
const actor = { userId: "fixture-" + randomUUID(), email: "test@example.invalid", fullName: "Fixture operator", role: "super-admin" };
try {
  assert.equal(await prisma.tenant.count(), 0, "Fresh database required");
  assert.equal(await prisma.platformAuditLog.count(), 0, "Fresh database required");
  const makeSchool = (name, status) => prisma.tenant.create({ data: { slug: name, status, activeTemplateId: "seniors-platform",
    seniorsSchoolSettings: { create: { schoolName: name } } } });
  const [a, b, c] = await Promise.all([makeSchool("synthetic-control-a", "active"), makeSchool("synthetic-control-b", "active"),
    makeSchool("synthetic-control-c", "suspended")]);
  const input = { title: "Fixture news", body: "Synthetic update", schools: [a.id, b.id], audienceRoles: ["teacher"], requestId: randomUUID() };
  const send = (patch = {}) => broadcastAnnouncement(actor, { ...input, ...patch });
  const rejected = await send({ schools: [a.id, c.id] }).then(() => false, error => error.status === 400);
  assert.ok(rejected);
  assert.equal(await prisma.seniorsAnnouncement.count(), 0);
  assert.equal(await prisma.platformAuditLog.count(), 0);
  console.log("PASS: mixed active/suspended recipients rejected with zero rows");

  const results = await Promise.all(Array.from({ length: 8 }, () => send()));
  assert.equal(results.filter(r => !r.replayed).length, 1);
  assert.equal(results.filter(r => r.replayed).length, 7);
  assert.equal(await prisma.seniorsAnnouncement.count(), 2);
  assert.equal(await prisma.platformAuditLog.count(), 1);
  const stored = await prisma.seniorsAnnouncement.findMany();
  assert.ok(stored.every(row => row.audienceType === "roles" && row.audienceRoles.join() === "teacher"));
  console.log("PASS: 8 concurrent retries created exactly two selected-school announcements and one audit receipt");

  const competingId = randomUUID();
  const competing = await Promise.allSettled([send({ requestId: competingId, body: "Variant A" }),
    send({ requestId: competingId, body: "Variant B" })]);
  assert.equal(competing.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(competing.filter(r => r.status === "rejected" && r.reason.status === 409).length, 1);
  assert.equal(await prisma.seniorsAnnouncement.count(), 4);
  assert.equal(await prisma.platformAuditLog.count(), 2);
  console.log("PASS: concurrent different payloads on one key allowed one winner, rejected other");

  // Prove receipt insertion rolls back if an announcement is rejected by PostgreSQL.
  // Disposable schema only; the application schema is not modified.
  await prisma.$executeRawUnsafe('ALTER TABLE "SeniorsAnnouncement" ADD CONSTRAINT fixture_no_rejected_title CHECK ("title" <> \'rollback-fixture\')');
  const rollbackId = randomUUID();
  await assert.rejects(send({ requestId: rollbackId, title: "rollback-fixture" }));
  assert.equal(await prisma.seniorsAnnouncement.count(), 4);
  assert.equal(await prisma.platformAuditLog.count(), 2);
  await prisma.$executeRawUnsafe('ALTER TABLE "SeniorsAnnouncement" DROP CONSTRAINT fixture_no_rejected_title');
  assert.equal((await send({ requestId: rollbackId, title: "rollback-fixture" })).replayed, false);
  assert.equal(await prisma.seniorsAnnouncement.count(), 6);
  assert.equal(await prisma.platformAuditLog.count(), 3);
  console.log("PASS: failed announcement insert rolled back audit receipt; corrected retry worked");

  await prisma.tenant.update({ where: { id: a.id }, data: { status: "suspended" } });
  assert.equal((await send()).replayed, true);
  await assert.rejects(send({ requestId: randomUUID() }), error => error.status === 400);
  assert.equal(await prisma.seniorsAnnouncement.count(), 6);
  assert.equal(await prisma.platformAuditLog.count(), 3);
  console.log("PASS: prior committed receipt remains idempotent after school suspension; new send fails closed");
} finally {
  await prisma.$disconnect();
}
