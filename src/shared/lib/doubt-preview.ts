/** Pure helpers for the staff AI doubt solver preview (no I/O). */

export type DoubtPreviewRole = "teacher" | "school-admin";

export type DoubtPreviewTopic = {
  id: string;
  title: string;
  chapterName: string;
  published: boolean;
};

export type DoubtPreviewSubject = {
  id: string;
  name: string;
  topics: DoubtPreviewTopic[];
};

export type DoubtPreviewClass = {
  id: string;
  label: string;
  subjects: DoubtPreviewSubject[];
};

export type DoubtPreviewScope = { classes: DoubtPreviewClass[] };

/** Returns an error message when the class/topic is outside the actor's scope, else null. */
export function doubtPreviewScopeError(
  scope: DoubtPreviewScope,
  classId: string,
  topicId?: string,
): string | null {
  const cls = scope.classes.find((c) => c.id === classId);
  if (!cls) return "You can only preview classes you have access to.";
  if (topicId && !cls.subjects.some((s) => s.topics.some((t) => t.id === topicId))) {
    return "You can only preview topics in your subjects for this class.";
  }
  return null;
}
