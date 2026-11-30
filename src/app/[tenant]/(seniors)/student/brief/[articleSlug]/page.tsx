"use client";

import { useParams } from "next/navigation";
import { SeniorsBriefArticleView } from "@/presentation/components/templates/seniors/brief/SeniorsBriefArticleView";

export default function StudentBriefArticlePage() {
  const params = useParams();
  const articleSlug = typeof params.articleSlug === "string" ? params.articleSlug : "";
  return <SeniorsBriefArticleView articleSlug={articleSlug} />;
}
