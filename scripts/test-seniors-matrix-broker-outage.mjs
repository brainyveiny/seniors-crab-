// Isolated CLI broker process + disposable PostgreSQL only; no live credentials.
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';
import {createServer as createHttpServer} from 'node:http';
import {Pool} from 'pg';
const {default:EmbeddedPostgres}=await import(pathToFileURL(resolve(process.env.SENIORS_EMBEDDED_PG_MODULE||'node_modules/embedded-postgres/dist/index.js')).href);
async function freePort(){const s=createServer();await new Promise((r,j)=>{s.once('error',j);s.listen(0,'127.0.0.1',r)});const n=s.address().port;await new Promise(r=>s.close(r));return n;}
const port=await freePort(),brokerPort=await freePort(),upstreamPort=await freePort(),root=await mkdtemp(join(tmpdir(),'seniors-broker-outage-')),password=randomBytes(24).toString('hex');
const uri='postgresql://synthetic:'+password+'@127.0.0.1:'+port+'/synthetic';
const pg=new EmbeddedPostgres({databaseDir:join(root,'db'),user:'synthetic',password,port,persistent:true,autoRehydrateSymlinks:true,postgresFlags:['-c','unix_socket_directories=','-c','listen_addresses=127.0.0.1'],onLog:()=>{},onError:()=>{}});
const secret=randomBytes(48).toString('hex'),actor={tenantId:'synthetic-school',userId:'synthetic-student',role:'student'};
let child,admin,upstream,started=false,logs='';
const request=async (token=secret)=>{const r=await fetch('http://127.0.0.1:'+brokerPort+'/v1/enrollment/peer',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({actor,peerId:'synthetic-peer'}),signal:AbortSignal.timeout(10000)});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};};
async function wait(fn,label){for(let i=0;i<100;i++){try{if(await fn())return;}catch{}await delay(100);}throw Error(label);}
try{
 await pg.initialise();await pg.start();started=true;await pg.createDatabase('synthetic');
 admin=new Pool({connectionString:uri,application_name:'outage_admin'});
 admin.on('error',()=>{});await admin.query(await readFile('services/seniors-matrix-broker/schema.sql','utf8'));
 const env={...process.env,SENIORS_MATRIX_ISOLATED:'1',SENIORS_MATRIX_UPSTREAM_URL:'http://127.0.0.1:'+upstreamPort,SENIORS_MATRIX_TOKEN_WRAP_KEY:randomBytes(32).toString('base64'),SENIORS_MATRIX_BROKER_TOKEN:secret,SENIORS_MATRIX_ID_SECRET:randomBytes(48).toString('hex'),SENIORS_MATRIX_ADMIN_TOKEN:randomBytes(48).toString('hex'),SENIORS_MATRIX_SERVER_NAME:'broker.synthetic.invalid',SENIORS_MATRIX_BROKER_DATABASE_URL:uri+'?application_name=outage_broker',PORT:String(brokerPort),BIND_ADDRESS:'127.0.0.1'};
 child=spawn(process.execPath,['services/seniors-matrix-broker/broker.mjs'],{env,stdio:['ignore','ignore','pipe']});child.stderr.on('data',b=>{logs+=b.toString()});
 await wait(async()=>{const r=await request();return r.status===200&&!r.body.approved;},'broker must start with real database');
 console.log('PASS actual CLI broker reads disposable database');
 const ids=(await admin.query("SELECT pid FROM pg_stat_activity WHERE application_name='outage_broker' AND state='idle'")).rows;assert.ok(ids.length);
 for(const {pid} of ids)await admin.query('SELECT pg_terminate_backend($1)',[pid]);
 await delay(500);assert.equal(child.exitCode,null,'broker must survive an asynchronously terminated idle DB connection');
 let r=await request();assert.equal(r.status,200);assert.deepEqual(r.body,{approved:false});console.log('PASS idle connection terminated; broker survives and reconnects');
 await admin.end();admin=null;await pg.stop();started=false;await delay(300);
 r=await request();assert.equal(r.status,503);assert.deepEqual(r.body,{error:'Broker operation unavailable'});assert.match(r.cache,/no-store/);assert.equal(child.exitCode,null);
 console.log('PASS database down: generic no-store 503, no identity or approval leaked');
 r=await request('wrong-token');assert.equal(r.status,403);console.log('PASS unauthorized request remains denied during outage');
 await pg.start();started=true;await wait(async()=>{const r=await request();return r.status===200&&!r.body.approved;},'broker must recover after PostgreSQL restart');
 assert.equal(child.exitCode,null);assert.ok(!logs.includes(password)&&!logs.includes(secret));console.log('PASS database restored without broker restart or secret leakage');
 // Actual management CLI must signal incomplete upstream revocation to
 // automation while preserving immediate gateway denial.
 admin=new Pool({connectionString:uri,application_name:'outage_admin'});admin.on('error',()=>{});
 const d='synthetic_device',m='@synthetic:broker.synthetic.invalid',deviceProof=randomBytes(32).toString('hex');
 await admin.query("INSERT INTO matrix_enrollment(tenant_id,seniors_user_id,role,matrix_user_id,device_id,token_box,status,device_digest) VALUES($1,$2,$3,$4,$5,'synthetic-token-box','approved',$6)",[actor.tenantId,actor.userId,actor.role,m,d,createHash('sha256').update(Buffer.from(deviceProof,'hex')).digest('hex')]);
 const revoke=()=>new Promise((resolve,reject)=>{
  const proc=spawn(process.execPath,['services/seniors-matrix-broker/broker.mjs','revoke'],{env,stdio:['pipe','pipe','pipe']});let stdout='',stderr='';
  proc.stdout.on('data',b=>stdout+=b.toString());proc.stderr.on('data',b=>stderr+=b.toString());
  proc.once('error',reject);proc.once('exit',code=>resolve({code,stdout,stderr}));
  proc.stdin.end(JSON.stringify({actor,deviceId:d,reviewerId:'synthetic-reviewer'}));
 });
 const first=await revoke();
 const after=(await admin.query('SELECT status,token_box,upstream_revoked_at FROM matrix_enrollment WHERE device_id=$1',[d])).rows[0];
 assert.deepEqual(after,{status:'revoked',token_box:'',upstream_revoked_at:null});
 const denied=await fetch('http://127.0.0.1:'+brokerPort+'/v1/enrollment/session',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({actor,deviceId:d,deviceProof})});assert.equal(denied.status,403);assert.deepEqual(await denied.json(),{error:'Broker operation unavailable'});
 assert.match(first.stdout,/upstreamRevoked: false/);
 assert.equal(first.code,2,'incomplete upstream revocation must be distinguishable by exit code');
 console.log('PASS unavailable upstream: local access revoked, incomplete CLI reports nonzero exit');
 let deletes=0;
 upstream=createHttpServer((req,res)=>{
  assert.equal(req.method,'DELETE');assert.equal(decodeURIComponent(req.url),'/_synapse/admin/v2/users/'+m+'/devices/'+d);
  assert.equal(req.headers.authorization,'Bearer '+env.SENIORS_MATRIX_ADMIN_TOKEN);deletes++;res.writeHead(200,{'Content-Type':'application/json'});res.end('{}');
 });
 await new Promise(r=>upstream.listen(upstreamPort,'127.0.0.1',r));
 const second=await revoke();assert.equal(second.code,0);assert.match(second.stdout,/upstreamRevoked: true/);assert.equal(deletes,1);
 const done=(await admin.query('SELECT upstream_revoked_at FROM matrix_enrollment WHERE device_id=$1',[d])).rows[0];assert.ok(done.upstream_revoked_at);
 const third=await revoke();assert.equal(third.code,0);assert.equal(deletes,1);
 assert.equal(Number((await admin.query("SELECT count(*) FROM matrix_enrollment_audit WHERE device_id=$1 AND action='revoked'",[d])).rows[0].count),1);
 assert.ok(![first,second,third].some(x=>(x.stdout+x.stderr).includes(secret)||(x.stdout+x.stderr).includes(password)));
 console.log('PASS upstream restored: retry completes, repeat idempotent, exactly one audit record');
 console.log('TOTAL 7 PASS');
}finally{
 if(child&&child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}
 if(upstream)await new Promise(r=>upstream.close(r));
 await admin?.end().catch(()=>{});if(started)await pg.stop();await rm(root,{recursive:true,force:true});
}
