/** Real PostgreSQL: distinguish delayed cold acquisition from actual outages. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import net from "node:net";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import ts from "typescript";

const url=new URL(process.env.DATABASE_URL||"");
assert.equal(process.env.SENIORS_ISOLATED_TEST_DB,"1");
assert.equal(url.hostname,"127.0.0.1");
assert.equal(new URL(process.env.DIRECT_URL||"").href,url.href);
const sockets=new Set(), timers=new Set();
let delay=1400, reject=false;
const server=net.createServer(client=>{
  sockets.add(client);client.on("error",()=>{});client.on("close",()=>sockets.delete(client));
  if(reject){client.destroy();return;}
  const timer=setTimeout(()=>{
    timers.delete(timer);
    if(client.destroyed)return;
    const target=net.connect(Number(url.port)||5432,"127.0.0.1");
    sockets.add(target);target.on("error",()=>client.destroy());
    target.on("close",()=>{sockets.delete(target);client.destroy()});
    client.on("close",()=>target.destroy());
    client.pipe(target).pipe(client);
  },delay);
  timers.add(timer);
  client.on("close",()=>{clearTimeout(timer);timers.delete(timer)});
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const proxyUrl=new URL(url);proxyUrl.port=String(server.address().port);
const source=ts.transpileModule(readFileSync("src/app/api/ready/route.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS}
}).outputText;
async function probe(expected,label){
  const pool=new pg.Pool({connectionString:proxyUrl.href,connectionTimeoutMillis:10000,max:1});
  const prisma=new PrismaClient({adapter:new PrismaPg(pool)});
  const exports={};
  new Function("require","exports",source)((key)=>{
    assert.equal(key,"@/infrastructure/database/prisma");
    return {getPrismaClient:()=>prisma};
  },exports);
  const start=performance.now();
  try{
    const res=await exports.GET();
    const elapsed=Math.round(performance.now()-start);
    assert.equal(res.status,expected,label);
    assert.equal(res.headers.get("cache-control"),"no-store");
    assert.deepEqual(await res.json(),{status:expected===200?"ready":"unavailable"});
    // Generous scheduling tolerance above the real 3s deadline for CI runners.
    assert.ok(elapsed<3800, label+": bounded response "+elapsed);
    console.log("PASS:",label,res.status,elapsed+"ms");
  }finally{
    await prisma.$disconnect();await pool.end();
  }
}
try{
  await probe(200,"healthy PostgreSQL with delayed 1.4s cold connection");
  delay=0;reject=true;await probe(503,"broken connection fails closed");
  reject=false;delay=3500;await probe(503,"connection beyond probe deadline fails closed");
  delay=0;await probe(200,"healthy recovery");
}finally{
  for(const timer of timers)clearTimeout(timer);
  for(const socket of sockets)socket.destroy();
  server.close();
}
