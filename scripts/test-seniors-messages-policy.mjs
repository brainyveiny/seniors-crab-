import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.SENIORS_PGLITE_MODULE || '@electric-sql/pglite');
const db=new PGlite(); let checks=0;
try {
 await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE authenticator; CREATE ROLE service_role BYPASSRLS;');
 for(const dir of (await readdir('prisma/migrations')).filter(x=>/^\d/.test(x)).sort()){
  await db.exec(await readFile('prisma/migrations/'+dir+'/migration.sql','utf8'));
 }
 await db.exec(`
 INSERT INTO "Tenant" ("id","slug","updatedAt") VALUES ('t','one',now()),('u','two',now());
 INSERT INTO "SeniorsClass" ("id","tenantId","name","updatedAt") VALUES ('c','t','Class 8',now()),('d','t','Class 9',now()),('z','u','External',now());
 INSERT INTO "SeniorsSubject" ("id","tenantId","classId","name","updatedAt") VALUES ('science','t','c','Science',now()),('maths','t','d','Maths',now()),('ext','u','z','External',now());
 INSERT INTO "PlatformUser" ("id","tenantId","fullName","email","userType","joinedAt")
 SELECT x.id,x.t,x.id,x.id||'@example.test',x.role,now() FROM (VALUES
 ('a','t','student'),('b','t','student'),('c9','t','student'),('unassigned','t','student'),('tc','t','teacher'),('td','t','teacher'),('badteacher','t','teacher'),('p','t','parent'),('p2','t','parent'),('unlinked','t','parent'),('admin','t','school-admin'),('ext','u','student'),('et','u','teacher')
 ) x(id,t,role);
 INSERT INTO "SeniorsStudentProfile" ("id","tenantId","studentId","classId") VALUES ('a1','t','a','c'),('b1','t','b','c'),('c1','t','c9','d'),('ex','u','ext','z');
 INSERT INTO "SeniorsTeacherAssignment" ("id","tenantId","teacherId","classId","subjectId") VALUES ('t1','t','tc','c','science'),('t2','t','td','d','maths'),('tb','t','badteacher','c','maths'),('te','u','et','z','ext');
 INSERT INTO "SeniorsParentChild" ("id","tenantId","parentId","studentId") VALUES ('p1','t','p','a'),('p2','t','p2','c9');
 INSERT INTO "SeniorsAcademicYear" ("id","tenantId","label","updatedAt") VALUES ('y','t','current',now());
 INSERT INTO "SeniorsChapter" ("id","tenantId","subjectId","name","updatedAt") VALUES ('ch','t','science','Chapter',now());
 INSERT INTO "SeniorsTopic" ("id","tenantId","chapterId","academicYearId","slug","title","updatedAt","publishedAt","contentStatus") VALUES ('lesson','t','ch','y','lesson','Lesson',now(),now(),'published'),('draft','t','ch','y','draft','Draft',now(),null,'draft');
 `);
 const all=['a','b','c9','unassigned','tc','td','badteacher','p','p2','unlinked','admin','ext','et'];
 const yes=new Set(['a|b','a|tc','b|tc','c9|td','tc|td','tc|badteacher','td|badteacher','p|tc','p2|td'].map(x=>x.split('|').sort().join('|')));
 for(const a of all)for(const b of all){
 const {rows}=await db.query('SELECT public.seniors_message_pair_allowed($1,$2,$3) AS ok',['t',a,b]);assert.equal(rows[0].ok,a!==b&&yes.has([a,b].sort().join('|')),a+' '+b);checks++;
 }
 for(const a of all) {
 const {rows}=await db.query('SELECT public.seniors_message_topic_allowed($1,$2,$3) AS ok',['t',a,'lesson']);assert.equal(rows[0].ok,['a','b','tc','p'].includes(a),a);checks++;
 assert.equal((await db.query('SELECT public.seniors_message_topic_allowed($1,$2,$3) AS ok',['t',a,'draft'])).rows[0].ok,false);checks++;
 }
 await db.exec("INSERT INTO \"SeniorsUserSuspension\" (\"id\",\"tenantId\",\"userId\") VALUES ('s','t','a');");
 assert.equal((await db.query("SELECT public.seniors_message_pair_allowed('t','a','b') AS ok")).rows[0].ok,false);checks++;
 assert.equal((await db.query("SELECT public.seniors_message_pair_allowed('t','p','tc') AS ok")).rows[0].ok,false);checks++;
 await db.exec("DELETE FROM \"SeniorsUserSuspension\"; UPDATE \"SeniorsStudentProfile\" SET \"classId\"='d' WHERE \"studentId\"='a';");
 assert.equal((await db.query("SELECT public.seniors_message_pair_allowed('t','a','b') AS ok")).rows[0].ok,false);checks++;
 assert.equal((await db.query("SELECT public.seniors_message_pair_allowed('t','p','tc') AS ok")).rows[0].ok,false);checks++;
 assert.equal((await db.query("SELECT public.seniors_message_pair_allowed('t','p','td') AS ok")).rows[0].ok,true);checks++;
 await db.exec("UPDATE \"Tenant\" SET \"status\"='suspended' WHERE \"id\"='t'");
 assert.equal((await db.query("SELECT public.seniors_message_pair_allowed('t','tc','td') AS ok")).rows[0].ok,false);checks++;
 await db.exec("SET ROLE anon;");
 await assert.rejects(db.query('SELECT * FROM public."SeniorsMessageRoom"'), /permission denied/);checks++;
 await assert.rejects(db.query("SELECT public.seniors_message_pair_allowed('t','a','b')"), /permission denied/);checks++;
 await db.exec("RESET ROLE; SET ROLE authenticated;");
 await assert.rejects(db.query('SELECT * FROM public."SeniorsMessageBlock"'), /permission denied/);checks++;
 await assert.rejects(db.query("SELECT public.seniors_message_topic_allowed('t','a','lesson')"), /permission denied/);checks++;
 await db.exec("RESET ROLE");
 await assert.rejects(db.query("INSERT INTO public.\"SeniorsMessageRoom\" (\"tenantId\",\"memberA\",\"memberB\",\"roomId\") VALUES ('t','a','ext','!bad:example.test')"), /foreign key/);checks++;
 for (const role of ['service_role','authenticator']) {
   await db.exec('SET ROLE '+role);
   await assert.rejects(db.query('SELECT * FROM public."SeniorsMessageRoom"'), /permission denied/);checks++;
   await assert.rejects(db.query("SELECT public.seniors_message_pair_allowed('t','a','b')"), /permission denied/);checks++;
   await db.exec('RESET ROLE');
 }
 console.log('PASS: '+checks+' live PostgreSQL-compatible policy assertions; all migrations applied, role/tenant/class/assignment/parent/topic/suspension/revocation and anon grants');
} finally {await db.close();}
