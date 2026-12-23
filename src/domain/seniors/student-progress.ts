import type { SeniorsSubjectSummary } from "./types";

export type ProgressAttempt = {
  id: string;
  quizId: string;
  quizTitle: string;
  topicId: string;
  score: number | null;
  maxScore: number | null;
  submittedAt: string;
};

export type ReturnedProgressWork = {
  id: string;
  title: string;
  subject: string;
  gradedAt: string;
  score: number | null;
  hasFeedback: boolean;
};

export const REVIEW_BELOW = 60;

export function buildStudentProgress(
  subjects: SeniorsSubjectSummary[],
  attempts: ProgressAttempt[],
  returnedWork: ReturnedProgressWork[],
) {
  const topics = new Map(subjects.flatMap((subject) =>
    subject.chapters.flatMap((chapter) => chapter.topics.map((topic) => [
      topic.id, { ...topic, subject: subject.name },
    ] as const)),
  ));
  const valid = attempts.flatMap((a) => {
    const topic = topics.get(a.topicId);
    if (!topic || a.score == null || a.maxScore == null ||
        !Number.isFinite(a.score) || !Number.isFinite(a.maxScore) ||
        a.maxScore <= 0 || a.score < 0 || a.score > a.maxScore ||
        !Number.isFinite(Date.parse(a.submittedAt))) return [];
    return [{ ...a, score: a.score, maxScore: a.maxScore, topic: topic.title, subject: topic.subject,
      percent: Math.round((a.score / a.maxScore) * 1000) / 10,
    }];
  }).sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt) || b.id.localeCompare(a.id));
  const latestByQuiz = new Map<string, (typeof valid)[number]>();
  const latestByTopic = new Map<string, (typeof valid)[number]>();
  const previousByQuiz = new Map<string, (typeof valid)[number]>();
  for (const a of valid) {
    if (!latestByTopic.has(a.topicId)) latestByTopic.set(a.topicId, a);
    const latest = latestByQuiz.get(a.quizId);
    if (!latest) latestByQuiz.set(a.quizId, a);
    else if (!previousByQuiz.has(a.quizId) && latest.topicId === a.topicId &&
      latest.submittedAt !== a.submittedAt &&
      Date.parse(latest.submittedAt) > Date.parse(a.submittedAt)) previousByQuiz.set(a.quizId, a);
  }
  const retakes = Array.from(latestByQuiz.values()).flatMap((latest) => {
    const previous = previousByQuiz.get(latest.quizId);
    return previous && previous.maxScore === latest.maxScore ? [{ latest, previous, change: Math.round((latest.percent - previous.percent) * 10) / 10 }] : [];
  }).slice(0, 4);
  const review = Array.from(latestByTopic.values()).filter((a) => a.percent < REVIEW_BELOW)
    .sort((a, b) => a.percent - b.percent).slice(0, 3)
    .map((a) => ({ topic: a.topic, subject: a.subject, percent: a.percent, slug: topics.get(a.topicId)!.slug }));
  const resume = Array.from(topics.values())
    .filter((t) => t.progressPercent > 0 && t.progressPercent < 100 && t.lastVisitedAt && Number.isFinite(Date.parse(t.lastVisitedAt)))
    .sort((a, b) => Date.parse(b.lastVisitedAt!) - Date.parse(a.lastVisitedAt!))[0];
  return {
    quizzesScored: latestByQuiz.size,
    quizAverage: latestByQuiz.size
      ? Math.round(Array.from(latestByQuiz.values()).reduce((sum, a) => sum + a.score / a.maxScore * 100, 0) / latestByQuiz.size)
      : null,
    retakes,
    review,
    recentAttempts: valid.slice(0, 6),
    returnedWork: returnedWork.slice(0, 6),
    resume: resume ? { title: resume.title, slug: resume.slug, percent: resume.progressPercent } : null,
    coverage: { complete: Array.from(topics.values()).filter((t) => t.progressPercent >= 100).length, total: topics.size },
  };
}

export type StudentProgressReport = ReturnType<typeof buildStudentProgress>;
