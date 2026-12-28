BEGIN;
ALTER TABLE public."PlatformUser" ADD CONSTRAINT "PlatformUser_tenantId_id_key" UNIQUE ("tenantId","id");
-- Registry is metadata only. The Matrix homeserver stores encrypted events.
CREATE TABLE "SeniorsMessageRoom" (
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "memberA" TEXT NOT NULL,
  "memberB" TEXT NOT NULL,
  "roomId" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("tenantId", "memberA", "memberB"),
  FOREIGN KEY ("tenantId","memberA") REFERENCES "PlatformUser"("tenantId","id") ON DELETE CASCADE,
  FOREIGN KEY ("tenantId","memberB") REFERENCES "PlatformUser"("tenantId","id") ON DELETE CASCADE,
  CHECK ("memberA" < "memberB"), CHECK (char_length("roomId") BETWEEN 2 AND 255)
);
CREATE TABLE "SeniorsMessageBlock" (
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "actorId" TEXT NOT NULL,
  "peerId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("tenantId", "actorId", "peerId"),
  FOREIGN KEY ("tenantId","actorId") REFERENCES "PlatformUser"("tenantId","id") ON DELETE CASCADE,
  FOREIGN KEY ("tenantId","peerId") REFERENCES "PlatformUser"("tenantId","id") ON DELETE CASCADE,
  CHECK ("actorId" <> "peerId")
);
-- Every lookup evaluates live school/role/suspension/class/subject/parent relations.
CREATE FUNCTION public.seniors_message_pair_allowed(t TEXT, a TEXT, b TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO pg_catalog,public AS $$
WITH eligible AS (
 SELECT u."id",u."userType" FROM public."PlatformUser" u
 JOIN public."Tenant" s ON s."id"=u."tenantId" AND s."status"='active'
 WHERE u."tenantId"=t AND u."id" IN (a,b)
 AND u."userType" IN ('student','teacher','parent')
 AND NOT EXISTS (SELECT 1 FROM public."SeniorsUserSuspension" su WHERE su."userId"=u."id")
), student_classes AS (
 SELECT p."studentId" AS uid,p."classId" AS cid FROM public."SeniorsStudentProfile" p
 JOIN public."SeniorsClass" c ON c."id"=p."classId" AND c."tenantId"=t
 JOIN public."PlatformUser" u ON u."id"=p."studentId" AND u."tenantId"=t AND u."userType"='student'
 WHERE p."tenantId"=t AND NOT EXISTS (SELECT 1 FROM public."SeniorsUserSuspension" su WHERE su."userId"=u."id")
), teacher_classes AS (
 SELECT x."teacherId" AS uid,x."classId" AS cid FROM public."SeniorsTeacherAssignment" x
 JOIN public."SeniorsClass" c ON c."id"=x."classId" AND c."tenantId"=t
 JOIN public."SeniorsSubject" s ON s."id"=x."subjectId" AND s."tenantId"=t AND s."classId"=c."id"
 JOIN public."PlatformUser" u ON u."id"=x."teacherId" AND u."tenantId"=t AND u."userType"='teacher'
 WHERE x."tenantId"=t
), parent_classes AS (
 SELECT p."parentId" AS uid,c.cid FROM public."SeniorsParentChild" p
 JOIN student_classes c ON c.uid=p."studentId" JOIN public."PlatformUser" u ON u."id"=p."parentId" AND u."tenantId"=t AND u."userType"='parent' WHERE p."tenantId"=t
), scoped AS (
 SELECT * FROM student_classes UNION SELECT * FROM teacher_classes UNION SELECT * FROM parent_classes
)
SELECT EXISTS (
 SELECT 1 FROM eligible x CROSS JOIN eligible y
 WHERE a<>b AND x."id"=a AND y."id"=b
 AND ((x."userType"='teacher' AND y."userType"='teacher') OR
   ((x."userType"='student' AND y."userType"='student') OR
    (x."userType"='teacher' AND y."userType" IN ('student','parent')) OR
    (y."userType"='teacher' AND x."userType" IN ('student','parent')))
   AND EXISTS (SELECT 1 FROM scoped p JOIN scoped q USING(cid) WHERE p.uid=a AND q.uid=b))
);
$$;
-- A link is only metadata; both parties independently need a published topic.
CREATE FUNCTION public.seniors_message_topic_allowed(t TEXT, a TEXT, topic TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO pg_catalog,public AS $$
SELECT EXISTS (
 SELECT 1 FROM public."PlatformUser" u
 JOIN public."Tenant" tenant ON tenant."id"=t AND tenant."status"='active'
 JOIN public."SeniorsTopic" x ON x."id"=topic AND x."tenantId"=t AND x."contentStatus"='published' AND x."publishedAt" IS NOT NULL
 JOIN public."SeniorsAcademicYear" yr ON yr."id"=x."academicYearId" AND yr."tenantId"=t AND yr."isActive" AND NOT yr."isArchived"
 JOIN public."SeniorsChapter" ch ON ch."id"=x."chapterId" AND ch."tenantId"=t
 JOIN public."SeniorsSubject" s ON s."id"=ch."subjectId" AND s."tenantId"=t
 JOIN public."SeniorsClass" c ON c."id"=s."classId" AND c."tenantId"=t
 WHERE u."id"=a AND u."tenantId"=t AND NOT EXISTS (SELECT 1 FROM public."SeniorsUserSuspension" su WHERE su."userId"=a)
 AND (
 (u."userType"='teacher' AND EXISTS (SELECT 1 FROM public."SeniorsTeacherAssignment" ta WHERE ta."tenantId"=t AND ta."teacherId"=a AND ta."classId"=c."id" AND ta."subjectId"=s."id"))
 OR (u."userType"='student' AND EXISTS (SELECT 1 FROM public."SeniorsStudentProfile" p WHERE p."tenantId"=t AND p."studentId"=a AND p."classId"=c."id"))
 OR (u."userType"='parent' AND EXISTS (SELECT 1 FROM public."SeniorsParentChild" pc JOIN public."SeniorsStudentProfile" p ON p."studentId"=pc."studentId" AND p."tenantId"=t AND p."classId"=c."id" JOIN public."PlatformUser" child ON child."id"=pc."studentId" AND child."tenantId"=t AND child."userType"='student' WHERE pc."tenantId"=t AND pc."parentId"=a AND NOT EXISTS (SELECT 1 FROM public."SeniorsUserSuspension" su WHERE su."userId"=child."id")))
 ));
$$;
ALTER TABLE public."SeniorsMessageRoom" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SeniorsMessageBlock" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."SeniorsMessageRoom",public."SeniorsMessageBlock" FROM PUBLIC;
REVOKE ALL ON FUNCTION public.seniors_message_pair_allowed(TEXT,TEXT,TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.seniors_message_topic_allowed(TEXT,TEXT,TEXT) FROM PUBLIC;
-- Supabase default grants are explicit; remove them when those roles exist.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
   REVOKE ALL ON public."SeniorsMessageRoom",public."SeniorsMessageBlock" FROM anon;
   REVOKE ALL ON FUNCTION public.seniors_message_pair_allowed(TEXT,TEXT,TEXT),public.seniors_message_topic_allowed(TEXT,TEXT,TEXT) FROM anon;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
   REVOKE ALL ON public."SeniorsMessageRoom",public."SeniorsMessageBlock" FROM authenticated;
   REVOKE ALL ON FUNCTION public.seniors_message_pair_allowed(TEXT,TEXT,TEXT),public.seniors_message_topic_allowed(TEXT,TEXT,TEXT) FROM authenticated;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticator') THEN
   REVOKE ALL ON public."SeniorsMessageRoom",public."SeniorsMessageBlock" FROM authenticator;
   REVOKE ALL ON FUNCTION public.seniors_message_pair_allowed(TEXT,TEXT,TEXT),public.seniors_message_topic_allowed(TEXT,TEXT,TEXT) FROM authenticator;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
   REVOKE ALL ON public."SeniorsMessageRoom",public."SeniorsMessageBlock" FROM service_role;
   REVOKE ALL ON FUNCTION public.seniors_message_pair_allowed(TEXT,TEXT,TEXT),public.seniors_message_topic_allowed(TEXT,TEXT,TEXT) FROM service_role;
 END IF;
END $$;
COMMIT;
