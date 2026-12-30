-- Additive Guardian Consent Ledger + Retention/Deletion Lifecycle tables.
-- DPDP-aligned: verifiable parental consent, immediate withdrawal, full history, no sensitive docs stored.

CREATE TABLE IF NOT EXISTS "SeniorsGuardianConsent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "guardianId" TEXT NOT NULL,
  "feature" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'granted',
  "noticeVersion" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "withdrawnAt" TIMESTAMP(3),
  "method" TEXT NOT NULL DEFAULT 'parent_portal',
  "recordedBy" TEXT NOT NULL,
  "evidenceRef" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SeniorsGuardianConsent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SeniorsGuardianConsent_feature_chk" CHECK ("feature" IN (
    'core_academic', 'live_ai', 'messaging', 'live_mic',
    'scheduled_materials', 'wellbeing_sharing', 'media_photos'
  )),
  CONSTRAINT "SeniorsGuardianConsent_status_chk" CHECK ("status" IN ('granted', 'withdrawn', 'expired')),
  CONSTRAINT "SeniorsGuardianConsent_method_chk" CHECK ("method" IN ('parent_portal', 'school_assisted_paper_recorded'))
);

-- At most one active (granted) consent per student + guardian + feature while preserving full history.
CREATE UNIQUE INDEX IF NOT EXISTS "SeniorsGuardianConsent_active_unique_idx"
  ON "SeniorsGuardianConsent"("tenantId", "studentId", "guardianId", "feature")
  WHERE "status" = 'granted';

CREATE INDEX IF NOT EXISTS "SeniorsGuardianConsent_tenantId_studentId_feature_status_idx"
  ON "SeniorsGuardianConsent"("tenantId", "studentId", "feature", "status");

CREATE INDEX IF NOT EXISTS "SeniorsGuardianConsent_tenantId_guardianId_studentId_idx"
  ON "SeniorsGuardianConsent"("tenantId", "guardianId", "studentId");

CREATE TABLE IF NOT EXISTS "SeniorsRetentionPolicy" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "academicDays" INTEGER NOT NULL DEFAULT 1825,
  "wellbeingDays" INTEGER NOT NULL DEFAULT 90,
  "aiDoubtDays" INTEGER NOT NULL DEFAULT 30,
  "mediaDays" INTEGER NOT NULL DEFAULT 365,
  "deletionSlaDays" INTEGER NOT NULL DEFAULT 30,
  "legalHoldDefault" BOOLEAN NOT NULL DEFAULT false,
  "noticeVersion" TEXT NOT NULL DEFAULT '2026-12-30-v1',
  "updatedBy" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SeniorsRetentionPolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SeniorsRetentionPolicy_tenantId_key"
  ON "SeniorsRetentionPolicy"("tenantId");

CREATE TABLE IF NOT EXISTS "SeniorsDeletionRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "requestedRole" TEXT NOT NULL DEFAULT 'parent',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "legalHold" BOOLEAN NOT NULL DEFAULT false,
  "legalHoldReason" TEXT NOT NULL DEFAULT '',
  "reason" TEXT NOT NULL DEFAULT '',
  "dryRunSummary" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "executionSummary" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "executedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SeniorsDeletionRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SeniorsDeletionRequest_status_chk" CHECK ("status" IN ('pending', 'approved', 'rejected', 'executed'))
);

CREATE INDEX IF NOT EXISTS "SeniorsDeletionRequest_tenantId_status_createdAt_idx"
  ON "SeniorsDeletionRequest"("tenantId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "SeniorsDeletionRequest_tenantId_studentId_idx"
  ON "SeniorsDeletionRequest"("tenantId", "studentId");
