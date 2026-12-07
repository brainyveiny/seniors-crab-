-- Phase 1B: Authentication, OTP Challenge, Session Revocation & Distributed Rate Limiting
-- Additive migration only. Does not drop, alter, or modify existing tables, columns, or rows.
-- Explicit PostgreSQL transaction boundary for atomic execution.

BEGIN;

CREATE TABLE "SeniorsAuthChallenge" (
    "id" TEXT NOT NULL,
    "tokenDigest" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tenantSlug" TEXT NOT NULL DEFAULT '',
    "otpDigest" TEXT NOT NULL DEFAULT '',
    "passwordHash" TEXT NOT NULL DEFAULT '',
    "eligibleUserIds" JSONB NOT NULL DEFAULT '[]',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "resendCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAuthChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SeniorsAuthChallenge_tokenDigest_key" ON "SeniorsAuthChallenge"("tokenDigest");
CREATE INDEX "SeniorsAuthChallenge_email_mode_purpose_createdAt_idx" ON "SeniorsAuthChallenge"("email", "mode", "purpose", "createdAt");
CREATE INDEX "SeniorsAuthChallenge_expiresAt_idx" ON "SeniorsAuthChallenge"("expiresAt");

CREATE TABLE "SeniorsRateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsRateLimitBucket_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "SeniorsRateLimitBucket_resetAt_idx" ON "SeniorsRateLimitBucket"("resetAt");

CREATE TABLE "SeniorsSessionVersion" (
    "subjectKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsSessionVersion_pkey" PRIMARY KEY ("subjectKey")
);

-- Defense-in-depth for Supabase PostgREST / GraphQL / Data API exposure:
-- 1. Enable RLS with zero permissive policies so non-bypass roles receive no rows.
-- 2. Revoke default public-schema table privileges from PUBLIC, anon, authenticated,
--    and service_role (Prisma connects exclusively as the table-owning backend role;
--    service_role carries BYPASSRLS so table privilege revocation is essential).
-- Compatible with both Supabase (where these roles exist) and vanilla PostgreSQL.

ALTER TABLE "SeniorsAuthChallenge" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SeniorsRateLimitBucket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SeniorsSessionVersion" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "SeniorsAuthChallenge" FROM PUBLIC;
REVOKE ALL ON TABLE "SeniorsRateLimitBucket" FROM PUBLIC;
REVOKE ALL ON TABLE "SeniorsSessionVersion" FROM PUBLIC;

DO $$
DECLARE
  r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE "SeniorsAuthChallenge" FROM %I', r);
      EXECUTE format('REVOKE ALL ON TABLE "SeniorsRateLimitBucket" FROM %I', r);
      EXECUTE format('REVOKE ALL ON TABLE "SeniorsSessionVersion" FROM %I', r);
    END IF;
  END LOOP;
END
$$;

COMMIT;
