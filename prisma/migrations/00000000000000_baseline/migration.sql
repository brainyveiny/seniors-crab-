-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "PlatformSuperAdmin" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "PlatformSuperAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformAuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorEmail" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "tenantId" TEXT,
    "tenantSlug" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL DEFAULT '',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "subdomain" TEXT NOT NULL DEFAULT '',
    "customDomain" TEXT,
    "platformName" TEXT NOT NULL DEFAULT 'Your Academy',
    "ownerName" TEXT NOT NULL DEFAULT '',
    "userType" TEXT,
    "brandColor" TEXT NOT NULL DEFAULT 'indigo',
    "teachingSubjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "initialized" BOOLEAN NOT NULL DEFAULT false,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "activeTemplateId" TEXT,
    "enabledProducts" TEXT[] DEFAULT ARRAY['academy']::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'active',
    "suspendedReason" TEXT NOT NULL DEFAULT '',
    "contactName" TEXT NOT NULL DEFAULT '',
    "contactEmail" TEXT NOT NULL DEFAULT '',
    "contactPhone" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAcademicYear" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAcademicYear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsClass" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "section" TEXT NOT NULL DEFAULT '',
    "board" TEXT NOT NULL DEFAULT 'CBSE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTeacherAssignment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsTeacherAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsStudentProfile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "rollNumber" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsStudentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsJoinRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "passwordHash" TEXT NOT NULL,
    "requestedClassLabel" TEXT NOT NULL DEFAULT '',
    "rollNumber" TEXT NOT NULL DEFAULT '',
    "requestedSubject" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "approvedUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsJoinRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTimetableSlot" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL DEFAULT '',
    "teacherName" TEXT NOT NULL DEFAULT '',
    "room" TEXT NOT NULL DEFAULT '',
    "isBreak" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsTimetableSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsPersonalTimetableSlot" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL DEFAULT '',
    "teacherName" TEXT NOT NULL DEFAULT '',
    "room" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "isBreak" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsPersonalTimetableSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsSubject" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsChapter" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "number" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsChapter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTopic" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "number" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "learningObjective" TEXT NOT NULL DEFAULT '',
    "teacherExplanation" TEXT NOT NULL DEFAULT '',
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "diagramUrl" TEXT NOT NULL DEFAULT '',
    "diagrams" JSONB NOT NULL DEFAULT '[]',
    "contentStatus" TEXT NOT NULL DEFAULT 'missing',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "markingScheme" TEXT NOT NULL DEFAULT '',
    "answerFormat" TEXT NOT NULL DEFAULT '',
    "revisionChecklist" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "draftLearningObjective" TEXT NOT NULL DEFAULT '',
    "draftTeacherExplanation" TEXT NOT NULL DEFAULT '',
    "draftKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "draftDiagramUrl" TEXT NOT NULL DEFAULT '',
    "draftDiagrams" JSONB NOT NULL DEFAULT '[]',
    "draftContentStatus" TEXT NOT NULL DEFAULT '',
    "draftMarkingScheme" TEXT NOT NULL DEFAULT '',
    "draftAnswerFormat" TEXT NOT NULL DEFAULT '',
    "draftRevisionChecklist" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "draftUpdatedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTopicContent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "fileUrl" TEXT NOT NULL DEFAULT '',
    "uploadedById" TEXT,
    "uploadedByName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'published',
    "bodyFormat" TEXT NOT NULL DEFAULT 'html',
    "publishedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsTopicContent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsMediaFile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL DEFAULT '',
    "mimeType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsMediaFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAssignment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "subjectName" TEXT NOT NULL DEFAULT '',
    "chapterName" TEXT NOT NULL DEFAULT '',
    "targetClassId" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "attachmentUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdById" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAssignmentTopicLink" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,

    CONSTRAINT "SeniorsAssignmentTopicLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAssignmentSubmission" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "answerText" TEXT NOT NULL DEFAULT '',
    "attachmentUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "score" DOUBLE PRECISION,
    "feedback" TEXT NOT NULL DEFAULT '',
    "gradedAt" TIMESTAMP(3),
    "gradedByName" TEXT NOT NULL DEFAULT '',
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAssignmentSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsQuiz" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "questions" JSONB NOT NULL DEFAULT '[]',
    "draftTitle" TEXT NOT NULL DEFAULT '',
    "draftQuestions" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'published',
    "draftUpdatedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsQuiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsQuizAttempt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "quizId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "maxScore" DOUBLE PRECISION,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsQuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsExam" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL DEFAULT '',
    "examAt" TIMESTAMP(3) NOT NULL,
    "targetClassId" TEXT,
    "className" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsExam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAnnouncement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'megaphone',
    "source" TEXT NOT NULL DEFAULT 'teacher',
    "audienceType" TEXT NOT NULL DEFAULT 'all',
    "audienceRoles" JSONB NOT NULL DEFAULT '["student","teacher","parent"]',
    "targetClassIds" JSONB NOT NULL DEFAULT '[]',
    "targetUserIds" JSONB NOT NULL DEFAULT '[]',
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAnnouncement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTeacherUpdate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "teacherName" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "avatarUrl" TEXT NOT NULL DEFAULT '',
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsTeacherUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAiThread" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "topicId" TEXT,
    "title" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAiThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAiMessage" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsAiMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsStudentGamification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastActiveDate" TEXT NOT NULL DEFAULT '',
    "coins" INTEGER NOT NULL DEFAULT 0,
    "totalCoins" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsStudentGamification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsGamificationEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsGamificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTopicProgress" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "progressPercent" INTEGER NOT NULL DEFAULT 0,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "lastVisitedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsTopicProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsParentChild" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsParentChild_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsAttendance" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'present',
    "markedById" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsLeaveRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "adminNote" TEXT NOT NULL DEFAULT '',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsLeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsFeeRecord" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'tuition',
    "amount" DOUBLE PRECISION NOT NULL,
    "dueDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'due',
    "paidAt" TIMESTAMP(3),
    "receiptNo" TEXT NOT NULL DEFAULT '',
    "paymentLink" TEXT NOT NULL DEFAULT '',
    "isOptional" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsFeeRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTransportRoute" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vehicleNo" TEXT NOT NULL DEFAULT '',
    "driverName" TEXT NOT NULL DEFAULT '',
    "driverPhone" TEXT NOT NULL DEFAULT '',
    "stops" JSONB NOT NULL DEFAULT '[]',
    "feePaymentLink" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsTransportRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsStudentTransport" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "stopName" TEXT NOT NULL DEFAULT '',
    "pickupTime" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsStudentTransport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTransportUpdateRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "routeId" TEXT,
    "stopName" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "adminNote" TEXT NOT NULL DEFAULT '',
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsTransportUpdateRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsServiceCatalog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "items" JSONB NOT NULL DEFAULT '[]',
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsServiceCatalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsServiceSelection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "catalogId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "selections" JSONB NOT NULL DEFAULT '[]',
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "adminNote" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsServiceSelection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsSchoolSettings" (
    "tenantId" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL DEFAULT '',
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "primaryColor" TEXT NOT NULL DEFAULT '#2563EB',
    "tagline" TEXT NOT NULL DEFAULT '',
    "markingScheme" TEXT NOT NULL DEFAULT '',
    "answerFormat" TEXT NOT NULL DEFAULT '',
    "academicCalendar" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsSchoolSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "SeniorsAnalyticsEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "userId" TEXT,
    "role" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsAnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformUser" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "source" TEXT NOT NULL DEFAULT 'admin',
    "phone" TEXT NOT NULL DEFAULT '',
    "isInternational" BOOLEAN NOT NULL DEFAULT false,
    "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "userType" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "PlatformUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsContentEmbedding" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "sourceLabel" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "dims" INTEGER NOT NULL,
    "embedding" DOUBLE PRECISION[],
    "contentHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsContentEmbedding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsBriefArticle" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "coverImageUrl" TEXT NOT NULL DEFAULT '',
    "readMinutes" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "authorId" TEXT,
    "authorName" TEXT NOT NULL DEFAULT '',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsBriefArticle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTeacherObservation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "teacherName" TEXT NOT NULL DEFAULT '',
    "studentId" TEXT NOT NULL,
    "classId" TEXT,
    "subjectName" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT 'note',
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsTeacherObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsUserSuspension" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "suspendedById" TEXT,
    "suspendedByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsUserSuspension_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsTopicVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "createdById" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsTopicVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsPilotRequest" (
    "id" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactRole" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "board" TEXT NOT NULL DEFAULT '',
    "studentCount" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'new',
    "adminNotes" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsPilotRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsMasterTopic" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL,
    "gradeLabel" TEXT NOT NULL DEFAULT '',
    "chapterName" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "learningObjective" TEXT NOT NULL DEFAULT '',
    "teacherExplanation" TEXT NOT NULL DEFAULT '',
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "markingScheme" TEXT NOT NULL DEFAULT '',
    "answerFormat" TEXT NOT NULL DEFAULT '',
    "revisionChecklist" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "blocks" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL DEFAULT '',
    "authorRole" TEXT NOT NULL DEFAULT 'teacher',
    "reviewNote" TEXT NOT NULL DEFAULT '',
    "reviewedById" TEXT,
    "reviewedByName" TEXT NOT NULL DEFAULT '',
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "sourceTopicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeniorsMasterTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeniorsMasterTopicUsage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "masterTopicId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "appliedById" TEXT,
    "appliedByName" TEXT NOT NULL DEFAULT '',
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeniorsMasterTopicUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSuperAdmin_email_key" ON "PlatformSuperAdmin"("email");

-- CreateIndex
CREATE INDEX "PlatformAuditLog_createdAt_idx" ON "PlatformAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "PlatformAuditLog_tenantId_createdAt_idx" ON "PlatformAuditLog"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_customDomain_key" ON "Tenant"("customDomain");

-- CreateIndex
CREATE INDEX "SeniorsAcademicYear_tenantId_isActive_idx" ON "SeniorsAcademicYear"("tenantId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsAcademicYear_tenantId_label_key" ON "SeniorsAcademicYear"("tenantId", "label");

-- CreateIndex
CREATE INDEX "SeniorsClass_tenantId_idx" ON "SeniorsClass"("tenantId");

-- CreateIndex
CREATE INDEX "SeniorsTeacherAssignment_tenantId_teacherId_idx" ON "SeniorsTeacherAssignment"("tenantId", "teacherId");

-- CreateIndex
CREATE INDEX "SeniorsTeacherAssignment_tenantId_classId_idx" ON "SeniorsTeacherAssignment"("tenantId", "classId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsTeacherAssignment_teacherId_classId_subjectId_key" ON "SeniorsTeacherAssignment"("teacherId", "classId", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsStudentProfile_studentId_key" ON "SeniorsStudentProfile"("studentId");

-- CreateIndex
CREATE INDEX "SeniorsStudentProfile_tenantId_classId_idx" ON "SeniorsStudentProfile"("tenantId", "classId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsStudentProfile_tenantId_studentId_key" ON "SeniorsStudentProfile"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsJoinRequest_tenantId_status_idx" ON "SeniorsJoinRequest"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SeniorsJoinRequest_tenantId_email_idx" ON "SeniorsJoinRequest"("tenantId", "email");

-- CreateIndex
CREATE INDEX "SeniorsJoinRequest_tenantId_role_status_idx" ON "SeniorsJoinRequest"("tenantId", "role", "status");

-- CreateIndex
CREATE INDEX "SeniorsTimetableSlot_tenantId_classId_dayOfWeek_idx" ON "SeniorsTimetableSlot"("tenantId", "classId", "dayOfWeek");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsTimetableSlot_classId_dayOfWeek_periodIndex_key" ON "SeniorsTimetableSlot"("classId", "dayOfWeek", "periodIndex");

-- CreateIndex
CREATE INDEX "SeniorsPersonalTimetableSlot_tenantId_studentId_dayOfWeek_idx" ON "SeniorsPersonalTimetableSlot"("tenantId", "studentId", "dayOfWeek");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsPersonalTimetableSlot_studentId_dayOfWeek_startTime_key" ON "SeniorsPersonalTimetableSlot"("studentId", "dayOfWeek", "startTime");

-- CreateIndex
CREATE INDEX "SeniorsSubject_tenantId_classId_idx" ON "SeniorsSubject"("tenantId", "classId");

-- CreateIndex
CREATE INDEX "SeniorsChapter_tenantId_subjectId_idx" ON "SeniorsChapter"("tenantId", "subjectId");

-- CreateIndex
CREATE INDEX "SeniorsTopic_tenantId_chapterId_idx" ON "SeniorsTopic"("tenantId", "chapterId");

-- CreateIndex
CREATE INDEX "SeniorsTopic_tenantId_academicYearId_idx" ON "SeniorsTopic"("tenantId", "academicYearId");

-- CreateIndex
CREATE INDEX "SeniorsTopic_tenantId_contentStatus_idx" ON "SeniorsTopic"("tenantId", "contentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsTopic_tenantId_slug_academicYearId_key" ON "SeniorsTopic"("tenantId", "slug", "academicYearId");

-- CreateIndex
CREATE INDEX "SeniorsTopicContent_tenantId_topicId_idx" ON "SeniorsTopicContent"("tenantId", "topicId");

-- CreateIndex
CREATE INDEX "SeniorsTopicContent_tenantId_contentType_idx" ON "SeniorsTopicContent"("tenantId", "contentType");

-- CreateIndex
CREATE INDEX "SeniorsTopicContent_tenantId_updatedAt_idx" ON "SeniorsTopicContent"("tenantId", "updatedAt");

-- CreateIndex
CREATE INDEX "SeniorsMediaFile_tenantId_createdAt_idx" ON "SeniorsMediaFile"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "SeniorsAssignment_tenantId_dueAt_idx" ON "SeniorsAssignment"("tenantId", "dueAt");

-- CreateIndex
CREATE INDEX "SeniorsAssignment_tenantId_targetClassId_idx" ON "SeniorsAssignment"("tenantId", "targetClassId");

-- CreateIndex
CREATE INDEX "SeniorsAssignment_tenantId_createdAt_idx" ON "SeniorsAssignment"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsAssignmentTopicLink_assignmentId_topicId_key" ON "SeniorsAssignmentTopicLink"("assignmentId", "topicId");

-- CreateIndex
CREATE INDEX "SeniorsAssignmentSubmission_tenantId_studentId_idx" ON "SeniorsAssignmentSubmission"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsAssignmentSubmission_tenantId_status_idx" ON "SeniorsAssignmentSubmission"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsAssignmentSubmission_assignmentId_studentId_key" ON "SeniorsAssignmentSubmission"("assignmentId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsQuiz_tenantId_topicId_idx" ON "SeniorsQuiz"("tenantId", "topicId");

-- CreateIndex
CREATE INDEX "SeniorsQuiz_tenantId_createdAt_idx" ON "SeniorsQuiz"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "SeniorsQuizAttempt_tenantId_studentId_submittedAt_idx" ON "SeniorsQuizAttempt"("tenantId", "studentId", "submittedAt");

-- CreateIndex
CREATE INDEX "SeniorsQuizAttempt_quizId_studentId_idx" ON "SeniorsQuizAttempt"("quizId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsExam_tenantId_examAt_idx" ON "SeniorsExam"("tenantId", "examAt");

-- CreateIndex
CREATE INDEX "SeniorsExam_tenantId_targetClassId_examAt_idx" ON "SeniorsExam"("tenantId", "targetClassId", "examAt");

-- CreateIndex
CREATE INDEX "SeniorsAnnouncement_tenantId_publishedAt_idx" ON "SeniorsAnnouncement"("tenantId", "publishedAt");

-- CreateIndex
CREATE INDEX "SeniorsAnnouncement_tenantId_source_publishedAt_idx" ON "SeniorsAnnouncement"("tenantId", "source", "publishedAt");

-- CreateIndex
CREATE INDEX "SeniorsTeacherUpdate_tenantId_publishedAt_idx" ON "SeniorsTeacherUpdate"("tenantId", "publishedAt");

-- CreateIndex
CREATE INDEX "SeniorsAiThread_tenantId_studentId_updatedAt_idx" ON "SeniorsAiThread"("tenantId", "studentId", "updatedAt");

-- CreateIndex
CREATE INDEX "SeniorsAiThread_tenantId_topicId_idx" ON "SeniorsAiThread"("tenantId", "topicId");

-- CreateIndex
CREATE INDEX "SeniorsAiMessage_threadId_createdAt_idx" ON "SeniorsAiMessage"("threadId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsStudentGamification_studentId_key" ON "SeniorsStudentGamification"("studentId");

-- CreateIndex
CREATE INDEX "SeniorsStudentGamification_tenantId_currentStreak_idx" ON "SeniorsStudentGamification"("tenantId", "currentStreak");

-- CreateIndex
CREATE INDEX "SeniorsStudentGamification_tenantId_coins_idx" ON "SeniorsStudentGamification"("tenantId", "coins");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsStudentGamification_tenantId_studentId_key" ON "SeniorsStudentGamification"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsGamificationEvent_tenantId_studentId_day_idx" ON "SeniorsGamificationEvent"("tenantId", "studentId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsGamificationEvent_tenantId_studentId_day_kind_key" ON "SeniorsGamificationEvent"("tenantId", "studentId", "day", "kind");

-- CreateIndex
CREATE INDEX "SeniorsTopicProgress_tenantId_studentId_idx" ON "SeniorsTopicProgress"("tenantId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsTopicProgress_topicId_studentId_key" ON "SeniorsTopicProgress"("topicId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsParentChild_tenantId_parentId_idx" ON "SeniorsParentChild"("tenantId", "parentId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsParentChild_parentId_studentId_key" ON "SeniorsParentChild"("parentId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsAttendance_tenantId_studentId_date_idx" ON "SeniorsAttendance"("tenantId", "studentId", "date");

-- CreateIndex
CREATE INDEX "SeniorsAttendance_tenantId_date_idx" ON "SeniorsAttendance"("tenantId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsAttendance_tenantId_studentId_date_key" ON "SeniorsAttendance"("tenantId", "studentId", "date");

-- CreateIndex
CREATE INDEX "SeniorsLeaveRequest_tenantId_status_idx" ON "SeniorsLeaveRequest"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SeniorsLeaveRequest_tenantId_studentId_idx" ON "SeniorsLeaveRequest"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsLeaveRequest_tenantId_parentId_idx" ON "SeniorsLeaveRequest"("tenantId", "parentId");

-- CreateIndex
CREATE INDEX "SeniorsFeeRecord_tenantId_studentId_idx" ON "SeniorsFeeRecord"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsFeeRecord_tenantId_status_idx" ON "SeniorsFeeRecord"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SeniorsTransportRoute_tenantId_isActive_idx" ON "SeniorsTransportRoute"("tenantId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsStudentTransport_studentId_key" ON "SeniorsStudentTransport"("studentId");

-- CreateIndex
CREATE INDEX "SeniorsStudentTransport_tenantId_routeId_idx" ON "SeniorsStudentTransport"("tenantId", "routeId");

-- CreateIndex
CREATE INDEX "SeniorsTransportUpdateRequest_tenantId_status_idx" ON "SeniorsTransportUpdateRequest"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SeniorsTransportUpdateRequest_tenantId_studentId_idx" ON "SeniorsTransportUpdateRequest"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsServiceCatalog_tenantId_type_idx" ON "SeniorsServiceCatalog"("tenantId", "type");

-- CreateIndex
CREATE INDEX "SeniorsServiceCatalog_tenantId_type_isOpen_idx" ON "SeniorsServiceCatalog"("tenantId", "type", "isOpen");

-- CreateIndex
CREATE INDEX "SeniorsServiceSelection_tenantId_studentId_idx" ON "SeniorsServiceSelection"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "SeniorsServiceSelection_tenantId_type_idx" ON "SeniorsServiceSelection"("tenantId", "type");

-- CreateIndex
CREATE INDEX "SeniorsServiceSelection_tenantId_status_idx" ON "SeniorsServiceSelection"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SeniorsAnalyticsEvent_tenantId_eventType_idx" ON "SeniorsAnalyticsEvent"("tenantId", "eventType");

-- CreateIndex
CREATE INDEX "SeniorsAnalyticsEvent_tenantId_createdAt_idx" ON "SeniorsAnalyticsEvent"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "SeniorsAnalyticsEvent_tenantId_userId_idx" ON "SeniorsAnalyticsEvent"("tenantId", "userId");

-- CreateIndex
CREATE INDEX "SeniorsAnalyticsEvent_tenantId_role_createdAt_idx" ON "SeniorsAnalyticsEvent"("tenantId", "role", "createdAt");

-- CreateIndex
CREATE INDEX "PlatformUser_tenantId_userType_idx" ON "PlatformUser"("tenantId", "userType");

-- CreateIndex
CREATE INDEX "SeniorsContentEmbedding_tenantId_topicId_idx" ON "SeniorsContentEmbedding"("tenantId", "topicId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsContentEmbedding_topicId_chunkIndex_key" ON "SeniorsContentEmbedding"("topicId", "chunkIndex");

-- CreateIndex
CREATE INDEX "SeniorsBriefArticle_tenantId_status_publishedAt_idx" ON "SeniorsBriefArticle"("tenantId", "status", "publishedAt");

-- CreateIndex
CREATE INDEX "SeniorsBriefArticle_tenantId_category_idx" ON "SeniorsBriefArticle"("tenantId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsBriefArticle_tenantId_slug_key" ON "SeniorsBriefArticle"("tenantId", "slug");

-- CreateIndex
CREATE INDEX "SeniorsTeacherObservation_tenantId_studentId_createdAt_idx" ON "SeniorsTeacherObservation"("tenantId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "SeniorsTeacherObservation_tenantId_teacherId_createdAt_idx" ON "SeniorsTeacherObservation"("tenantId", "teacherId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsUserSuspension_userId_key" ON "SeniorsUserSuspension"("userId");

-- CreateIndex
CREATE INDEX "SeniorsUserSuspension_tenantId_idx" ON "SeniorsUserSuspension"("tenantId");

-- CreateIndex
CREATE INDEX "SeniorsTopicVersion_tenantId_topicId_createdAt_idx" ON "SeniorsTopicVersion"("tenantId", "topicId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsTopicVersion_topicId_version_key" ON "SeniorsTopicVersion"("topicId", "version");

-- CreateIndex
CREATE INDEX "SeniorsPilotRequest_status_createdAt_idx" ON "SeniorsPilotRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SeniorsPilotRequest_email_idx" ON "SeniorsPilotRequest"("email");

-- CreateIndex
CREATE INDEX "SeniorsMasterTopic_tenantId_status_idx" ON "SeniorsMasterTopic"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SeniorsMasterTopic_tenantId_subjectName_idx" ON "SeniorsMasterTopic"("tenantId", "subjectName");

-- CreateIndex
CREATE INDEX "SeniorsMasterTopic_tenantId_authorId_idx" ON "SeniorsMasterTopic"("tenantId", "authorId");

-- CreateIndex
CREATE UNIQUE INDEX "SeniorsMasterTopicUsage_topicId_key" ON "SeniorsMasterTopicUsage"("topicId");

-- CreateIndex
CREATE INDEX "SeniorsMasterTopicUsage_tenantId_masterTopicId_idx" ON "SeniorsMasterTopicUsage"("tenantId", "masterTopicId");

-- AddForeignKey
ALTER TABLE "SeniorsAcademicYear" ADD CONSTRAINT "SeniorsAcademicYear_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsClass" ADD CONSTRAINT "SeniorsClass_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherAssignment" ADD CONSTRAINT "SeniorsTeacherAssignment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherAssignment" ADD CONSTRAINT "SeniorsTeacherAssignment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherAssignment" ADD CONSTRAINT "SeniorsTeacherAssignment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "SeniorsClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherAssignment" ADD CONSTRAINT "SeniorsTeacherAssignment_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "SeniorsSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsStudentProfile" ADD CONSTRAINT "SeniorsStudentProfile_classId_fkey" FOREIGN KEY ("classId") REFERENCES "SeniorsClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsStudentProfile" ADD CONSTRAINT "SeniorsStudentProfile_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsJoinRequest" ADD CONSTRAINT "SeniorsJoinRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTimetableSlot" ADD CONSTRAINT "SeniorsTimetableSlot_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTimetableSlot" ADD CONSTRAINT "SeniorsTimetableSlot_classId_fkey" FOREIGN KEY ("classId") REFERENCES "SeniorsClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsPersonalTimetableSlot" ADD CONSTRAINT "SeniorsPersonalTimetableSlot_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsPersonalTimetableSlot" ADD CONSTRAINT "SeniorsPersonalTimetableSlot_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsSubject" ADD CONSTRAINT "SeniorsSubject_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsSubject" ADD CONSTRAINT "SeniorsSubject_classId_fkey" FOREIGN KEY ("classId") REFERENCES "SeniorsClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsChapter" ADD CONSTRAINT "SeniorsChapter_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsChapter" ADD CONSTRAINT "SeniorsChapter_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "SeniorsSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopic" ADD CONSTRAINT "SeniorsTopic_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopic" ADD CONSTRAINT "SeniorsTopic_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "SeniorsChapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopic" ADD CONSTRAINT "SeniorsTopic_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "SeniorsAcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicContent" ADD CONSTRAINT "SeniorsTopicContent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicContent" ADD CONSTRAINT "SeniorsTopicContent_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicContent" ADD CONSTRAINT "SeniorsTopicContent_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "SeniorsAcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsMediaFile" ADD CONSTRAINT "SeniorsMediaFile_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAssignment" ADD CONSTRAINT "SeniorsAssignment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAssignment" ADD CONSTRAINT "SeniorsAssignment_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "SeniorsAcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAssignment" ADD CONSTRAINT "SeniorsAssignment_targetClassId_fkey" FOREIGN KEY ("targetClassId") REFERENCES "SeniorsClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAssignmentTopicLink" ADD CONSTRAINT "SeniorsAssignmentTopicLink_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "SeniorsAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAssignmentTopicLink" ADD CONSTRAINT "SeniorsAssignmentTopicLink_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAssignmentSubmission" ADD CONSTRAINT "SeniorsAssignmentSubmission_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "SeniorsAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsQuiz" ADD CONSTRAINT "SeniorsQuiz_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsQuiz" ADD CONSTRAINT "SeniorsQuiz_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsQuizAttempt" ADD CONSTRAINT "SeniorsQuizAttempt_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "SeniorsQuiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsExam" ADD CONSTRAINT "SeniorsExam_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsExam" ADD CONSTRAINT "SeniorsExam_targetClassId_fkey" FOREIGN KEY ("targetClassId") REFERENCES "SeniorsClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAnnouncement" ADD CONSTRAINT "SeniorsAnnouncement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherUpdate" ADD CONSTRAINT "SeniorsTeacherUpdate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAiThread" ADD CONSTRAINT "SeniorsAiThread_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAiThread" ADD CONSTRAINT "SeniorsAiThread_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAiMessage" ADD CONSTRAINT "SeniorsAiMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "SeniorsAiThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsStudentGamification" ADD CONSTRAINT "SeniorsStudentGamification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsStudentGamification" ADD CONSTRAINT "SeniorsStudentGamification_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicProgress" ADD CONSTRAINT "SeniorsTopicProgress_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicProgress" ADD CONSTRAINT "SeniorsTopicProgress_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsParentChild" ADD CONSTRAINT "SeniorsParentChild_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsParentChild" ADD CONSTRAINT "SeniorsParentChild_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsParentChild" ADD CONSTRAINT "SeniorsParentChild_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAttendance" ADD CONSTRAINT "SeniorsAttendance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAttendance" ADD CONSTRAINT "SeniorsAttendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsLeaveRequest" ADD CONSTRAINT "SeniorsLeaveRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsFeeRecord" ADD CONSTRAINT "SeniorsFeeRecord_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTransportRoute" ADD CONSTRAINT "SeniorsTransportRoute_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsStudentTransport" ADD CONSTRAINT "SeniorsStudentTransport_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsStudentTransport" ADD CONSTRAINT "SeniorsStudentTransport_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "SeniorsTransportRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTransportUpdateRequest" ADD CONSTRAINT "SeniorsTransportUpdateRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsServiceCatalog" ADD CONSTRAINT "SeniorsServiceCatalog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsServiceSelection" ADD CONSTRAINT "SeniorsServiceSelection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsServiceSelection" ADD CONSTRAINT "SeniorsServiceSelection_catalogId_fkey" FOREIGN KEY ("catalogId") REFERENCES "SeniorsServiceCatalog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsSchoolSettings" ADD CONSTRAINT "SeniorsSchoolSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsAnalyticsEvent" ADD CONSTRAINT "SeniorsAnalyticsEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformUser" ADD CONSTRAINT "PlatformUser_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsContentEmbedding" ADD CONSTRAINT "SeniorsContentEmbedding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsContentEmbedding" ADD CONSTRAINT "SeniorsContentEmbedding_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsBriefArticle" ADD CONSTRAINT "SeniorsBriefArticle_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherObservation" ADD CONSTRAINT "SeniorsTeacherObservation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTeacherObservation" ADD CONSTRAINT "SeniorsTeacherObservation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsUserSuspension" ADD CONSTRAINT "SeniorsUserSuspension_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsUserSuspension" ADD CONSTRAINT "SeniorsUserSuspension_userId_fkey" FOREIGN KEY ("userId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicVersion" ADD CONSTRAINT "SeniorsTopicVersion_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsTopicVersion" ADD CONSTRAINT "SeniorsTopicVersion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsMasterTopic" ADD CONSTRAINT "SeniorsMasterTopic_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsMasterTopicUsage" ADD CONSTRAINT "SeniorsMasterTopicUsage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsMasterTopicUsage" ADD CONSTRAINT "SeniorsMasterTopicUsage_masterTopicId_fkey" FOREIGN KEY ("masterTopicId") REFERENCES "SeniorsMasterTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeniorsMasterTopicUsage" ADD CONSTRAINT "SeniorsMasterTopicUsage_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SeniorsTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
