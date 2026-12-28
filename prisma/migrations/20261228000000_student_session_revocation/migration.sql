BEGIN;
CREATE TABLE "SeniorsRevokedStudentSession" (
  "tokenDigest" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "SeniorsRevokedStudentSession_expiresAt_idx"
  ON "SeniorsRevokedStudentSession" ("expiresAt");
ALTER TABLE "SeniorsRevokedStudentSession" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "SeniorsRevokedStudentSession" FROM PUBLIC;
DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE "SeniorsRevokedStudentSession" FROM %I', r);
    END IF;
  END LOOP;
END
$$;
COMMIT;
