import { Client } from "pg";
import { X509Certificate, createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// This release only: Preview checks never migrate production. All migrations
// are additive; the prior deployment remains compatible with the new columns.
if (process.env.VERCEL_ENV !== "production") {
  console.log("Production migration is disabled outside Production.");
  process.exit(0);
}
if (process.env.VERCEL_GIT_COMMIT_REF !== "main" ||
    process.env.SENIORS_ISOLATED_TEST_DB === "1" ||
    existsSync(".env")) throw new Error("Production migration guard refused this environment");

function productionUrl(key) {
  let url;
  try { url = new URL(process.env[key] || ""); } catch { throw new Error("Missing production database URL"); }
  const session = key === "DIRECT_URL";
  const portOk = session ? url.port === "5432" : ["5432","6543"].includes(url.port);
  const pooler = /^aws-[0-9]+-ap-south-1\.pooler\.supabase\.com$/.test(url.hostname) &&
    url.username === "postgres.frpphwwdhrioqxbejtzu";
  const direct = url.hostname === "db.frpphwwdhrioqxbejtzu.supabase.co" && url.username === "postgres" && url.port === "5432";
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !(pooler || direct) ||
      !portOk || url.pathname !== "/postgres" || !url.password ||
      [...url.searchParams.keys()].some(x => !["sslmode","pgbouncer","connection_limit","pool_timeout"].includes(x))) {
    throw new Error("Database target was not the approved Riverside demo project");
  }
  return url;
}
productionUrl("DATABASE_URL");
const direct = productionUrl("DIRECT_URL");
const ca = (process.env.DATABASE_SSL_CA || "").trim().replace(/\\n/g, "\n");
if (!ca) throw new Error("Production TLS CA is missing");
new X509Certificate(ca);
const migrationDir = "prisma/migrations";
const expected = readdirSync(migrationDir).filter(x => existsSync(join(migrationDir, x, "migration.sql"))).sort();
if (expected.length !== 8) throw new Error("Unexpected migration list");
const prior = expected.slice(0, 3);
const temp = mkdtempSync(join(tmpdir(), "seniors-production-ca-"));
const caPath = join(temp, "ca.pem");
writeFileSync(caPath, ca, { mode: 0o600 });
async function verify(mode) {
  const connection = new URL(direct);
  connection.search = "";
  const client = new Client({ connectionString: connection.toString(),
    ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 12000, query_timeout: 15000 });
  try {
    await client.connect();
    const tenants = await client.query('SELECT count(*)::int AS count FROM public."Tenant" WHERE slug <> \'riverside-demo\'');
    if (tenants.rows[0].count !== 0) throw new Error("Non-demo tenant present");
    const demo = await client.query('SELECT count(*)::int AS count FROM public."Tenant" WHERE slug = \'riverside-demo\'');
    if (demo.rows[0].count !== 1) throw new Error("Riverside demo tenant missing");
    const history = (await client.query('SELECT migration_name,checksum,finished_at,rolled_back_at FROM public."_prisma_migrations" ORDER BY migration_name')).rows;
    const names = history.map(r => r.migration_name);
    const equals = (a,b) => JSON.stringify(a)===JSON.stringify(b);
    if (mode === "after" ? !equals(names, expected) : !(equals(names, prior)||equals(names,expected))) throw new Error("Unexpected production migration history");
    for(const row of history) {
      const sql = readFileSync(join(migrationDir,row.migration_name,"migration.sql"),"utf8");
      const canonical = sql.replace(/\r\n/g,"\n");
      const hashes = [sql,canonical,canonical.replace(/\n/g,"\r\n")].map(s=>createHash("sha256").update(s).digest("hex"));
      if(!row.finished_at || row.rolled_back_at || !hashes.includes(row.checksum)) throw new Error("Production migration history mismatch");
    }
    console.log("Production migration history verified:", names.length);
    return names.length;
  } finally { await client.end(); }
}
try {
  const count = await verify("before");
  if(count !== expected.length) {
    direct.search = "";
    direct.searchParams.set("sslmode","require");
    direct.searchParams.set("sslaccept","strict");
    direct.searchParams.set("sslcert",caPath);
    const run = spawnSync(process.execPath, ["node_modules/prisma/build/index.js","migrate","deploy"], {
      env:{...process.env,DIRECT_URL:direct.toString(),DATABASE_SSL_CA_PATH:caPath},
      stdio:"pipe",timeout:120000,encoding:"utf8"
    });
    if(run.status !== 0) throw new Error("Prisma migration failed; inspect production migration history before any retry");
  }
  await verify("after");
  console.log("Verified all eight Prisma migrations on approved demo production only.");
} catch {
  console.error("Guarded production migration did not complete. No automatic retry.");
  process.exitCode = 1;
} finally { rmSync(temp,{recursive:true,force:true}); }
