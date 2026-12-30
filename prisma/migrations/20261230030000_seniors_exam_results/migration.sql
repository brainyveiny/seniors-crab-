-- Additive Exam Marks Ledger table (SeniorsExamResult).
-- Single authoritative record shared by Teacher, School Admin, Student, and Parent report card.
CREATE TABLE IF NOT EXISTS "SeniorsExamResult" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "examId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "marksObtained" DOUBLE PRECISION NOT NULL,
  "maxMarks" DOUBLE PRECISION NOT NULL,
  "grade" TEXT NOT NULL DEFAULT '',
  "remarks" TEXT NOT NULL DEFAULT '',
  "enteredBy" TEXT NOT NULL,
  "enteredByName" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "publishedAt" TIMESTAMP(3),
  "publishedBy" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SeniorsExamResult_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SeniorsExamResult_marks_range_chk" CHECK ("maxMarks" > 0 AND "marksObtained" >= 0 AND "marksObtained" <= "maxMarks"),
  CONSTRAINT "SeniorsExamResult_status_chk" CHECK ("status" IN ('draft', 'published')),
  CONSTRAINT "SeniorsExamResult_examId_fkey" FOREIGN KEY ("examId") REFERENCES "SeniorsExam"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "SeniorsExamResult_examId_studentId_subject_key"
  ON "SeniorsExamResult"("examId", "studentId", "subject");

CREATE INDEX IF NOT EXISTS "SeniorsExamResult_tenantId_examId_status_idx"
  ON "SeniorsExamResult"("tenantId", "examId", "status");

CREATE INDEX IF NOT EXISTS "SeniorsExamResult_tenantId_studentId_status_idx"
  ON "SeniorsExamResult"("tenantId", "studentId", "status");
