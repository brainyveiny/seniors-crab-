"use client";

import { sanitizeHrefUrl } from "@/shared/lib/html-sanitize";
import { useMemo, useState } from "react";
import { BookmarkPlus, Clock, Play, Send, ShieldCheck, Video } from "lucide-react";

export function parseAdFreeVideoUrl(
  rawUrl: string,
  startSec?: number,
  endSec?: number,
): { kind: "youtube" | "video" | "invalid"; embedUrl: string; videoId?: string } {
  const trimmed = sanitizeHrefUrl(rawUrl);
  if (!trimmed || (!trimmed.startsWith("/") && !/^https:\/\//i.test(trimmed))) {
    return { kind: "invalid", embedUrl: "" };
  }

  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(trimmed)) {
    return { kind: "video", embedUrl: trimmed };
  }

  try {
    const u = new URL(trimmed);
    let id = "";
    if (u.protocol !== "https:") return { kind: "invalid", embedUrl: "" };
    if (u.hostname === "youtu.be") {
      id = u.pathname.replace(/^\//, "").split("/")[0] ?? "";
    } else if (/^(?:(?:www|m)\.)?youtube(?:-nocookie)?\.com$/i.test(u.hostname)) {
      if (u.pathname.startsWith("/embed/")) {
        id = u.pathname.split("/embed/")[1]?.split("/")[0] ?? "";
      } else if (u.pathname.startsWith("/shorts/")) {
        id = u.pathname.split("/shorts/")[1]?.split("/")[0] ?? "";
      } else if (u.pathname.startsWith("/live/")) {
        id = u.pathname.split("/live/")[1]?.split("/")[0] ?? "";
      } else {
        id = u.searchParams.get("v") ?? "";
      }
    }

    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      const params = new URLSearchParams({
        rel: "0",
        modestbranding: "1",
        iv_load_policy: "3",
        playsinline: "1",
      });
      if (startSec && startSec > 0) params.set("start", String(Math.floor(startSec)));
      if (endSec && endSec > 0 && (!startSec || endSec > startSec)) {
        params.set("end", String(Math.floor(endSec)));
      }
      return {
        kind: "youtube",
        videoId: id,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`,
      };
    }
  } catch {
    return { kind: "invalid", embedUrl: "" };
  }

  return { kind: "invalid", embedUrl: "" };
}

export function AdFreeVideoPlayer({
  initialUrl = "",
  initialTitle = "",
  onSaveVideo,
  onPublishVideo,
}: {
  initialUrl?: string;
  initialTitle?: string;
  onSaveVideo?: (title: string, url: string, meta: { startSec?: number; endSec?: number }) => void;
  onPublishVideo?: (title: string, url: string, meta: { startSec?: number; endSec?: number }) => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle || "Curated Class Video");
  const [startSec, setStartSec] = useState<string>("");
  const [endSec, setEndSec] = useState<string>("");
  const [activeUrl, setActiveUrl] = useState(initialUrl);
  const [notice, setNotice] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const s = startSec ? Number(startSec) : undefined;
    const e = endSec ? Number(endSec) : undefined;
    return parseAdFreeVideoUrl(activeUrl, Number.isFinite(s) ? s : undefined, Number.isFinite(e) ? e : undefined);
  }, [activeUrl, startSec, endSec]);

  const handleLoad = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveUrl(url);
  };

  const shareableUrl = parsed.kind === "youtube" ? `https://youtu.be/${parsed.videoId}` : parsed.kind === "video" && !/[?#]/.test(parsed.embedUrl) ? parsed.embedUrl : "";

  const handleSave = () => {
    if (!shareableUrl) return;
    const s = startSec ? Number(startSec) : undefined;
    const e = endSec ? Number(endSec) : undefined;
    onSaveVideo?.(title.trim() || "Curated Class Video", shareableUrl, {
      startSec: Number.isFinite(s) ? s : undefined,
      endSec: Number.isFinite(e) ? e : undefined,
    });
    setNotice("Video clip saved to Library");
    setTimeout(() => setNotice(null), 2500);
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
            <Video className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#18181B]">Classroom Video</h3>
            <p className="text-xs text-[#71717A]">
              Use a school-approved recording or a YouTube privacy-enhanced embed. YouTube ads may still appear.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-semibold text-[#166534]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Distraction-Free Mode
        </span>
      </div>

      <form onSubmit={handleLoad} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Clip title (e.g. Photosynthesis Light Reaction)"
          className="sm:col-span-4 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs text-[#18181B]"
        />
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste YouTube or approved MP4/WebM URL..."
          className="sm:col-span-5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs text-[#18181B]"
        />
        <div className="sm:col-span-3 flex items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-1.5">
            <Clock className="h-3 w-3 text-[#71717A]" />
            <input
              type="number"
              min={0}
              value={startSec}
              onChange={(e) => setStartSec(e.target.value)}
              placeholder="Start(s)"
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
          <input
            type="number"
            min={0}
            value={endSec}
            onChange={(e) => setEndSec(e.target.value)}
            placeholder="End(s)"
            className="w-16 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-[#18181B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
          >
            <Play className="h-3.5 w-3.5" />
            Load
          </button>
        </div>
      </form>

      {notice ? (
        <div className="rounded-lg bg-[#DCFCE7] px-3 py-1.5 text-xs font-medium text-[#166534]">
          {notice}
        </div>
      ) : null}

      {parsed.kind === "youtube" ? (
        <div className="space-y-2">
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#E4E4E7] bg-black">
            <iframe
              src={parsed.embedUrl}
              title={title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          {onSaveVideo || onPublishVideo ? (
            <div className="flex flex-wrap justify-end gap-2">
              {onSaveVideo ? (
                <button
                  type="button"
                  disabled={!shareableUrl}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#FAFAFA]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#2563EB]" />
                  Save Clip to Library
                </button>
              ) : null}
              {onPublishVideo ? (
                <button
                  type="button"
                  disabled={!shareableUrl}
                  onClick={() => {
                    if (!shareableUrl) return;
                    const s = startSec ? Number(startSec) : undefined;
                    const e = endSec ? Number(endSec) : undefined;
                    onPublishVideo(title.trim() || "Curated Class Video", shareableUrl, {
                      startSec: Number.isFinite(s) ? s : undefined,
                      endSec: Number.isFinite(e) ? e : undefined,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Publish to Topic
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : parsed.kind === "video" ? (
        <div className="space-y-2">
          <video
            src={parsed.embedUrl}
            controls
            className="aspect-video w-full rounded-xl border border-[#E4E4E7] bg-black"
          />
          {onSaveVideo || onPublishVideo ? (
            <div className="flex flex-wrap justify-end gap-2">
              {onSaveVideo ? (
                <button
                  type="button"
                  disabled={!shareableUrl}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#FAFAFA]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#2563EB]" />
                  Save Clip to Library
                </button>
              ) : null}
              {onPublishVideo ? (
                <button
                  type="button"
                  disabled={!shareableUrl}
                  onClick={() => {
                    if (!shareableUrl) return;
                    const s = startSec ? Number(startSec) : undefined;
                    const e = endSec ? Number(endSec) : undefined;
                    onPublishVideo(title.trim() || "Curated Class Video", shareableUrl, {
                      startSec: Number.isFinite(s) ? s : undefined,
                      endSec: Number.isFinite(e) ? e : undefined,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Publish to Topic
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex aspect-[16/7] flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4D8] bg-[#FAFAFA] p-6 text-center">
          <Video className="mb-2 h-8 w-8 text-[#A1A1AA]" />
          <p className="text-sm font-semibold text-[#18181B]">Paste a YouTube or approved recording link above</p>
          <p className="mt-1 max-w-md text-xs text-[#71717A]">
            Use recordings that your school has permission to share. YouTube supports optional start/end timestamps.
          </p>
        </div>
      )}
    </div>
  );
}

