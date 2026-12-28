"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Send, X } from "lucide-react";

export type StudioPublishPayload = {
  contentType: "studio_board" | "studio_video" | "studio_3d";
  defaultTitle: string;
  body: string;
  fileUrl?: string;
};

type TopicOption = {
  id: string;
  slug: string;
  title: string;
  subjectName: string;
  chapterName: string;
};

export function PublishToTopicModal({
  tenant,
  payload,
  onClose,
}: {
  tenant: string;
  payload: StudioPublishPayload | null;
  onClose: () => void;
}) {
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [recordingApproved, setRecordingApproved] = useState(false);
  const isRecording = payload?.contentType === "studio_video" && payload.body.includes('"source":"class_recording"');
  const [error, setError] = useState<string | null>(null);
  const [publishedTopicTitle, setPublishedTopicTitle] = useState<string | null>(null);

  useEffect(() => {
    if (!payload) return;
    setTitle(payload.defaultTitle);
    setRecordingApproved(false);
    setSelectedTopicId("");
    setError(null);
    setPublishedTopicTitle(null);
    setLoadingTopics(true);

    fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/topics`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load topics");
        return (await res.json()) as { topics?: TopicOption[] };
      })
      .then((data) => {
        const list = data.topics ?? [];
        setTopics(list);
        // Do not select a class automatically: the teacher must choose.
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load topics");
      })
      .finally(() => setLoadingTopics(false));
  }, [payload, tenant]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subjectName.toLowerCase().includes(q) ||
        t.chapterName.toLowerCase().includes(q),
    );
  }, [topics, search]);

  if (!payload) return null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRecording && !recordingApproved) { setError("Confirm school permission and recording access first."); return; }
    if (!selectedTopicId || !title.trim()) {
      setError("Please select a topic and enter a title.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenant)}/seniors/content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicId: selectedTopicId,
          contentType: payload.contentType,
          title: title.trim(),
          body: payload.body,
          fileUrl: payload.fileUrl ?? "",
          status: "published",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to publish to topic");
      }
      const chosen = topics.find((t) => t.id === selectedTopicId);
      setPublishedTopicTitle(chosen?.title ?? "selected topic");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#18181B]">Publish to Student Topic</h3>
            <p className="text-xs text-[#71717A]">
              Students in this class will see this resource immediately in their Topic Notes &amp; Classroom tab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#71717A] hover:bg-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {publishedTopicTitle ? (
          <div className="space-y-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
              <div>
                <p className="text-sm font-semibold text-[#166534]">
                  Published to &ldquo;{publishedTopicTitle}&rdquo;
                </p>
                <p className="mt-1 text-xs text-[#15803D]">
                  Students opening this topic can now view and interact with &ldquo;{title}&rdquo;.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3F46]">
                Resource Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-xs text-[#18181B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3F46]">
                Filter Topics
              </label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by subject, chapter, or topic..."
                className="mb-2 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 text-xs"
              />
              {loadingTopics ? (
                <div className="flex items-center gap-2 py-3 text-xs text-[#71717A]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading your topics...
                </div>
              ) : (
                <select
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  size={6}
                  className="w-full rounded-xl border border-[#E4E4E7] bg-white p-1.5 text-xs text-[#18181B]"
                >
                  {filtered.map((t) => (
                    <option key={t.id} value={t.id} className="rounded px-2 py-1">
                      {t.subjectName} · {t.chapterName} — {t.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {isRecording && <label className="flex gap-2 text-xs leading-relaxed text-slate-700"><input type="checkbox" checked={recordingApproved} onChange={(e) => setRecordingApproved(e.target.checked)} />I confirm that this recording is approved for this class, playback access is managed by the school, and the link contains no access token or private credentials.</label>}
            {error ? (
              <p className="rounded-lg bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                {error}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E4E4E7] px-3.5 py-2 text-xs font-semibold text-[#52525B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || loadingTopics || !selectedTopicId || (isRecording && !recordingApproved)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Publish to Topic
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
