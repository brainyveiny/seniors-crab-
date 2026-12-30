-- Additive TOTP MFA columns for individual PlatformSuperAdmin accounts.
-- Existing rows remain unenrolled (mfaEnabled = false) until verified enrollment.
ALTER TABLE "PlatformSuperAdmin"
  ADD COLUMN IF NOT EXISTS "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "mfaSecretEncrypted" TEXT,
  ADD COLUMN IF NOT EXISTS "mfaPendingEncrypted" TEXT,
  ADD COLUMN IF NOT EXISTS "mfaEnrolledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "mfaRecoveryCodeHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "mfaLastUsedCounter" INTEGER;
