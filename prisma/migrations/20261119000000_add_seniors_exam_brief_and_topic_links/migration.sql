-- AlterTable
ALTER TABLE "SeniorsExam" ADD COLUMN     "durationMinutes" INTEGER,
ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "passingMarks" INTEGER,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'scheduled',
ADD COLUMN     "totalMarks" INTEGER;

-- CreateTable
CREATE TABLE "SeniorsExamTopicLink" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsExamTopicLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeniorsExamTopicLink_tenantId_topicId_idx" ON "SeniorsExamTopicLink"("tenantId", "topicId");

-- CreateIndex
CREATE INDEX "SeniorsExamTopicLink_tenantId_examId_idx" ON "SeniorsExamTopicLink"("tenantId", "examId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsExamTopicLink_examId_topicId_key" ON "SeniorsExamTopicLink"("examId", "topicId");

-- CreateIndex
CREATE INDEX "SeniorsExam_tenantId_status_idx" ON "SeniorsExam"("tenantId", "status");

-- AddForeignKey
ALTER TABLE "SeniorsExamTopicLink" ADD CONSTRAINT "SeniorsExamTopicLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsExamTopicLink" ADD CONSTRAINT "SeniorsExamTopicLink_examId_fkey" FOREIGN KEY ("examId") REFERENCES "SeniorsExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsExamTopicLink" ADD CONSTRAINT "SeniorsExamTopicLink_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
