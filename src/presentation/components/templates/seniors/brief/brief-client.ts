"use client";

import type { BriefCategory, BriefStatus } from "@/shared/lib/seniors-brief";

export type BriefSummaryDto = {
  id: string;
  slug: string;
  title: string;
  category: BriefCategory;
  summary: string;
  coverImageUrl: string;
  readMinutes: number;
  status: BriefStatus;
  authorName: string;
  publishedAt: string | null;
  updatedAt: string;
};

export type BriefArticleDto = BriefSummaryDto & { body: string };

export type BriefRole = "student" | "teacher" | "school-admin" | "parent";

export class BriefApiError extends Error {
  constructor(
    message: string,
    readonly setupRequired = false,
    readonly status = 500,
  ) {
    super(message);
  }
}

export async function briefFetch<T>(
  tenant: string,
  path: string,
  role: BriefRole,
  init?: RequestInit,
): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(
    `/api/tenants/${encodeURIComponent(tenant)}/seniors/brief${path}${sep}role=${role}`,
    {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    },
  );
  const json = (await res.json().catch(() => ({}))) as T & { error?: string; setupRequired?: boolean };
  if (!res.ok) {
    throw new BriefApiError(json.error || "Request failed", Boolean(json.setupRequired), res.status);
  }
  return json;
}
