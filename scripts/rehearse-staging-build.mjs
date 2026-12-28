import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { existsSync } from "node:fs";
const branch="tara/staging-rehearsal-secure";
if(process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_GIT_COMMIT_REF!==branch || existsSync(".env") || process.env.SENIORS_ISOLATED_TEST_DB==="1") throw new Error("Not the isolated staging rehearsal branch");
function allowed(key){
  let u;
  try{u=new URL(process.env[key]||"");}catch{throw new Error("Missing staging URL");}
  if(!["postgres:","postgresql:"].includes(u.protocol) || u.hostname!=="aws-0-ap-south-1.pooler.supabase.com" || u.username!=="postgres.fsolifpblkasylzbdols" || u.port!=="5432" || u.pathname!=="/postgres" || !u.password || [...u.searchParams.keys()].some(k=>k!=="sslmode"))throw new Error("Invalid staging URL");
  u.search="";return u;
}
allowed("DATABASE_URL");const direct=allowed("DIRECT_URL");
const ca=(process.env.DATABASE_SSL_CA||"").trim().replace(/\\n/g,"\n");if(!ca)throw new Error("Missing TLS certificate");
const guard=new Client({connectionString:direct.toString(),ssl:{ca,rejectUnauthorized:true},connectionTimeoutMillis:12000,query_timeout:12000});
let before;
try{await guard.connect();const r=await guard.query('SELECT count(*)::int AS n, count(*) FILTER (WHERE slug NOT LIKE \'staging-rehearsal-%\')::int AS live FROM public."Tenant"');before=r.rows[0].n;if(r.rows[0].live!==0)throw new Error("Non-rehearsal tenant present");const m=await guard.query('SELECT count(*)::int AS n FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');if(m.rows[0].n!==8)throw new Error("Staging migrations incomplete");}finally{await guard.end();}
const env={...process.env,NODE_ENV:"production",SENIORS_STAGING_REHEARSAL_TOKEN:randomBytes(32).toString("hex"),LOCAL_BASE_URL:"http://127.0.0.1:3842",SENIORS_MESSAGES_RELEASE_APPROVED:"0",SENIORS_MESSAGES_POLICY_ENABLED:"0",SENIORS_MATRIX_GATEWAY_ENABLED:"0"};
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3842"],{env,stdio:"ignore"});
try{
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)break;
    try{const res=await fetch(env.LOCAL_BASE_URL+"/api/health",{signal:AbortSignal.timeout(4000)});if(res.status===200){ready=true;break;}}catch{}
    await new Promise(r=>setTimeout(r,1000));
  }
  if(!ready)throw new Error("Staging app health not available");
  for(const flag of ["--pilot-check","--wellness-check"]){
    const result=spawnSync(process.execPath,["scripts/rehearse-seniors-preview.mjs",flag],{env,stdio:"pipe",timeout:240000,encoding:"utf8"});
    if(result.status!==0)throw new Error("Staging rehearsal failed: "+flag);
    console.log("Hosted staging database rehearsal passed:",flag);
  }
}finally{server.kill("SIGTERM");}
const after=new Client({connectionString:direct.toString(),ssl:{ca,rejectUnauthorized:true},connectionTimeoutMillis:12000,query_timeout:12000});
try{await after.connect();const r=await after.query('SELECT count(*)::int AS n,count(*) FILTER (WHERE slug NOT LIKE \'staging-rehearsal-%\')::int AS live FROM public."Tenant"');if(r.rows[0].n!==before||r.rows[0].live!==0)throw new Error("Synthetic cleanup failed");console.log("Synthetic tenant cleanup verified.");}finally{await after.end();}
