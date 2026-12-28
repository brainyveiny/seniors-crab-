BEGIN;
CREATE TABLE "SeniorsScheduledMaterial" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "topicId" TEXT NOT NULL REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('note', 'question_paper')),
  "title" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "releaseAt" TIMESTAMP(3) NOT NULL,
  "closeAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "ciphertext" BYTEA NOT NULL,
  "iv" BYTEA NOT NULL CHECK (octet_length("iv") = 12),
  "key" BYTEA NOT NULL CHECK (octet_length("key") = 32),
  "sizeBytes" INTEGER NOT NULL CHECK ("sizeBytes" BETWEEN 5 AND 2097152),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (octet_length("ciphertext") = "sizeBytes" + 16),
  CHECK ("closeAt" IS NULL OR "closeAt" > "releaseAt"),
  CHECK ("kind" <> 'question_paper' OR "closeAt" IS NOT NULL)
);
CREATE INDEX "SeniorsScheduledMaterial_topicId_revokedAt_releaseAt_idx"
  ON "SeniorsScheduledMaterial" ("topicId","revokedAt","releaseAt");
ALTER TABLE "SeniorsScheduledMaterial" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "SeniorsScheduledMaterial" FROM PUBLIC;
DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','authenticator','service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE "SeniorsScheduledMaterial" FROM %I', r);
    END IF;
  END LOOP;
END
$$;
COMMIT;
