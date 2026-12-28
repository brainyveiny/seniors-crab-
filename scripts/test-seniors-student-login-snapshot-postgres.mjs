/**
 * Disposable DB + running local production-mode web server only.
 * Confirms an uncommitted password+epoch change cannot mint a new epoch with
 * the old password; after commit the old cookie is revoked.
 */
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import pg from "pg";
const db = new URL(process.env.DATABASE_URL || "");
const base = new URL(process.env.SENIORS_TEST_ORIGIN || "http://127.0.0.1:3300");
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB, "1");
assert.equal(db.hostname, "127.0.0.1");
assert.equal(base.hostname, "127.0.0.1");
const slug = "synthetic-critical";
const email = "student1@synthetic-critical.edu";
const oldPassword = "demo1234"; // disposable fixture only
const newPassword = "Cycle4SyntheticReset#123";
const writer = new pg.Client({ connectionString: db.href });
await writer.connect();
let user; let originalVersion; let open = false; let changed = false;
const login = async (password, tenant = slug) => {
  const res = await fetch(new URL("/api/auth/seniors/login", base), {
    method: "POST", headers: {"content-type":"application/json"},
    body: JSON.stringify({tenant,role:"student",email,password}),
    signal: AbortSignal.timeout(30000),
  });
  const cookie = res.headers.getSetCookie().map(s=>s.split(";")[0]).join("; ");
  return { status: res.status, cookie };
};
const read = (cookie) => fetch(new URL("/api/tenants/"+slug+"/seniors/student/page?view=home-essentials",base), {
  headers: { cookie }, signal: AbortSignal.timeout(30000),
});
try {
  const tenants=await writer.query('SELECT "slug" FROM "Tenant"');
  assert.ok(tenants.rows.length && tenants.rows.every(t=>t.slug.startsWith("synthetic-")));
  const result=await writer.query(`SELECT u."id",u."passwordHash",v."version"
    FROM "PlatformUser" u JOIN "Tenant" t ON t.id=u."tenantId"
    LEFT JOIN "SeniorsSessionVersion" v ON v."subjectKey"='user:'||u.id
    WHERE t.slug=$1 AND u.email=$2 AND u."userType"='student'`,[slug,email]);
  assert.equal(result.rowCount,1);
  user=result.rows[0];originalVersion=user.version;
  assert.ok(await bcrypt.compare(oldPassword,user.passwordHash));
  const subject="user:"+user.id;
  const newHash=await bcrypt.hash(newPassword,10);
  await writer.query("BEGIN");open=true;
  await writer.query('UPDATE "PlatformUser" SET "passwordHash"=$1 WHERE id=$2',[newHash,user.id]);
  await writer.query(`INSERT INTO "SeniorsSessionVersion" ("subjectKey","version","updatedAt") VALUES ($1,$2,now())
    ON CONFLICT ("subjectKey") DO UPDATE SET "version"=EXCLUDED.version,"updatedAt"=now()`,[subject,(originalVersion??1)+1]);
  // Hold the reset uncommitted while login reads. The statement can see only
  // the previous committed password/epoch and must not see the new epoch.
  const old=await login(oldPassword);
  assert.equal(old.status,200);
  await writer.query("COMMIT");open=false;changed=true;
  const stale=await read(old.cookie);
  assert.ok([401,403].includes(stale.status),`stale cookie status ${stale.status}`);
  assert.equal((await login(oldPassword)).status,401);
  const fresh=await login(newPassword);
  assert.equal(fresh.status,200);
  assert.equal((await read(fresh.cookie)).status,200);
  assert.equal((await login(newPassword,"unrelated-synthetic-school")).status,401);
  console.log("PASS: concurrent uncommitted reset reads old snapshot; post-commit cookie revoked; old password rejected; new password accepted; wrong tenant rejected.");
} finally {
  if(open) await writer.query("ROLLBACK");
  if(changed && user){
    await writer.query("BEGIN");
    try{
      await writer.query('UPDATE "PlatformUser" SET "passwordHash"=$1 WHERE id=$2',[user.passwordHash,user.id]);
      // Bump, do not roll back the epoch, to revoke ALL test sessions.
      await writer.query('UPDATE "SeniorsSessionVersion" SET version=version+1,"updatedAt"=now() WHERE "subjectKey"=$1',["user:"+user.id]);
      await writer.query("COMMIT");
    }catch(e){await writer.query("ROLLBACK");throw e;}
  }
  await writer.end();
}
