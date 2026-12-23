const assert=require('node:assert/strict'), fs=require('node:fs'), ts=require('typescript');
const source=fs.readFileSync('src/infrastructure/seniors/seniors-user-guard.ts','utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}});
const tenant={id:'school-a',status:'active'}; let tenantRow=tenant, user={id:'child-a',tenantId:'school-a'}, suspension=null, epoch=1, superActive=true, superEpoch=2;
class SessionRevocationStoreError extends Error {}
const deps={
react:{cache:x=>x},
'@/infrastructure/auth/seniors-session-versions':{getUserSessionVersion:async()=>{if(epoch===null)throw new SessionRevocationStoreError();return epoch},getSuperAdminSessionVersion:async()=>superEpoch,SessionRevocationStoreError},
'@/infrastructure/database/prisma':{getPrismaClient:()=>({platformUser:{findFirst:async({where})=>where.id==='child-a'&&where.userType==='student'?user:null},platformSuperAdmin:{findUnique:async()=>({isActive:superActive})}})},
'@/infrastructure/database/tenant-repository':{findTenantBySlug:async()=>tenantRow},
'@/infrastructure/seniors/seniors-user-status':{findSuspendedTenantIdForUser:async()=>suspension,isUserSuspended:async()=>!!suspension}};
const mod={exports:{}};new Function('require','module','exports',outputText)(key=>{assert.ok(Object.hasOwn(deps,key),key);return deps[key]},mod,mod.exports);
const check=(role='student',tv=1,imp)=>mod.exports.resolveRolePortalAccess('school-a','child-a',role,tv,imp);
(async()=>{assert.equal((await check()).ok,true); assert.equal((await check('teacher')).reason,'account_removed'); assert.equal((await check('student',0)).reason,'account_removed'); user={...user,tenantId:'school-b'}; assert.equal((await check()).reason,'account_removed'); user={...user,tenantId:'school-a'}; suspension='school-a'; assert.equal((await check()).reason,'account_removed'); suspension=null; tenantRow=null; assert.equal((await check()).reason,'tenant_not_found'); tenantRow={...tenant,status:'suspended'}; assert.equal((await check()).reason,'school_suspended'); tenantRow=tenant; epoch=null;assert.equal((await check()).reason,'account_removed'); epoch=1;assert.equal((await check('student',1,{by:'super',tv:1})).reason,'account_removed'); assert.equal((await check('student',1,{by:'super',tv:2})).ok,true);superActive=false;assert.equal((await check('student',1,{by:'super',tv:2})).reason,'account_removed');console.log('Current role-access guard: 11 isolated mock assertions passed.')})().catch(e=>{console.error(e);process.exit(1)});