/**
 * Seniors Brief (P3-1): tenant-scoped short editorial articles for students.
 * Every query filters by tenantId. If the migration has not been applied the
 * functions throw `BriefNotSetUpError` so routes can answer `setupRequired`.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  BRIEF_LIMITS,
  briefReadMinutes,
  briefSlug,
  isBriefCategory,
  type BriefCategory,
  type BriefStatus,
} from "@/shared/lib/seniors-brief";

export class BriefNotSetUpError extends Error {
  constructor() {
    super("Seniors Brief is not set up for this school yet.");
    this.name = "BriefNotSetUpError";
  }
}

export class BriefInputError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "BriefInputError";
  }
}

export type BriefArticleSummary = {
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

export type BriefArticle = BriefArticleSummary & { body: string };

type Row = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body?: string;
  coverImageUrl: string;
  readMinutes: number;
  status: string;
  authorName: string;
  publishedAt: Date | null;
  updatedAt: Date;
};

function toSummary(row: Row): BriefArticleSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: isBriefCategory(row.category) ? row.category : "science",
    summary: row.summary,
    coverImageUrl: row.coverImageUrl,
    readMinutes: row.readMinutes,
    status: row.status === "published" ? "published" : "draft",
    authorName: row.authorName,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

type BriefDelegate = {
  findMany: (args: unknown) => Promise<Row[]>;
  findFirst: (args: unknown) => Promise<Row | null>;
  create: (args: unknown) => Promise<Row>;
  update: (args: unknown) => Promise<Row>;
  delete: (args: unknown) => Promise<unknown>;
};

function table(): BriefDelegate {
  const prisma = getPrismaClient() as unknown as { seniorsBriefArticle?: BriefDelegate };
  if (!prisma.seniorsBriefArticle) throw new BriefNotSetUpError();
  return prisma.seniorsBriefArticle;
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    const message = error instanceof Error ? error.message : "";
    if (code === "P2021" || /SeniorsBriefArticle.*does not exist/i.test(message)) {
      throw new BriefNotSetUpError();
    }
    throw error;
  }
}

const SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  category: true,
  summary: true,
  coverImageUrl: true,
  readMinutes: true,
  status: true,
  authorName: true,
  publishedAt: true,
  updatedAt: true,
};

export async function listBriefArticles(
  tenantId: string,
  options: { includeDrafts?: boolean; category?: string | null; limit?: number } = {},
): Promise<BriefArticleSummary[]> {
  return guard(async () => {
    const rows = await table().findMany({
      where: {
        tenantId,
        ...(options.includeDrafts ? {} : { status: "published" }),
        ...(isBriefCategory(options.category) ? { category: options.category } : {}),
      },
      orderBy: options.includeDrafts
        ? [{ updatedAt: "desc" }]
        : [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: Math.min(Math.max(options.limit ?? 60, 1), 200),
      select: SUMMARY_SELECT,
    });
    return rows.map(toSummary);
  });
}

export async function getBriefArticle(
  tenantId: string,
  idOrSlug: string,
  options: { includeDrafts?: boolean } = {},
): Promise<BriefArticle | null> {
  return guard(async () => {
    const row = await table().findFirst({
      where: {
        tenantId,
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
        ...(options.includeDrafts ? {} : { status: "published" }),
      },
      select: { ...SUMMARY_SELECT, body: true },
    });
    return row ? { ...toSummary(row), body: row.body ?? "" } : null;
  });
}

export type BriefArticleInput = {
  title?: string;
  category?: string;
  summary?: string;
  body?: string;
  coverImageUrl?: string;
  status?: string;
};

function clean(input: BriefArticleInput, partial: boolean) {
  const out: Record<string, unknown> = {};
  if (input.title !== undefined || !partial) {
    const title = (input.title ?? "").trim();
    if (!title) throw new BriefInputError("Title is required");
    if (title.length > BRIEF_LIMITS.title) throw new BriefInputError("Title is too long");
    out.title = title;
  }
  if (input.category !== undefined || !partial) {
    if (!isBriefCategory(input.category)) throw new BriefInputError("Pick a category");
    out.category = input.category;
  }
  if (input.summary !== undefined) {
    const summary = input.summary.trim();
    if (summary.length > BRIEF_LIMITS.summary) throw new BriefInputError("Summary is too long");
    out.summary = summary;
  }
  if (input.body !== undefined) {
    if (input.body.length > BRIEF_LIMITS.body) throw new BriefInputError("Article is too long");
    out.body = input.body.trim();
    out.readMinutes = briefReadMinutes(input.body);
  }
  if (input.coverImageUrl !== undefined) {
    const url = input.coverImageUrl.trim();
    if (url && !/^https:\/\//i.test(url)) throw new BriefInputError("Cover image must be an https:// link");
    out.coverImageUrl = url;
  }
  return out;
}

async function uniqueSlug(tenantId: string, title: string, excludeId?: string) {
  const base = briefSlug(title);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const clash = await table().findFirst({
      where: { tenantId, slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createBriefArticle(
  tenantId: string,
  author: { id: string; name: string },
  input: BriefArticleInput,
): Promise<BriefArticle> {
  return guard(async () => {
    const data = clean(input, false);
    const publish = input.status === "published";
    if (publish && !String(data.body ?? "").trim()) {
      throw new BriefInputError("Write the article before publishing");
    }
    const row = await table().create({
      data: {
        tenantId,
        ...data,
        slug: await uniqueSlug(tenantId, String(data.title)),
        status: publish ? "published" : "draft",
        publishedAt: publish ? new Date() : null,
        authorId: author.id,
        authorName: author.name,
      },
    });
    return { ...toSummary(row), body: row.body ?? "" };
  });
}

export async function updateBriefArticle(
  tenantId: string,
  id: string,
  input: BriefArticleInput,
): Promise<BriefArticle> {
  return guard(async () => {
    const existing = await table().findFirst({
      where: { tenantId, id },
      select: { ...SUMMARY_SELECT, body: true },
    });
    if (!existing) throw new BriefInputError("Article not found", 404);
    const data = clean(input, true);
    if (input.status === "published" && existing.status !== "published") {
      const body = String(data.body ?? existing.body ?? "");
      if (!body.trim()) throw new BriefInputError("Write the article before publishing");
      data.status = "published";
      data.publishedAt = new Date();
    } else if (input.status === "draft" && existing.status !== "draft") {
      data.status = "draft";
      data.publishedAt = null;
    }
    if (typeof data.title === "string" && data.title !== existing.title && existing.status === "draft") {
      // Keep published URLs stable; drafts follow their title.
      data.slug = await uniqueSlug(tenantId, data.title, id);
    }
    const row = await table().update({ where: { id }, data });
    return { ...toSummary(row), body: row.body ?? "" };
  });
}

export async function deleteBriefArticle(tenantId: string, id: string) {
  return guard(async () => {
    const existing = await table().findFirst({ where: { tenantId, id }, select: { id: true } });
    if (!existing) throw new BriefInputError("Article not found", 404);
    await table().delete({ where: { id } });
  });
}
