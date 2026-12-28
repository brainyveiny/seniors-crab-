// In-memory PostgreSQL WASM, shipped transitively in the project's locked Prisma dependencies.
// No external database or credentials. Run alongside test-seniors-scheduled-materials.mjs.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
try {
  await db.exec(`CREATE TABLE "SeniorsTopic" ("id" TEXT PRIMARY KEY);
    INSERT INTO "SeniorsTopic" VALUES ('topic');
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE authenticator; CREATE ROLE service_role;`);
  await db.exec(readFileSync(new URL("../prisma/migrations/20261228110000_scheduled_materials/migration.sql",import.meta.url),"utf8"));
  const status = await db.query("SELECT relrowsecurity FROM pg_class WHERE relname = 'SeniorsScheduledMaterial'");
  assert.equal(status.rows[0].relrowsecurity,true);
  for (const role of ["anon","authenticated","authenticator","service_role"]) {
    const r = await db.query("SELECT has_table_privilege($1, '\"SeniorsScheduledMaterial\"', 'SELECT') AS can",[role]);
    assert.equal(r.rows[0].can,false);
  }
  const sql = `INSERT INTO "SeniorsScheduledMaterial"
    ("id","topicId","kind","title","fileName","releaseAt","closeAt","ciphertext","iv","key","sizeBytes","createdById")
    VALUES ($1,$2,$3,'x','question-paper.pdf','2027-01-01T09:00:00Z',$4,$5,$6,$7,$8,'teacher')`;
  const params = ["valid","topic","question_paper","2027-01-01T10:00:00Z",new Uint8Array(21),new Uint8Array(12),new Uint8Array(32),5];
  await db.query(sql,params);
  await assert.rejects(db.query(sql,["bad-topic","unknown",...params.slice(2)]));
  await assert.rejects(db.query(sql,["bad-kind","topic","answer_key",...params.slice(3)]));
  await assert.rejects(db.query(sql,["no-close","topic","question_paper",null,...params.slice(4)]));
  await assert.rejects(db.query(sql,["bad-cipher",...params.slice(1,4),new Uint8Array(20),...params.slice(5)]));
  await db.exec(`DELETE FROM "SeniorsTopic" WHERE id='topic'`);
  assert.equal((await db.query('SELECT count(*)::int AS c FROM "SeniorsScheduledMaterial"')).rows[0].c,0);
  console.log("PASS embedded PostgreSQL migration: RLS, API-role SELECT revocation, FK/kind/close/cipher constraints and cascade");
} finally { await db.close(); }
