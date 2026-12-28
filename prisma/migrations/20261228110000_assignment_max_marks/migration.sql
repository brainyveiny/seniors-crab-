BEGIN;
ALTER TABLE "SeniorsAssignment" ADD COLUMN "maxMarks" INTEGER;
ALTER TABLE "SeniorsAssignment" ADD CONSTRAINT "SeniorsAssignment_maxMarks_check" CHECK ("maxMarks" IS NULL OR "maxMarks" BETWEEN 1 AND 10000);
ALTER TABLE "SeniorsQuizAttempt" ADD COLUMN "quizVersion" TIMESTAMP(3);
COMMIT;
