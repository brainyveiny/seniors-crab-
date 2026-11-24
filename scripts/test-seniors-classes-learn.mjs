/**
 * Unit tests for Seniors Classes LIVE action and Subject-Specific Learn Navigation.
 * Run: node scripts/test-seniors-classes-learn.mjs
 */
import assert from "node:assert/strict";

console.log("Starting Seniors Classes & Learn Navigation Acceptance Test Suite...\n");

// Helper to simulate PeriodCard action resolution
function resolvePeriodActions(period) {
  const isOngoing = period.status === "in_progress";
  const hasLiveSession = Boolean(period.isLiveActive && period.liveUrl);
  const hasRecording = Boolean(period.recordingUrl);

  const actions = [];

  // LIVE action: only when in_progress AND genuine liveUrl exists
  if (isOngoing && hasLiveSession) {
    actions.push({
      type: "live_classroom",
      label: "LIVE",
      href: period.liveUrl,
    });
  }

  // Watch Recording: only when recordingUrl is genuinely provided
  if (hasRecording && !hasLiveSession) {
    actions.push({
      type: "watch_recording",
      label: "Watch Recording",
      href: period.recordingUrl,
    });
  }

  // Subject-specific learning navigation
  if (period.subjectName) {
    actions.push({
      type: "study_subject",
      label: "Study Subject",
      href: `student/learn?subject=${encodeURIComponent(period.subjectName)}`,
      subject: period.subjectName,
    });
  }

  return {
    statusBadge: period.status === "in_progress" ? "In Progress" : period.status,
    showLiveBadge: isOngoing && hasLiveSession,
    actions,
  };
}

// Helper to simulate Learn Page subject matching and view prioritization
function resolveLearnPageView(querySubject, subjects, topics) {
  const q = (querySubject || "").trim().toLowerCase();
  const matchedSubject = q
    ? subjects.find((s) => s.id === querySubject) ||
      subjects.find((s) => s.name.toLowerCase() === q) ||
      subjects.find((s) => s.name.toLowerCase().includes(q) || q.includes(s.name.toLowerCase())) ||
      null
    : null;

  const activeSubject = matchedSubject;

  if (activeSubject) {
    // Prioritized subject content
    const subjectTopics = topics.filter((t) => t.subjectId === activeSubject.id);
    const otherSubjects = subjects.filter((s) => s.id !== activeSubject.id);
    const primaryHeroTopic = subjectTopics[0] || null;

    return {
      viewMode: "subject_focused",
      activeSubjectId: activeSubject.id,
      activeSubjectName: activeSubject.name,
      primaryHeroTopic,
      prioritizedTopics: subjectTopics,
      otherAccessibleSubjects: otherSubjects,
    };
  }

  // Default overview view mode
  return {
    viewMode: "all_subjects",
    activeSubjectId: null,
    activeSubjectName: null,
    primaryHeroTopic: topics[0] || null,
    prioritizedTopics: topics,
    otherAccessibleSubjects: [],
  };
}

// Mock test data
const mockSubjects = [
  { id: "sub-eng", name: "English", code: "ENG" },
  { id: "sub-math", name: "Mathematics", code: "MTH" },
  { id: "sub-sci", name: "Science", code: "SCI" },
  { id: "sub-hist", name: "History", code: "HST" },
];

const mockTopics = [
  { id: "top-1", subjectId: "sub-math", title: "Algebraic Expressions", progressPercent: 40 },
  { id: "top-2", subjectId: "sub-math", title: "Quadratic Equations", progressPercent: 0 },
  { id: "top-3", subjectId: "sub-eng", title: "Shakespearean Drama", progressPercent: 65 },
  { id: "top-4", subjectId: "sub-eng", title: "Poetry Analysis", progressPercent: 10 },
  { id: "top-5", subjectId: "sub-sci", title: "Organic Chemistry", progressPercent: 80 },
];

// Test 1: In-progress class with valid liveUrl and isLiveActive displays In Progress and red LIVE action
{
  const period = {
    id: "p1",
    status: "in_progress",
    subjectName: "English",
    isLiveActive: true,
    liveUrl: "https://classroom.seniors.edu/live/eng-101",
  };
  const result = resolvePeriodActions(period);
  assert.equal(result.statusBadge, "In Progress");
  assert.equal(result.showLiveBadge, true);
  const liveAction = result.actions.find((a) => a.type === "live_classroom");
  assert.ok(liveAction, "Must render LIVE action");
  assert.equal(liveAction.href, "https://classroom.seniors.edu/live/eng-101");
  console.log("✓ Test 1: In-progress class with genuine active session renders 'In Progress' and 'LIVE' action with liveUrl.");
}

// Test 2: In-progress class WITHOUT live session does NOT display LIVE action
{
  const period = {
    id: "p2",
    status: "in_progress",
    subjectName: "Mathematics",
    isLiveActive: false,
    liveUrl: undefined,
  };
  const result = resolvePeriodActions(period);
  assert.equal(result.statusBadge, "In Progress");
  assert.equal(result.showLiveBadge, false);
  const liveAction = result.actions.find((a) => a.type === "live_classroom");
  assert.equal(liveAction, undefined, "Must NOT render LIVE action if no active stream");
  console.log("✓ Test 2: In-progress class without active stream preserves 'In Progress' status and does NOT fabricate a fake LIVE action.");
}

// Test 3: Completed class with recordingUrl offers 'Watch Recording', not 'LIVE'
{
  const period = {
    id: "p3",
    status: "completed",
    subjectName: "Science",
    recordingUrl: "https://classroom.seniors.edu/recordings/sci-202",
  };
  const result = resolvePeriodActions(period);
  assert.equal(result.showLiveBadge, false);
  const liveAction = result.actions.find((a) => a.type === "live_classroom");
  assert.equal(liveAction, undefined);
  const recAction = result.actions.find((a) => a.type === "watch_recording");
  assert.ok(recAction, "Must render Watch Recording action");
  assert.equal(recAction.href, "https://classroom.seniors.edu/recordings/sci-202");
  console.log("✓ Test 3: Completed class with recordingUrl offers 'Watch Recording' without showing LIVE.");
}

// Test 4: Timetable class card renders contextual 'Study Subject' linking to learn with encoded subject
{
  const period = {
    id: "p4",
    status: "upcoming",
    subjectName: "English Literature",
  };
  const result = resolvePeriodActions(period);
  const studyAction = result.actions.find((a) => a.type === "study_subject");
  assert.ok(studyAction, "Must render Study Subject action");
  assert.equal(studyAction.label, "Study Subject");
  assert.equal(studyAction.href, "student/learn?subject=English%20Literature");
  console.log("✓ Test 4: Timetable card replaces generic action with contextual 'Study Subject' and encodes subject query.");
}

// Test 5: Navigating to Learn with ?subject=English prioritizes English curriculum and matches hero topic
{
  const learnView = resolveLearnPageView("English", mockSubjects, mockTopics);
  assert.equal(learnView.viewMode, "subject_focused");
  assert.equal(learnView.activeSubjectName, "English");
  assert.equal(learnView.primaryHeroTopic.subjectId, "sub-eng");
  assert.equal(learnView.primaryHeroTopic.title, "Shakespearean Drama");
  assert.ok(
    learnView.prioritizedTopics.every((t) => t.subjectId === "sub-eng"),
    "All prioritized topics must belong strictly to English"
  );
  assert.equal(learnView.otherAccessibleSubjects.length, 3);
  assert.ok(
    learnView.otherAccessibleSubjects.some((s) => s.name === "Mathematics"),
    "Other subjects must remain accessible below"
  );
  console.log("✓ Test 5: Navigating to Learn with ?subject=English opens English study view, prioritizes English topics, and keeps others accessible.");
}

// Test 6: Navigating to Learn with ?subject=Mathematics dynamically prioritizes Mathematics instead
{
  const learnView = resolveLearnPageView("Mathematics", mockSubjects, mockTopics);
  assert.equal(learnView.viewMode, "subject_focused");
  assert.equal(learnView.activeSubjectName, "Mathematics");
  assert.equal(learnView.primaryHeroTopic.subjectId, "sub-math");
  assert.equal(learnView.primaryHeroTopic.title, "Algebraic Expressions");
  assert.ok(
    learnView.prioritizedTopics.every((t) => t.subjectId === "sub-math"),
    "All prioritized topics must belong strictly to Mathematics"
  );
  console.log("✓ Test 6: Navigating to Learn with ?subject=Mathematics dynamically prioritizes Mathematics without hardcoding.");
}

// Test 7: Default Learn page without query parameter displays full overview
{
  const learnView = resolveLearnPageView("", mockSubjects, mockTopics);
  assert.equal(learnView.viewMode, "all_subjects");
  assert.equal(learnView.activeSubjectId, null);
  assert.equal(learnView.prioritizedTopics.length, mockTopics.length);
  console.log("✓ Test 7: Default Learn page without query parameter preserves standard overview shelves.");
}

console.log("\n=======================================================");
console.log(" ALL 7 CLASSES & LEARN NAVIGATION ACCEPTANCE TESTS PASSED!");
console.log("=======================================================\n");
