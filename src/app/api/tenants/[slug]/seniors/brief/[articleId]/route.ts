import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  deleteBriefArticle,
  getBriefArticle,
  updateBriefArticle,
  type BriefArticleInput,
} from "@/infrastructure/seniors/seniors-brief";
import { briefErrorResponse, requireBriefAuthor, requireBriefReader } from "../_shared";

type RouteContext = { params: Promise<{ slug: string; articleId: string }> };

/** One article by id or slug. Drafts are visible to authors only. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug, articleId } = await context.params;
  const auth = await requireBriefReader(request, slug);
  if (auth instanceof NextResponse) return auth;
  try {
    const article = await getBriefArticle(auth.tenantId, articleId, { includeDrafts: auth.isAuthor });
    if (!article) return NextResponse.json({ error: "Article not found" }, { status: 404 });
    return NextResponse.json({ ok: true, article, canAuthor: auth.isAuthor });
  } catch (error) {
    return briefErrorResponse(error, "Failed to load article");
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { slug, articleId } = await context.params;
  const auth = await requireBriefAuthor(request, slug);
  if (auth instanceof NextResponse) return auth;
  let body: BriefArticleInput;
  try {
    body = (await request.json()) as BriefArticleInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const article = await updateBriefArticle(auth.tenantId, articleId, body);
    return NextResponse.json({ ok: true, article });
  } catch (error) {
    return briefErrorResponse(error, "Failed to save article");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { slug, articleId } = await context.params;
  const auth = await requireBriefAuthor(request, slug);
  if (auth instanceof NextResponse) return auth;
  try {
    await deleteBriefArticle(auth.tenantId, articleId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return briefErrorResponse(error, "Failed to delete article");
  }
}
