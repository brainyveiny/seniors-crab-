import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messagesReleaseEnabled } from '../src/infrastructure/seniors/seniors-messages-release.ts';
const names = ['SENIORS_MESSAGES_RELEASE_APPROVED','SENIORS_MESSAGES_POLICY_ENABLED','SENIORS_MATRIX_GATEWAY_ENABLED'];
let checks = 0;
for (const approval of [undefined,'0','1','true','']) {
 for (const policy of [undefined,'0','1','true','']) {
  for (const gateway of [undefined,'0','1','true','']) {
   const values = [approval,policy,gateway];
   const env = Object.fromEntries(names.map((name,i)=>[name,values[i]]));
   assert.equal(messagesReleaseEnabled(env), values.every(v=>v==='1'));
   // Isolation must not bypass the explicit release switch.
   assert.equal(messagesReleaseEnabled({...env,SENIORS_ISOLATED_TEST_DB:'1'}), values.every(v=>v==='1'));
   checks+=2;
  }
 }
}
const source = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
for (const role of ['student','teacher','parent']) {
 const root='src/app/[tenant]/(seniors)/'+role+'/';
 assert.match(source(root+'layout.tsx'),/messagesEnabled=\{messagesReleaseEnabled\(\)\}/);
 assert.match(source(root+'messages/page.tsx'),/if\(!messagesReleaseEnabled\(\)\) notFound\(\)/);
 checks+=2;
}
assert.match(source('src/infrastructure/seniors/seniors-messages-policy.ts'),/return messagesReleaseEnabled\(\);/);
assert.match(source('src/infrastructure/seniors/seniors-matrix-transport.ts'),/if\(!messagesReleaseEnabled\(\)\)throw Error\("Unavailable"\)/);
assert.match(source('src/app/api/tenants/[slug]/seniors/messages/policy/route.ts'),/if \(!messagesPolicyEnabled\(\)\) return json/);
checks+=3;
console.log('PASS:',checks,'release-switch and wiring assertions; only all three exact flags enable messaging.');
