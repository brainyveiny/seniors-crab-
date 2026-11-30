import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  createBriefArticle,
  listBriefArticles,
  type BriefArticleInput,
} from "@/infrastructure/seniors/seniors-brief";
import { briefErrorResponse, requireBriefAuthor, requireBriefReader } from "./_shared";

type RouteContext = { params: Promise<{ slug: string }> };

/** Seniors Brief feed. Students see published articles; authors can add `?manage=1` for drafts. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireBriefReader(request, slug);
  if (auth instanceof NextResponse) return auth;
  try {
    const manage = auth.isAuthor && request.nextUrl.searchParams.get("manage") === "1";
    const articles = await listBriefArticles(auth.tenantId, {
      includeDrafts: manage,
      category: request.nextUrl.searchParams.get("category"),
    });
    return NextResponse.json({ ok: true, articles, canAuthor: auth.isAuthor });
  } catch (error) {
    return briefErrorResponse(error, "Failed to load articles");
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireBriefAuthor(request, slug);
  if (auth instanceof NextResponse) return auth;
  let body: BriefArticleInput;
  try {
    body = (await request.json()) as BriefArticleInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const article = await createBriefArticle(
      auth.tenantId,
      { id: auth.session.userId, name: auth.session.fullName },
      body,
    );
    return NextResponse.json({ ok: true, article });
  } catch (error) {
    return briefErrorResponse(error, "Failed to save article");
  }
}
