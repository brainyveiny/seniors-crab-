import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isApiError,
  requireSchoolAdminApi,
  requireStudentApi,
  requireTeacherApi,
} from "@/infrastructure/seniors/seniors-api-auth";

type RouteContext = { params: Promise<{ slug: string }> };

export type LiveNewsItem = {
  id: string;
  title: string;
  summary: string;
  imageUrl: string;
  link: string;
  source: string;
  publishedAt: string;
  category: string;
};

type FeedSource = { url: string; sourceName: string; category: string };

const CATEGORY_FEEDS: Record<string, FeedSource[]> = {
  all: [
    {
      url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
      sourceName: "BBC Science",
      category: "science",
    },
    {
      url: "https://feeds.bbci.co.uk/news/technology/rss.xml",
      sourceName: "BBC Tech",
      category: "tech",
    },
    {
      url: "https://feeds.bbci.co.uk/news/world/rss.xml",
      sourceName: "BBC World",
      category: "global-affairs",
    },
  ],
  science: [
    {
      url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
      sourceName: "BBC Science",
      category: "science",
    },
    {
      url: "https://www.nasa.gov/rss/dyn/breaking_news.rss",
      sourceName: "NASA",
      category: "science",
    },
  ],
  tech: [
    {
      url: "https://feeds.bbci.co.uk/news/technology/rss.xml",
      sourceName: "BBC Tech",
      category: "tech",
    },
    {
      url: "https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en",
      sourceName: "Tech News",
      category: "tech",
    },
  ],
  "global-affairs": [
    {
      url: "https://feeds.bbci.co.uk/news/world/rss.xml",
      sourceName: "BBC World",
      category: "global-affairs",
    },
    {
      url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en",
      sourceName: "World News",
      category: "global-affairs",
    },
  ],
  history: [
    {
      url: "https://news.google.com/rss/search?q=archaeology+OR+history+discovery+heritage&hl=en-IN&gl=IN&ceid=IN:en",
      sourceName: "History & Discovery",
      category: "history",
    },
  ],
};

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .trim();
}

function stripHtml(raw: string): string {
  return decodeEntities(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

function extractImageUrl(block: string, rawDescription: string): string {
  const mediaMatch =
    block.match(/<media:(?:thumbnail|content)[^>]+url=["']([^"']+)["']/i) ??
    block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i) ??
    rawDescription.match(/<img[^>]+src=["']([^"']+)["']/i);
  const url = mediaMatch?.[1]?.trim() ?? "";
  if (url.includes("ichef.bbci.co.uk/news/240/")) {
    return url.replace("/news/240/", "/news/640/");
  }
  return url.startsWith("http") ? url : "";
}

function parseRssItems(xml: string, fallbackSource: string, category: string, limit = 8): LiveNewsItem[] {
  const items: LiveNewsItem[] = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];

  for (let i = 0; i < itemMatches.length && items.length < limit; i++) {
    const block = itemMatches[i];
    const rawTitle = extractTag(block, "title");
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    const sourceTag = extractTag(block, "source");
    const rawDesc = extractTag(block, "description");

    if (!rawTitle || !link) continue;

    let title = rawTitle;
    let source = sourceTag || fallbackSource;
    const dashIdx = rawTitle.lastIndexOf(" - ");
    if (dashIdx > 15 && !sourceTag) {
      source = rawTitle.slice(dashIdx + 3).trim();
      title = rawTitle.slice(0, dashIdx).trim();
    }

    const imageUrl = extractImageUrl(block, rawDesc);
    const summaryText = stripHtml(rawDesc);
    const summary =
      summaryText && summaryText.toLowerCase() !== title.toLowerCase()
        ? summaryText.slice(0, 180)
        : "";

    const date = pubDate ? new Date(pubDate) : new Date();
    if (!Number.isFinite(date.getTime())) continue;
    items.push({
      id: `rss_${category}_${i}_${link.slice(-12)}`,
      title,
      summary,
      imageUrl,
      link,
      source,
      publishedAt: date.toISOString(),
      category,
    });
  }

  return items;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;

  const studentAuth = await requireStudentApi(request, slug);
  if (isApiError(studentAuth)) {
    const teacherAuth = await requireTeacherApi(request, slug);
    if (isApiError(teacherAuth)) {
      const adminAuth = await requireSchoolAdminApi(request, slug);
      if (isApiError(adminAuth)) return studentAuth;
    }
  }

  const categoryParam = request.nextUrl.searchParams.get("category")?.trim() || "all";
  const category = categoryParam in CATEGORY_FEEDS ? categoryParam : "all";
  const feeds = CATEGORY_FEEDS[category];

  try {
    const results = await Promise.all(
      feeds.map(async (f) => {
        try {
          const res = await fetch(f.url, {
            headers: { "User-Agent": "Seniors-Brief/1.0" },
            next: { revalidate: 300 },
            signal: AbortSignal.timeout(6_000),
          });
          if (!res.ok) return [];
          const xml = await res.text();
          return parseRssItems(xml, f.sourceName, f.category, category === "all" ? 4 : 8);
        } catch {
          return [];
        }
      }),
    );

    const merged = results
      .flat()
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 12);

    return NextResponse.json({
      items: merged,
      offline: merged.length === 0,
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({
      items: [],
      offline: true,
      fetchedAt: new Date().toISOString(),
    });
  }
}
