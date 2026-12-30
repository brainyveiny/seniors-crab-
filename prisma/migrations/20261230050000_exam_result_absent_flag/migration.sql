-- Additive absent-vs-zero flag on SeniorsExamResult.
-- Distinguishes absent ("AB") from an actual score of 0 marks.
ALTER TABLE "SeniorsExamResult"
  ADD COLUMN IF NOT EXISTS "isAbsent" BOOLEAN NOT NULL DEFAULT false;
