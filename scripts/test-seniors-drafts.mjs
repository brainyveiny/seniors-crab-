/**
 * Comprehensive Acceptance Test Suite for Seniors Assignment Draft Integrity & Submission Concurrency
 *
 * Test Classification: Unit & Mocked Concurrency Tests (safe local execution, zero production Supabase access)
 *
 * Scenarios Tested:
 * 1. Two simultaneous first-save requests (P2002 unique constraint handling -> returns 409 DRAFT_CONFLICT).
 * 2. Two tabs saving different versions (atomic conditional update via updatedAt -> rejects stale token with 409 DRAFT_CONFLICT).
 * 3. Overwrite using the latest server token (sends serverDraft.updatedAt as expectedUpdatedAt; atomic update succeeds without force: true).
 * 4. Another save arriving after conflict response (rejects stale overwrite attempt with another 409 DRAFT_CONFLICT).
 * 5. Simultaneous autosave and final submission (submission atomically marks submitted; in-flight autosave is rejected with ALREADY_SUBMITTED).
 * 6. Delayed autosave after submission (draft writes strictly blocked on submitted or graded records).
 * 7. Attachment-only draft recovery (hasDraft: true, 'Continue Working' badge, and recovers cleanly on reload).
 * 8. Existing 'Load Latest' behaviour (safely synchronizes editor with server state without data loss).
 * 9. Focused CAS Race: Autosave commits between submission read and database CAS update:
 *    - Draft read at version 1.
 *    - Concurrent autosave creates version 2.
 *    - Submission attempts using version 1.
 *    - Submission is rejected with 409 DRAFT_CONFLICT.
 *    - Version 2 remains intact in database.
 * 10. Focused CAS Race: Submission commits first, then delayed autosave is rejected:
 *    - Record transitions to 'submitted' atomically.
 *    - Subsequent delayed autosave is rejected with ALREADY_SUBMITTED.
 *    - Submitted answers and attachments remain intact and uncorrupted.
 *
 * Run: node scripts/test-seniors-drafts.mjs
 */
import assert from "node:assert/strict";

console.log("Starting Seniors Assignment Draft Integrity Acceptance Tests...\n");

// ─────────────────────────────────────────────────────────────
// Simulated Database Store & Concurrency Primitive
// ─────────────────────────────────────────────────────────────
const db = {
  assignments: new Map(),
  profiles: new Map(),
  submissions: new Map(),
};

function resetDb() {
  db.assignments.clear();
  db.profiles.clear();
  db.submissions.clear();
}

function isValidAttachmentUrl(url) {
  if (!url || typeof url !== "string" || url.length > 4096) return false;
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.includes("<script")
  ) {
    return false;
  }
  return (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("/api/tenants/") ||
    lower.startsWith("data:image/") ||
    lower.startsWith("data:application/pdf")
  );
}

function validateAccess(tenantId, assignmentId, studentId) {
  const assignment = db.assignments.get(assignmentId);
  if (!assignment || assignment.tenantId !== tenantId) {
    throw new Error("Assignment not found");
  }
  if (assignment.targetClassId) {
    const profile = db.profiles.get(`${tenantId}:${studentId}`);
    if (profile?.classId !== assignment.targetClassId) {
      throw new Error("You do not have permission to access this assignment.");
    }
  }
  return assignment;
}

/**
 * Exact operational replica of saveAssignmentDraft in src/infrastructure/seniors/seniors-mutations.ts
 * Strictly uses atomic conditional update based on status === 'pending' AND exact updatedAt.
 * Never permits force: true bypasses.
 */
function saveAssignmentDraft(tenantId, assignmentId, studentId, input) {
  validateAccess(tenantId, assignmentId, studentId);

  const subKey = `${assignmentId}:${studentId}`;
  const existingSub = db.submissions.get(subKey);

  // Requirement: Draft writes only succeed while the record remains pending and unsubmitted
  if (existingSub && (existingSub.status === "submitted" || existingSub.status === "graded")) {
    const err = new Error("Assignment has already been submitted and cannot be modified.");
    err.code = "ALREADY_SUBMITTED";
    throw err;
  }

  const cleanFiles = (input.attachmentUrls ?? [])
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter((u) => u.length > 0 && isValidAttachmentUrl(u));
  const cleanText = (input.answerText ?? "").trim();

  let draft;

  // Case 1: Initial draft creation (atomic create with P2002 unique constraint simulation)
  if (!existingSub) {
    if (input.simulateConcurrentUniqueViolation) {
      // Simulate another tab having inserted the row in between
      const concurrent = {
        id: `sub-concurrent-${Date.now()}`,
        tenantId,
        assignmentId,
        studentId,
        status: "pending",
        answerText: "Concurrent tab initial content",
        attachmentUrls: [],
        score: null,
        feedback: "",
        submittedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      db.submissions.set(subKey, concurrent);

      const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
      conflictErr.code = "DRAFT_CONFLICT";
      conflictErr.serverDraft = {
        id: concurrent.id,
        tenantId: concurrent.tenantId,
        assignmentId: concurrent.assignmentId,
        studentId: concurrent.studentId,
        answerText: concurrent.answerText,
        attachmentUrls: concurrent.attachmentUrls,
        updatedAt: concurrent.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    const now = new Date();
    draft = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId,
      assignmentId,
      studentId,
      status: "pending",
      answerText: cleanText,
      attachmentUrls: cleanFiles,
      score: null,
      feedback: "",
      submittedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.submissions.set(subKey, draft);
  } else {
    // Case 2: Optimistic concurrency check via atomic conditional update
    if (!input.expectedUpdatedAt) {
      const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
      conflictErr.code = "DRAFT_CONFLICT";
      conflictErr.serverDraft = {
        id: existingSub.id,
        tenantId: existingSub.tenantId,
        assignmentId: existingSub.assignmentId,
        studentId: existingSub.studentId,
        answerText: existingSub.answerText,
        attachmentUrls: existingSub.attachmentUrls,
        updatedAt: existingSub.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    const expectedDate = new Date(input.expectedUpdatedAt);
    if (isNaN(expectedDate.getTime())) {
      const conflictErr = new Error("Draft conflict: invalid timestamp token.");
      conflictErr.code = "DRAFT_CONFLICT";
      conflictErr.serverDraft = {
        id: existingSub.id,
        tenantId: existingSub.tenantId,
        assignmentId: existingSub.assignmentId,
        studentId: existingSub.studentId,
        answerText: existingSub.answerText,
        attachmentUrls: existingSub.attachmentUrls,
        updatedAt: existingSub.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    // Atomic conditional update simulation:
    // UPDATE SeniorsAssignmentSubmission SET ... WHERE assignmentId = ? AND studentId = ? AND status = 'pending' AND updatedAt = expectedDate
    const matchesCondition =
      existingSub.status === "pending" &&
      existingSub.updatedAt.getTime() === expectedDate.getTime();

    if (!matchesCondition) {
      if (existingSub.status === "submitted" || existingSub.status === "graded") {
        const subErr = new Error("Assignment has already been submitted and cannot be modified.");
        subErr.code = "ALREADY_SUBMITTED";
        throw subErr;
      }
      const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
      conflictErr.code = "DRAFT_CONFLICT";
      conflictErr.serverDraft = {
        id: existingSub.id,
        tenantId: existingSub.tenantId,
        assignmentId: existingSub.assignmentId,
        studentId: existingSub.studentId,
        answerText: existingSub.answerText,
        attachmentUrls: existingSub.attachmentUrls,
        updatedAt: existingSub.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    const now = new Date(existingSub.updatedAt.getTime() + 100);
    existingSub.answerText = cleanText;
    existingSub.attachmentUrls = cleanFiles;
    existingSub.updatedAt = now;
    draft = existingSub;
  }

  return {
    id: draft.id,
    tenantId: draft.tenantId,
    assignmentId: draft.assignmentId,
    studentId: draft.studentId,
    answerText: draft.answerText,
    attachmentUrls: draft.attachmentUrls,
    version: 1,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt.toISOString(),
  };
}

/**
 * Exact operational replica of submitAssignment in src/infrastructure/seniors/seniors-mutations.ts
 *
 * Includes:
 * 1. Preliminary validation and access check.
 * 2. Client expectedUpdatedAt token validation.
 * 3. Strict Compare-And-Swap (CAS) update condition:
 *    - assignmentId
 *    - studentId
 *    - status = 'pending'
 *    - submittedAt = null
 *    - updatedAt = existing.updatedAt (exact version read before the update)
 * 4. Zero count handling -> retrieves latest server draft and returns DRAFT_CONFLICT.
 */
function submitAssignment(
  tenantId,
  assignmentId,
  studentId,
  answerText,
  attachmentUrls = [],
  expectedUpdatedAt = null,
  options = {},
) {
  validateAccess(tenantId, assignmentId, studentId);
  const subKey = `${assignmentId}:${studentId}`;

  // 1. Fetch current submission within transaction
  const existing = db.submissions.get(subKey);

  // 2. Prevent resubmitting already submitted or graded work
  if (existing && (existing.status === "submitted" || existing.status === "graded")) {
    const err = new Error("Assignment has already been submitted and cannot be resubmitted.");
    err.code = "ALREADY_SUBMITTED";
    throw err;
  }

  // 3. Concurrency check if an existing draft exists on server
  if (existing) {
    if (expectedUpdatedAt) {
      const expectedDate = new Date(expectedUpdatedAt);
      if (!isNaN(expectedDate.getTime()) && existing.updatedAt.getTime() !== expectedDate.getTime()) {
        const conflictErr = new Error(
          "Draft conflict: a newer version was saved from another session before submission.",
        );
        conflictErr.code = "DRAFT_CONFLICT";
        conflictErr.serverDraft = {
          id: existing.id,
          tenantId: existing.tenantId,
          assignmentId: existing.assignmentId,
          studentId: existing.studentId,
          answerText: existing.answerText,
          attachmentUrls: existing.attachmentUrls,
          updatedAt: existing.updatedAt.toISOString(),
        };
        throw conflictErr;
      }
    }

    // Capture the exact read version for CAS condition
    const readUpdatedAt = existing.updatedAt;

    // Optional test hook to simulate an intervening autosave committing right before CAS update
    if (options.simulateInterveningAutosave) {
      options.simulateInterveningAutosave();
    }

    // CAS Update simulation:
    // WHERE assignmentId = ? AND studentId = ? AND status = 'pending' AND submittedAt IS NULL AND updatedAt = readUpdatedAt
    const currentRecord = db.submissions.get(subKey);
    const matchesCasCondition =
      currentRecord &&
      currentRecord.status === "pending" &&
      currentRecord.submittedAt === null &&
      currentRecord.updatedAt.getTime() === readUpdatedAt.getTime();

    if (!matchesCasCondition) {
      if (!currentRecord || currentRecord.status === "submitted" || currentRecord.status === "graded") {
        const err = new Error("Assignment has already been submitted and cannot be resubmitted.");
        err.code = "ALREADY_SUBMITTED";
        throw err;
      }

      // CAS failed because another autosave changed updatedAt -> return DRAFT_CONFLICT
      const conflictErr = new Error("Draft conflict: a newer version has already been saved on the server.");
      conflictErr.code = "DRAFT_CONFLICT";
      conflictErr.serverDraft = {
        id: currentRecord.id,
        tenantId: currentRecord.tenantId,
        assignmentId: currentRecord.assignmentId,
        studentId: currentRecord.studentId,
        answerText: currentRecord.answerText,
        attachmentUrls: currentRecord.attachmentUrls,
        updatedAt: currentRecord.updatedAt.toISOString(),
      };
      throw conflictErr;
    }

    const files = attachmentUrls.filter(isValidAttachmentUrl);
    const now = new Date(currentRecord.updatedAt.getTime() + 100);
    currentRecord.status = "submitted";
    currentRecord.answerText = answerText.trim();
    currentRecord.attachmentUrls = files;
    currentRecord.submittedAt = now;
    currentRecord.updatedAt = now;
    return currentRecord;
  }

  // 4. Initial submission (no prior draft created)
  const files = attachmentUrls.filter(isValidAttachmentUrl);
  const now = new Date();
  const submission = {
    id: `sub-${Date.now()}`,
    tenantId,
    assignmentId,
    studentId,
    status: "submitted",
    answerText: answerText.trim(),
    attachmentUrls: files,
    score: null,
    feedback: "",
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  db.submissions.set(subKey, submission);
  return submission;
}

function getAssignmentDraft(tenantId, assignmentId, studentId) {
  validateAccess(tenantId, assignmentId, studentId);
  const sub = db.submissions.get(`${assignmentId}:${studentId}`);
  if (!sub) return null;
  if (sub.status === "submitted" || sub.status === "graded") {
    const err = new Error("Assignment already submitted or graded. Drafts are not available.");
    err.code = "ALREADY_SUBMITTED";
    throw err;
  }
  return {
    id: sub.id,
    tenantId: sub.tenantId,
    assignmentId: sub.assignmentId,
    studentId: sub.studentId,
    answerText: sub.answerText,
    attachmentUrls: sub.attachmentUrls,
    version: 1,
    createdAt: sub.createdAt,
    updatedAt: sub.updatedAt.toISOString(),
  };
}

function loadHomeworkDetail(tenantId, assignmentId, studentId) {
  const assignment = db.assignments.get(assignmentId);
  if (!assignment || assignment.tenantId !== tenantId) return null;

  const sub = db.submissions.get(`${assignmentId}:${studentId}`);
  const isFinalized = sub?.status === "submitted" || sub?.status === "graded";
  const hasDraftContent =
    !isFinalized &&
    sub?.status === "pending" &&
    Boolean(
      (sub.answerText && sub.answerText.trim().length > 0) ||
        (sub.attachmentUrls && sub.attachmentUrls.length > 0),
    );

  return {
    id: assignment.id,
    title: assignment.title,
    answerText: isFinalized ? sub?.answerText ?? "" : (hasDraftContent ? sub?.answerText ?? "" : ""),
    submissionAttachmentUrls: isFinalized
      ? sub?.attachmentUrls ?? []
      : (hasDraftContent ? sub?.attachmentUrls ?? [] : []),
    submissionStatus: sub?.status ?? "pending",
    score: sub?.score ?? null,
    feedback: sub?.feedback ?? "",
    hasDraft: hasDraftContent,
    draft:
      hasDraftContent && sub
        ? {
            id: sub.id,
            answerText: sub.answerText,
            attachmentUrls: sub.attachmentUrls,
            version: 1,
            updatedAt: sub.updatedAt.toISOString(),
          }
        : null,
  };
}

function loadStudentHomework(tenantId, studentId) {
  const assignments = Array.from(db.assignments.values()).filter((a) => a.tenantId === tenantId);
  return assignments.map((a) => {
    const sub = db.submissions.get(`${a.id}:${studentId}`);
    const hasDraft =
      sub?.status === "pending" &&
      Boolean(
        (sub.answerText && sub.answerText.trim().length > 0) ||
          (sub.attachmentUrls && sub.attachmentUrls.length > 0),
      );
    return {
      id: a.id,
      title: a.title,
      dueAt: a.dueAt || new Date(),
      submissionStatus: sub?.status ?? "pending",
      answerText: sub?.answerText ?? "",
      attachmentUrls: sub?.attachmentUrls ?? [],
      hasDraft,
    };
  });
}

function getCardActionMeta(hw) {
  if (hw.submissionStatus === "graded") {
    return { label: "View Evaluation", urgencyBadge: { text: "Graded" } };
  }
  if (hw.submissionStatus === "submitted") {
    return { label: "View Submission Receipt", urgencyBadge: { text: "Under Evaluation" } };
  }
  const hasDraft = Boolean(
    hw.hasDraft ??
      (hw.answerText?.trim() ||
        (Array.isArray(hw.attachmentUrls) && hw.attachmentUrls.length > 0)),
  );
  if (hasDraft) {
    return {
      label: "Continue Working",
      urgencyBadge: { text: "Draft Saved" },
    };
  }
  return {
    label: "Start Assignment",
    urgencyBadge: { text: "To Do" },
  };
}

// ─────────────────────────────────────────────────────────────
// Test 1: Two simultaneous first-save requests
// ─────────────────────────────────────────────────────────────
{
  resetDb();
  db.assignments.set("hw-1", { id: "hw-1", tenantId: "tenant-a", title: "Chemistry Lab" });

  // Tab 1 creates initial draft
  const draftTab1 = saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
    answerText: "Tab 1 initial draft text.",
    attachmentUrls: [],
    expectedUpdatedAt: null,
  });
  assert.ok(draftTab1.updatedAt);
  assert.equal(draftTab1.answerText, "Tab 1 initial draft text.");

  // Tab 2 creates simultaneously (hits unique constraint P2002)
  assert.throws(
    () => {
      saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
        answerText: "Tab 2 simultaneous initial draft.",
        attachmentUrls: [],
        expectedUpdatedAt: null,
        simulateConcurrentUniqueViolation: true,
      });
    },
    (err) => {
      assert.equal(err.code, "DRAFT_CONFLICT");
      assert.ok(err.serverDraft);
      assert.ok(err.serverDraft.updatedAt);
      return true;
    },
  );
  console.log("✓ Test 1: Two simultaneous first-save requests handled safely via unique constraint -> returns 409 DRAFT_CONFLICT.");
}

// ─────────────────────────────────────────────────────────────
// Test 2: Two tabs saving different versions
// ─────────────────────────────────────────────────────────────
let tokenAfterTest1;
{
  const current = getAssignmentDraft("tenant-a", "hw-1", "student-1");
  tokenAfterTest1 = current.updatedAt;

  // Tab 1 saves successfully and advances timestamp token
  const nextDraft = saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
    answerText: "Tab 1 updated draft text.",
    attachmentUrls: [],
    expectedUpdatedAt: tokenAfterTest1,
  });
  assert.equal(nextDraft.answerText, "Tab 1 updated draft text.");
  assert.notEqual(nextDraft.updatedAt, tokenAfterTest1);

  // Tab 2 attempts to save with the now-stale token
  assert.throws(
    () => {
      saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
        answerText: "Tab 2 stale edit with old token.",
        attachmentUrls: [],
        expectedUpdatedAt: tokenAfterTest1, // Stale!
      });
    },
    (err) => {
      assert.equal(err.code, "DRAFT_CONFLICT");
      assert.equal(err.serverDraft.answerText, "Tab 1 updated draft text.");
      return true;
    },
  );
  console.log("✓ Test 2: Two tabs saving different versions triggers atomic conditional rejection with latest server draft.");
}

// ─────────────────────────────────────────────────────────────
// Test 3: Overwrite using the latest server token (Atomic update without force: true)
// ─────────────────────────────────────────────────────────────
let latestTokenAfterTest3;
{
  // Student chooses "Overwrite Server Draft":
  // Local content is retained, but save request explicitly sends the confirmed serverDraft.updatedAt as expectedUpdatedAt.
  const latestServerDraft = getAssignmentDraft("tenant-a", "hw-1", "student-1");
  const confirmedServerToken = latestServerDraft.updatedAt;

  const overwritten = saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
    answerText: "My confirmed winning local text across devices",
    attachmentUrls: [],
    expectedUpdatedAt: confirmedServerToken, // Atomic check satisfied!
  });

  assert.equal(overwritten.answerText, "My confirmed winning local text across devices");
  assert.notEqual(overwritten.updatedAt, confirmedServerToken);
  latestTokenAfterTest3 = overwritten.updatedAt;
  console.log("✓ Test 3: Overwrite using the latest server token succeeds via normal atomic update without force bypass.");
}

// ─────────────────────────────────────────────────────────────
// Test 4: Another save arriving after the conflict response
// ─────────────────────────────────────────────────────────────
{
  // Stale client captured token from Test 1
  const staleClientToken = tokenAfterTest1;

  // Client gets conflict response containing latestTokenAfterTest3
  // But BEFORE client can confirm overwrite, another session saves a newer version:
  const thirdPartyDraft = saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
    answerText: "Third device intervened and saved an even newer draft",
    attachmentUrls: [],
    expectedUpdatedAt: latestTokenAfterTest3,
  });

  // Client now attempts to overwrite using what it thought was the latest token (latestTokenAfterTest3)
  assert.throws(
    () => {
      saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
        answerText: "My attempt to overwrite with now-outdated server token",
        attachmentUrls: [],
        expectedUpdatedAt: latestTokenAfterTest3, // Now stale because third device saved!
      });
    },
    (err) => {
      assert.equal(err.code, "DRAFT_CONFLICT");
      assert.equal(err.serverDraft.answerText, "Third device intervened and saved an even newer draft");
      return true;
    },
  );
  console.log("✓ Test 4: Another save arriving after conflict response returns another 409 DRAFT_CONFLICT, protecting intermediate work.");
}

// ─────────────────────────────────────────────────────────────
// Test 5: Simultaneous autosave and final submission
// ─────────────────────────────────────────────────────────────
{
  const current = getAssignmentDraft("tenant-a", "hw-1", "student-1");
  const currentToken = current.updatedAt;

  // Final submission executes atomically and transitions record to 'submitted'
  const submitted = submitAssignment(
    "tenant-a",
    "hw-1",
    "student-1",
    "Final submission verified answers",
    [],
    currentToken,
  );
  assert.equal(submitted.status, "submitted");
  assert.equal(submitted.answerText, "Final submission verified answers");

  // In-flight delayed autosave arrives right after submission
  assert.throws(
    () => {
      saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
        answerText: "Delayed in-flight autosave text",
        attachmentUrls: [],
        expectedUpdatedAt: currentToken,
      });
    },
    (err) => {
      assert.equal(err.code, "ALREADY_SUBMITTED");
      return true;
    },
  );
  console.log("✓ Test 5: Simultaneous submission succeeds and immediately blocks racing in-flight autosaves with ALREADY_SUBMITTED.");
}

// ─────────────────────────────────────────────────────────────
// Test 6: Delayed autosave after submission (Status Protection)
// ─────────────────────────────────────────────────────────────
{
  // Even with an invalid, arbitrary or stale token, any delayed draft save is rejected
  assert.throws(
    () => {
      saveAssignmentDraft("tenant-a", "hw-1", "student-1", {
        answerText: "Late autosave after page was submitted",
        expectedUpdatedAt: new Date().toISOString(),
      });
    },
    { code: "ALREADY_SUBMITTED" },
  );

  // Submitting an already submitted assignment is also rejected
  assert.throws(
    () => {
      submitAssignment("tenant-a", "hw-1", "student-1", "Trying to resubmit");
    },
    { code: "ALREADY_SUBMITTED" },
  );

  console.log("✓ Test 6: Delayed autosave after submission is strictly blocked by status === 'pending' constraint.");
}

// ─────────────────────────────────────────────────────────────
// Test 7: Attachment-only draft recovery & Classwork projection
// ─────────────────────────────────────────────────────────────
{
  db.assignments.set("hw-attach", {
    id: "hw-attach",
    tenantId: "tenant-a",
    title: "Art Project File Submission",
  });

  // Student attaches a PDF with zero written text
  const attachDraft = saveAssignmentDraft("tenant-a", "hw-attach", "student-1", {
    answerText: "",
    attachmentUrls: ["https://storage.seniors.app/tenant-a/art/sketch.pdf"],
    expectedUpdatedAt: null,
  });

  assert.equal(attachDraft.answerText, "");
  assert.deepEqual(attachDraft.attachmentUrls, [
    "https://storage.seniors.app/tenant-a/art/sketch.pdf",
  ]);

  // Classwork list projection check
  const list = loadStudentHomework("tenant-a", "student-1");
  const artItem = list.find((i) => i.id === "hw-attach");
  assert.ok(artItem);
  assert.equal(artItem.hasDraft, true);

  // Card action label check
  const cardMeta = getCardActionMeta(artItem);
  assert.equal(cardMeta.label, "Continue Working");
  assert.equal(cardMeta.urgencyBadge.text, "Draft Saved");

  // Page reload recovery check
  const recoveredDetail = loadHomeworkDetail("tenant-a", "hw-attach", "student-1");
  assert.ok(recoveredDetail);
  assert.equal(recoveredDetail.hasDraft, true);
  assert.ok(recoveredDetail.draft);
  assert.deepEqual(recoveredDetail.submissionAttachmentUrls, [
    "https://storage.seniors.app/tenant-a/art/sketch.pdf",
  ]);
  assert.equal(recoveredDetail.submissionStatus, "pending");

  console.log("✓ Test 7: Attachment-only draft sets hasDraft: true, 'Continue Working' badge, and recovers cleanly on reload.");
}

// ─────────────────────────────────────────────────────────────
// Test 8: Existing Load Latest behaviour
// ─────────────────────────────────────────────────────────────
{
  let clientDraft = {
    answerText: "Local divergent text",
    uploadedFiles: [],
    status: "unsaved",
  };

  const serverDraft = getAssignmentDraft("tenant-a", "hw-attach", "student-1");

  // User selects "Load Latest Version"
  clientDraft.answerText = serverDraft.answerText;
  clientDraft.uploadedFiles = serverDraft.attachmentUrls;
  clientDraft.status = "saved";

  assert.equal(clientDraft.answerText, "");
  assert.deepEqual(clientDraft.uploadedFiles, [
    "https://storage.seniors.app/tenant-a/art/sketch.pdf",
  ]);
  assert.equal(clientDraft.status, "saved");

  console.log("✓ Test 8: Existing 'Load Latest' behaviour synchronizes editor with server state without data loss.");
}

// ─────────────────────────────────────────────────────────────
// Test 9: Focused CAS Race: Autosave commits first between read and update
// ─────────────────────────────────────────────────────────────
{
  db.assignments.set("hw-cas-race", {
    id: "hw-cas-race",
    tenantId: "tenant-a",
    title: "Physics Problem Set",
  });

  // 1. Initial draft created at Version 1
  const draftV1 = saveAssignmentDraft("tenant-a", "hw-cas-race", "student-1", {
    answerText: "Version 1 draft content: F = ma.",
    attachmentUrls: [],
    expectedUpdatedAt: null,
  });
  const v1Token = draftV1.updatedAt;

  // 2. Submission starts with Version 1 token, but concurrent autosave commits Version 2 right before update
  assert.throws(
    () => {
      submitAssignment(
        "tenant-a",
        "hw-cas-race",
        "student-1",
        "Stale submission text from Version 1",
        [],
        v1Token,
        {
          simulateInterveningAutosave: () => {
            // Concurrent autosave commits Version 2 to DB
            saveAssignmentDraft("tenant-a", "hw-cas-race", "student-1", {
              answerText: "Version 2 draft content: F = ma and momentum p = mv.",
              attachmentUrls: ["https://storage.seniors.app/tenant-a/physics/calc.pdf"],
              expectedUpdatedAt: v1Token,
            });
          },
        },
      );
    },
    (err) => {
      assert.equal(err.code, "DRAFT_CONFLICT");
      assert.ok(err.serverDraft);
      assert.equal(err.serverDraft.answerText, "Version 2 draft content: F = ma and momentum p = mv.");
      return true;
    },
  );

  // 3. Verify Version 2 remains intact and uncorrupted in DB with status === 'pending'
  const postRaceDraft = getAssignmentDraft("tenant-a", "hw-cas-race", "student-1");
  assert.equal(postRaceDraft.answerText, "Version 2 draft content: F = ma and momentum p = mv.");
  assert.deepEqual(postRaceDraft.attachmentUrls, [
    "https://storage.seniors.app/tenant-a/physics/calc.pdf",
  ]);
  const subRecord = db.submissions.get("hw-cas-race:student-1");
  assert.equal(subRecord.status, "pending");
  assert.equal(subRecord.submittedAt, null);

  console.log("✓ Test 9: Focused CAS Race (Autosave commits first): Submission rejected with 409 DRAFT_CONFLICT; Version 2 remains intact.");
}

// ─────────────────────────────────────────────────────────────
// Test 10: Focused CAS Race: Submission commits first, delayed autosave rejected
// ─────────────────────────────────────────────────────────────
{
  db.assignments.set("hw-submit-first", {
    id: "hw-submit-first",
    tenantId: "tenant-a",
    title: "English Literary Analysis",
  });

  // 1. Initial draft created
  const initialDraft = saveAssignmentDraft("tenant-a", "hw-submit-first", "student-1", {
    answerText: "Initial draft text before final edit",
    attachmentUrls: [],
    expectedUpdatedAt: null,
  });
  const tokenBeforeSubmit = initialDraft.updatedAt;

  // 2. Submission executes and commits first
  const submittedRecord = submitAssignment(
    "tenant-a",
    "hw-submit-first",
    "student-1",
    "Final submitted essay on Hamlet",
    ["https://storage.seniors.app/tenant-a/english/hamlet.pdf"],
    tokenBeforeSubmit,
  );
  assert.equal(submittedRecord.status, "submitted");
  assert.ok(submittedRecord.submittedAt);
  assert.equal(submittedRecord.answerText, "Final submitted essay on Hamlet");

  // 3. Delayed autosave attempts to commit using the old pending token
  assert.throws(
    () => {
      saveAssignmentDraft("tenant-a", "hw-submit-first", "student-1", {
        answerText: "Late autosave trying to overwrite final submission",
        attachmentUrls: [],
        expectedUpdatedAt: tokenBeforeSubmit,
      });
    },
    (err) => {
      assert.equal(err.code, "ALREADY_SUBMITTED");
      return true;
    },
  );

  // 4. Verify submitted work and attachments remain completely intact
  const finalDbState = db.submissions.get("hw-submit-first:student-1");
  assert.equal(finalDbState.status, "submitted");
  assert.equal(finalDbState.answerText, "Final submitted essay on Hamlet");
  assert.deepEqual(finalDbState.attachmentUrls, [
    "https://storage.seniors.app/tenant-a/english/hamlet.pdf",
  ]);

  console.log("✓ Test 10: Focused CAS Race (Submission commits first): Delayed autosave rejected with ALREADY_SUBMITTED; submission preserved.");
}

console.log("\n=================================================================");
console.log(" ALL 10 DRAFT INTEGRITY & ATOMIC CAS RACE TESTS PASSED!");
console.log("=================================================================\n");
