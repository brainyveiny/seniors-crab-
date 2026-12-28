"use client";

import { Download, PenTool, Video } from "lucide-react";
import { sanitizeImageSrcUrl } from "@/shared/lib/html-sanitize";
import { normalizeClassRecordingReference } from "@/domain/seniors/class-recording-reference";
import { parseAdFreeVideoUrl } from "./AdFreeVideoPlayer";
import { Interactive3DViewer, type Model3DPresetId } from "./Interactive3DViewer";

export function StudioResourceCard({
  contentType,
  title,
  body,
  fileUrl,
  meta,
}: {
  contentType: string;
  title: string;
  body: string;
  fileUrl?: string;
  meta: string;
}) {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(body) as Record<string, unknown>;
  } catch {
    parsed = {};
  }

  if (contentType === "studio_board") {
    const imgSrc = sanitizeImageSrcUrl(typeof parsed?.dataUrl === "string" ? parsed.dataUrl : "") || sanitizeImageSrcUrl(fileUrl);
    if (!imgSrc) return null;
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <PenTool className="h-4 w-4" />
            </span>
            <div>
              <h4 className="text-sm font-bold text-slate-900">{title}</h4>
              <p className="text-[11px] text-slate-400">{meta}</p>
            </div>
          </div>
          <a
            href={imgSrc}
            download={`${title.replace(/\s+/g, "-").toLowerCase()}.png`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Save Image
          </a>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imgSrc} alt={title} className="max-h-[460px] w-full object-contain" />
        </div>
      </div>
    );
  }

  if (contentType === "studio_video") {
    const rawUrl = typeof parsed.url === "string" ? parsed.url : fileUrl || "";
    const startSec = typeof parsed.startSec === "number" ? parsed.startSec : undefined;
    const endSec = typeof parsed.endSec === "number" ? parsed.endSec : undefined;
    const classRecording = parsed.source === "class_recording";
    if (classRecording && !normalizeClassRecordingReference(rawUrl)) return null;
    const video = parseAdFreeVideoUrl(rawUrl, startSec, endSec);
    if (video.kind === "invalid") return null;

    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Video className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-bold text-slate-900">{title}</h4>
            <p className="text-[11px] text-slate-400">{meta} · {classRecording ? "School-approved classroom recording" : video.kind === "youtube" ? "YouTube lesson" : "Video lesson"}</p>
          </div>
        </div>
        {video.kind === "youtube" ? (
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-black">
            <iframe
              src={video.embedUrl}
              title={title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <video
            src={video.embedUrl}
            controls
            playsInline
            preload="metadata"
            aria-label={title}
            className="aspect-video w-full rounded-xl border border-slate-200 bg-black"
          />
        )}
      </div>
    );
  }

  if (contentType === "studio_3d") {
    const presetId = (typeof parsed.presetId === "string" ? parsed.presetId : "water") as Model3DPresetId;
    return (
      <div className="space-y-1">
        <p className="px-1 text-[11px] font-medium text-slate-400">
          {title} · {meta}
        </p>
        <Interactive3DViewer initialPreset={presetId} />
      </div>
    );
  }

  return null;
}
