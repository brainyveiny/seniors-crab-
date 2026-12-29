import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messagesReleaseEnabled } from '../src/infrastructure/seniors/seniors-messages-release.ts';
import { isStudentDemoPreview } from '../src/application/seniors/student-demo-preview.ts';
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
for (const role of ['teacher','parent']) {
 const root='src/app/[tenant]/(seniors)/'+role+'/';
 assert.match(source(root+'layout.tsx'),/messagesEnabled=\{messagesReleaseEnabled\(\)\}/);
 assert.match(source(root+'messages/page.tsx'),/if\(!messagesReleaseEnabled\(\)\) notFound\(\)/);
 checks+=2;
}
const studentRoot='src/app/[tenant]/(seniors)/student/';
const demoSession={tenant:'riverside-demo',role:'student',email:'student1@riverside-demo.edu'};
assert.equal(isStudentDemoPreview('riverside-demo',demoSession),true);
for(const session of [{...demoSession,tenant:'other-school'},{...demoSession,role:'teacher'},{...demoSession,email:'student2@riverside-demo.edu'},{...demoSession,email:'real@school.edu'}]){
 assert.equal(isStudentDemoPreview('riverside-demo',session),false); checks++;
}
assert.equal(isStudentDemoPreview('other-school',demoSession),false);
assert.match(source(studentRoot+'layout.tsx'),/messagesEnabled=\{messagesReleaseEnabled\(\) \|\| preview\}/);
assert.match(source(studentRoot+'messages/page.tsx'),/if\s*\(!enabled && tenant !== "riverside-demo"\) notFound\(\)/);
assert.match(source(studentRoot+'messages/page.tsx'),/const \{ session \} = await requireStudent\(tenant\);\s*if \(!enabled\) \{\s*if \(!isStudentDemoPreview\(tenant, session\)\) notFound\(\);\s*return <SeniorsMessagesPreview \/>;/);
const preview=source('src/presentation/components/templates/seniors/messages/SeniorsMessagesPreview.tsx');
assert.match(preview,/Preview · Messaging disabled/);
assert.match(preview,/Fictional examples only/);
assert.doesNotMatch(preview,/fetch\s*\(|connectMessaging|SeniorsMessagesClient|onClick=|<form|<a\s/);
for(const control of preview.matchAll(/<(?:input|textarea|button)\b[^>]*>/g))assert.match(control[0],/\bdisabled\b/);
checks+=9;
assert.match(source('src/infrastructure/seniors/seniors-messages-policy.ts'),/return messagesReleaseEnabled\(\);/);
assert.match(source('src/infrastructure/seniors/seniors-matrix-transport.ts'),/if\(!messagesReleaseEnabled\(\)\)throw Error\("Unavailable"\)/);
assert.match(source('src/app/api/tenants/[slug]/seniors/messages/policy/route.ts'),/if \(!messagesPolicyEnabled\(\)\) return json/);
checks+=3;
console.log('PASS:',checks,'release-switch and wiring assertions; only all three exact flags enable messaging.');
