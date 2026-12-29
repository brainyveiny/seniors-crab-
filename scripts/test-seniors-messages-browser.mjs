/** Local synthetic UI only: does not claim protocol or hosted integration. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const tools=process.env.MESSAGES_QA_TOOLS??resolve('../messaging-ui-test-tools/node_modules');
const pw=process.env.PLAYWRIGHT_MODULE??resolve('../acad-reverify-test-tools/node_modules/playwright-core/index.mjs');
const out=process.env.MESSAGES_QA_OUTPUT??'/tmp/seniors-messages-browser';
execFileSync(resolve(tools,'esbuild/bin/esbuild'),['scripts/messages-ui-fixture/entry.tsx','--bundle','--jsx=automatic','--loader:.module.css=local-css','--outdir='+out],{stdio:'inherit'});
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.endsWith('/policy')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({contacts:[{id:'student-b',name:'Ananya Kapoor',role:'student'}]}));return;}
 if(url.pathname==='/entry.js'||url.pathname==='/entry.css'){res.setHeader('Content-Type',url.pathname.endsWith('.js')?'text/javascript':'text/css');res.end(readFileSync(out+url.pathname));return;}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="/entry.css"><style>*{box-sizing:border-box}body{margin:0;padding:12px;font:16px system-ui,sans-serif;background:#f3f3f3}</style></head><body><main id="root"></main><script src="/entry.js"></script></body></html>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const {chromium}=await import(pathToFileURL(pw).href);
try{
 for(const [width,height] of [[1440,900],[390,844],[360,740],[844,390]].filter(([w])=>!process.env.MESSAGES_QA_WIDTH||w===Number(process.env.MESSAGES_QA_WIDTH))){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--no-zygote','--disable-dev-shm-usage','--disable-gpu','--single-process']});
  try{
  const page=await browser.newPage({viewport:{width,height},isMobile:width<700,hasTouch:width<700});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const input=page.getByRole('textbox',{name:'Name or student ID'});
  await input.fill('Ananya');
  await page.getByRole('button',{name:/Ananya Kapoor/}).click();
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Synthetic test message');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText('Synthetic test message',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Corrected exercise');
  await page.getByRole('button',{name:'Save edit'}).click();
  await page.getByText('Corrected exercise',{exact:true}).waitFor();
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByText('This message was deleted.').waitFor();
  await page.evaluate(()=>window.qaIncoming('room-student-b','Incoming synthetic text'));
  await page.getByText('Incoming synthetic text',{exact:true}).waitFor();
  await page.getByRole("button",{name:"Block",exact:true}).click();
  await page.getByText("This contact is blocked. New messages are disabled.").waitFor();
  await page.getByRole('button',{name:'Report',exact:true}).click();
  await page.getByLabel('Reason',{exact:true}).selectOption('bullying');
  assert.equal(await page.getByRole('button',{name:'Submit report'}).isDisabled(),true);
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'Submit report'}).click();
  await page.getByRole('status').filter({hasText:'Report submitted'}).waitFor();
  await page.getByRole('button',{name:'Find earlier messages to report'}).click();
  await page.getByRole('button',{name:'Report this reference'}).click();
  await page.getByText('Message reference from',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Overflow at ${width}`);
  if(width<700){await page.getByRole('button',{name:'Back to contacts'}).click();await input.waitFor();}
  const device=await page.evaluate(async()=>{
   const a=await window.qaDevice('synthetic','student','user-a'),b=await window.qaDevice('synthetic','student','user-a'),c=await window.qaDevice('synthetic','student','user-b');
   return {same:a.deviceId===b.deviceId,key:JSON.stringify([...a.storageKey])===JSON.stringify([...b.storageKey]),separate:a.deviceId!==c.deviceId,distinct:JSON.stringify([...a.storageKey])!==JSON.stringify([...c.storageKey]),proofStable:a.deviceProof===b.deviceProof,proofSeparate:a.deviceProof!==c.deviceProof,proofShape:/^[a-f0-9]{64}$/.test(a.deviceProof)};
  });
  assert.deepEqual(device,{same:true,key:true,separate:true,distinct:true,proofStable:true,proofSeparate:true,proofShape:true});
  await page.evaluate(status=>window.qaStatus(status),width===390||width===844?"enrollment_required":"unavailable");
  await page.getByText("Secure connection ended. Reconnect to continue.").waitFor();
  assert.equal(await page.getByText("Incoming synthetic text",{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  await page.goto('http://127.0.0.1:'+server.address().port+'/?enroll=1');
  await page.getByText("Set up this device once").waitFor();
  assert.equal(await page.getByRole('textbox',{name:'Name or student ID'}).isDisabled(),true);
  await page.getByRole('button',{name:'Generate device identity'}).click();
  await page.getByText("public-master-fixture",{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Send',exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  if(width===390){
   // An async action from a revoked session must not restore its previous
   // conversation/metadata or unlock a new connection when it completes.
   await page.goto('http://127.0.0.1:'+server.address().port+'/?hold-block=1');
   await page.getByRole('textbox',{name:'Name or student ID'}).fill('Ananya');
   await page.getByRole('button',{name:/Ananya Kapoor/}).click();
   await page.getByRole('button',{name:'Block',exact:true}).click();
   await page.waitForFunction(()=>window.qaBlockPending());
   await page.evaluate(()=>window.qaStatus('unavailable'));
   await page.getByText('Secure connection ended. Reconnect to continue.').waitFor();
   await page.evaluate(()=>window.qaReleaseBlock());
   await page.waitForTimeout(100);
   assert.equal(await page.getByText('This contact is blocked. New messages are disabled.').count(),0);
   assert.equal(await page.getByText('Contact blocked.',{exact:true}).count(),0);
   await page.getByRole('button',{name:'Retry connection'}).click();
   await page.getByText('Secure connection',{exact:true}).waitFor();
   await page.getByRole('textbox',{name:'Name or student ID'}).fill('Ananya');
   await page.getByRole('button',{name:/Ananya Kapoor/}).click();
   await page.getByRole('button',{name:'Block',exact:true}).click();
   await page.waitForFunction(()=>window.qaBlockPending());
   await page.evaluate(()=>window.qaStatus('unavailable'));
   await page.getByText('Secure connection ended. Reconnect to continue.').waitFor();
   await page.getByRole('button',{name:'Retry connection'}).click();
   await page.getByText('Secure connection',{exact:true}).waitFor();
   await page.evaluate(()=>window.qaReleaseBlock());
   await page.waitForTimeout(100);
   assert.equal(await page.getByText('Contact blocked.',{exact:true}).count(),0);
   await page.getByRole('textbox',{name:'Name or student ID'}).fill('Ananya');
   await page.getByRole('button',{name:/Ananya Kapoor/}).click();
   await page.getByRole('textbox',{name:'Message',exact:true}).waitFor();
   assert.equal(await page.getByRole('textbox',{name:'Message',exact:true}).isEnabled(),true);
   console.log('PASS stale pending block completion cannot restore old room or notice before or after revocation/reconnect.');
   await page.goto('http://127.0.0.1:'+server.address().port+'/?verify=1');
   await page.getByRole('textbox',{name:'Name or student ID'}).fill('Ananya');
   await page.getByRole('button',{name:/Ananya Kapoor/}).click();
   await page.getByRole('button',{name:'Verify contact once'}).click();
   await page.getByRole('textbox',{name:'Message',exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Verify contact once'}).count(),0);
   await page.getByText('Identity verified.',{exact:true}).waitFor();
  }
  console.log(`PASS ${width}×${height}: search/send/edit/delete/block/report/revocation clearing; pending enrollment locked; no horizontal overflow; per-account device scope.`);
  }finally{await browser.close();}
 }
}finally{server.close();}
